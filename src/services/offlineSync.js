/**
 * MazdoorMitra Offline Storage & Synchronization Service
 * Uses IndexedDB (with localStorage fallback) to queue offline wage slips and voice recordings,
 * and safely synchronizes only succeeded records when connectivity returns without duplicates.
 */

const DB_NAME = 'MazdoorMitraOfflineDB';
const DB_VERSION = 1;
const STORE_NAME = 'offline_queue';

class OfflineSyncService {
  constructor() {
    this.db = null;
    this.initPromise = null;
    this.isSyncing = false;
    this.isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.listeners = new Set();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleNetworkChange(true));
      window.addEventListener('offline', () => this.handleNetworkChange(false));
      this.initPromise = this.initDB();
    }
  }

  async initDB() {
    if (typeof window === 'undefined' || !window.indexedDB) return null;

    return new Promise((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
          }
        };

        request.onsuccess = (event) => {
          this.db = event.target.result;
          resolve(this.db);
        };

        request.onerror = (event) => {
          console.warn('IndexedDB initialization failed, using localStorage fallback:', event.target?.error);
          resolve(null);
        };
      } catch (e) {
        resolve(null);
      }
    });
  }

  async ensureDB() {
    if (this.db) return this.db;
    if (this.initPromise) {
      await this.initPromise;
    } else if (typeof window !== 'undefined') {
      this.initPromise = this.initDB();
      await this.initPromise;
    }
    return this.db;
  }

  handleNetworkChange(status) {
    this.isOnline = status;
    this.notifyListeners({ type: 'NETWORK_CHANGE', isOnline: status });
    if (status) {
      this.syncQueuedRecords();
    }
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notifyListeners(data) {
    this.listeners.forEach((cb) => {
      try {
        cb(data);
      } catch (e) {}
    });
  }

  /**
   * Enqueues an offline wage slip with an idempotent slipId
   */
  async queueRecord(record) {
    await this.ensureDB();
    const slipId = record.slipId || `SLIP-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const clientQueueId = record.clientQueueId || `${slipId}-${Date.now()}`;

    const item = {
      ...record,
      slipId,
      clientQueueId,
      queuedAt: new Date().toISOString(),
      synced: false,
    };

    if (this.db) {
      await new Promise((resolve) => {
        try {
          const tx = this.db.transaction([STORE_NAME], 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const req = store.add(item);
          req.onsuccess = (e) => {
            item.id = e.target.result;
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => {
            this.saveFallback(item);
            resolve();
          };
        } catch (e) {
          this.saveFallback(item);
          resolve();
        }
      });
    } else {
      this.saveFallback(item);
    }

    const queue = await this.getQueuedRecords();
    this.notifyListeners({ type: 'ITEM_QUEUED', item, queueCount: queue.length });
    return item;
  }

  saveFallback(item) {
    try {
      const existing = JSON.parse(localStorage.getItem('mm_offline_queue') || '[]');
      if (!item.id) item.id = Date.now() + Math.random();
      existing.push(item);
      localStorage.setItem('mm_offline_queue', JSON.stringify(existing));
    } catch (e) {}
  }

  async removeFallbackItem(clientQueueId) {
    try {
      const existing = JSON.parse(localStorage.getItem('mm_offline_queue') || '[]');
      const remaining = existing.filter((x) => x.clientQueueId !== clientQueueId);
      localStorage.setItem('mm_offline_queue', JSON.stringify(remaining));
    } catch (e) {}
  }

  async removeQueuedItem(item) {
    await this.ensureDB();
    if (this.db && item.id !== undefined) {
      await new Promise((resolve) => {
        try {
          const tx = this.db.transaction([STORE_NAME], 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.delete(item.id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    }
    if (typeof localStorage !== 'undefined' && item.clientQueueId) {
      await this.removeFallbackItem(item.clientQueueId);
    }
  }

  /**
   * Retrieves all queued offline items
   */
  async getQueuedRecords() {
    await this.ensureDB();
    let dbItems = [];
    if (this.db) {
      dbItems = await new Promise((resolve) => {
        try {
          const tx = this.db.transaction([STORE_NAME], 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => resolve([]);
        } catch (e) {
          resolve([]);
        }
      });
    }

    let lsItems = [];
    if (typeof localStorage !== 'undefined') {
      try {
        lsItems = JSON.parse(localStorage.getItem('mm_offline_queue') || '[]');
      } catch (e) {}
    }

    // Deduplicate by clientQueueId across DB and fallback
    const map = new Map();
    for (const item of [...dbItems, ...lsItems]) {
      const key = item.clientQueueId || item.slipId || String(item.id);
      if (!map.has(key)) map.set(key, item);
    }
    return Array.from(map.values());
  }

  /**
   * Synchronizes queued records to backend without duplicates.
   * Only removes items that succeeded; keeps failed items for next retry.
   */
  async syncQueuedRecords() {
    if (this.isSyncing) return { count: 0, skipped: true };
    if (typeof navigator !== 'undefined' && !navigator.onLine) return { count: 0, offline: true };

    this.isSyncing = true;
    let syncedCount = 0;
    let failedCount = 0;

    try {
      const items = await this.getQueuedRecords();
      if (!items || items.length === 0) return { count: 0 };

      for (const item of items) {
        try {
          const { id, clientQueueId, queuedAt, synced, ...payload } = item;
          const res = await fetch('/api/worklogs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            await this.removeQueuedItem(item);
            syncedCount++;
          } else {
            failedCount++;
          }
        } catch (e) {
          failedCount++;
          console.warn('Sync failed for offline item, keeping in queue:', item.slipId, e.message);
        }
      }

      const remaining = await this.getQueuedRecords();
      if (syncedCount > 0) {
        this.notifyListeners({
          type: 'SYNC_COMPLETE',
          syncedCount,
          failedCount,
          remainingCount: remaining.length,
        });
      }
      return { count: syncedCount, failedCount, remainingCount: remaining.length };
    } finally {
      this.isSyncing = false;
    }
  }

  async clearQueue() {
    await this.ensureDB();
    if (this.db) {
      await new Promise((resolve) => {
        try {
          const tx = this.db.transaction([STORE_NAME], 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (e) {
          resolve();
        }
      });
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('mm_offline_queue');
    }
    this.notifyListeners({ type: 'QUEUE_CLEARED', queueCount: 0 });
  }
}

export const offlineSyncService = new OfflineSyncService();
export default offlineSyncService;
