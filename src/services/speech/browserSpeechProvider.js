/**
 * Browser Web Speech API, MediaRecorder & Web Audio VAD/Noise Analyzer Provider
 */

import { getSpeechLangConfig } from './speechLanguageConfig.js';

const SPEECH_ERROR_CODES = {
  'not-allowed': 'MIC_PERMISSION_DENIED',
  'service-not-allowed': 'SPEECH_SERVICE_BLOCKED',
  'no-speech': 'NO_SPEECH_DETECTED',
  'audio-capture': 'MIC_NOT_FOUND',
  network: 'SPEECH_NETWORK_ERROR',
  'language-not-supported': 'LANGUAGE_NOT_SUPPORTED',
};

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    if (!blob || blob.size === 0) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export class BrowserSpeechProvider {
  constructor() {
    this.recognition = null;
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.audioStream = null;
    this.audioContext = null;
    this.analyser = null;
    this.vadInterval = null;
    this.isRecording = false;
    this.lastAudioDataUrl = null;
    this.stopResolver = null;
    this.selectedLang = 'hi';
    this.confidenceSamples = [];
    this.rmsSamples = [];
    this.activeSpeechFrames = 0;
    this.totalFrames = 0;
  }

  isSttSupported() {
    if (typeof window === 'undefined') return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  isTtsSupported() {
    if (typeof window === 'undefined') return false;
    return Boolean(window.speechSynthesis);
  }

  startVadMonitor(stream, onAudioLevel) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx || !stream) return;
      this.audioContext = new AudioCtx();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      source.connect(this.analyser);

      const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
      this.rmsSamples = [];
      this.activeSpeechFrames = 0;
      this.totalFrames = 0;

      this.vadInterval = setInterval(() => {
        if (!this.analyser || !this.isRecording) return;
        this.analyser.getByteTimeDomainData(dataArray);
        let sumSq = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const norm = (dataArray[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataArray.length);
        this.rmsSamples.push(rms);
        this.totalFrames++;
        const isSpeechActive = rms > 0.025;
        if (isSpeechActive) this.activeSpeechFrames++;

        // Map frequency bins to 14 waveform bars (15..85 px)
        if (onAudioLevel) {
          this.analyser.getByteFrequencyData(dataArray);
          const bars = [];
          const step = Math.max(1, Math.floor(dataArray.length / 14));
          for (let i = 0; i < 14; i++) {
            const val = dataArray[i * step] || 0;
            bars.push(Math.min(75, Math.max(12, Math.round((val / 255) * 65) + 12)));
          }
          onAudioLevel({ rms, isSpeechActive, bars });
        }
      }, 90);
    } catch (e) {
      // Graceful fallback when AudioContext unavailable
    }
  }

  stopVadMonitor() {
    if (this.vadInterval) {
      clearInterval(this.vadInterval);
      this.vadInterval = null;
    }
    if (this.audioContext) {
      try {
        this.audioContext.close();
      } catch (e) {}
      this.audioContext = null;
      this.analyser = null;
    }
  }

  getNoiseMetrics() {
    if (!this.rmsSamples.length) {
      return { avgRms: 0, noiseFloorRms: 0, peakRms: 0, speechRatio: 1, highNoiseDetected: false };
    }
    const sorted = [...this.rmsSamples].sort((a, b) => a - b);
    const noiseFloorRms = sorted[Math.floor(sorted.length * 0.2)] || 0;
    const peakRms = sorted[sorted.length - 1] || 0;
    const avgRms = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
    const speechRatio = this.totalFrames > 0 ? this.activeSpeechFrames / this.totalFrames : 1;
    // High continuous ambient noise (>0.12 floor) with weak speech-to-noise separation (<2.2x)
    const highNoiseDetected = noiseFloorRms > 0.12 && peakRms / Math.max(0.001, noiseFloorRms) < 2.2;
    return {
      avgRms: Number(avgRms.toFixed(4)),
      noiseFloorRms: Number(noiseFloorRms.toFixed(4)),
      peakRms: Number(peakRms.toFixed(4)),
      speechRatio: Number(speechRatio.toFixed(2)),
      highNoiseDetected,
    };
  }

  getAverageConfidence() {
    const valid = this.confidenceSamples.filter((c) => typeof c === 'number' && c > 0);
    if (!valid.length) return null;
    const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
    return Number(avg.toFixed(3));
  }

  async startRecording({ lang = 'hi', onResult, onError, onEnd, onAudioAvailable, onAudioLevel } = {}) {
    this.selectedLang = lang;
    const cfg = getSpeechLangConfig(lang);
    this.isRecording = true;
    this.audioChunks = [];
    this.lastAudioDataUrl = null;
    this.confidenceSamples = [];

    let micOk = false;
    let sttOk = false;

    try {
      if (navigator?.mediaDevices?.getUserMedia) {
        this.audioStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        this.startVadMonitor(this.audioStream, onAudioLevel);

        this.mediaRecorder = new MediaRecorder(this.audioStream);

        this.mediaRecorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) this.audioChunks.push(ev.data);
        };

        this.mediaRecorder.onstop = async () => {
          this.stopVadMonitor();
          const mime = this.mediaRecorder?.mimeType || 'audio/webm';
          const blob = new Blob(this.audioChunks, { type: mime });
          const dataUrl = await blobToDataUrl(blob);
          this.lastAudioDataUrl = dataUrl;
          if (onAudioAvailable && dataUrl) onAudioAvailable({ blob, url: dataUrl });
          if (this.audioStream) {
            this.audioStream.getTracks().forEach((t) => t.stop());
            this.audioStream = null;
          }
          if (this.stopResolver) {
            this.stopResolver({ audioDataUrl: dataUrl, blob });
            this.stopResolver = null;
          }
        };

        this.mediaRecorder.start(250);
        micOk = true;
      }
    } catch (err) {
      const code =
        err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
          ? 'MIC_PERMISSION_DENIED'
          : 'MIC_NOT_FOUND';
      if (onError) onError({ code, raw: err.message });
    }

    if (this.isSttSupported()) {
      try {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = true;
        this.recognition.interimResults = true;
        this.recognition.lang = cfg.bcp47;

        this.recognition.onresult = (event) => {
          let interim = '';
          let final = '';
          for (let i = 0; i < event.results.length; i++) {
            const alt = event.results[i][0];
            const text = alt?.transcript || '';
            if (event.results[i].isFinal) {
              final += text + ' ';
              if (typeof alt?.confidence === 'number' && alt.confidence > 0) {
                this.confidenceSamples.push(alt.confidence);
              }
            } else {
              interim += text;
            }
          }
          if (onResult) {
            onResult({
              final: final.trim(),
              interim: interim.trim(),
              confidence: this.getAverageConfidence(),
            });
          }
        };

        this.recognition.onerror = (ev) => {
          const raw = ev?.error || 'unknown';
          if (raw !== 'aborted' && onError) {
            onError({ code: SPEECH_ERROR_CODES[raw] || 'SPEECH_ERROR', raw });
          }
        };

        this.recognition.onend = () => {
          if (this.isRecording) {
            this.isRecording = false;
            this.stopMediaOnly();
            if (onEnd) onEnd();
          }
        };

        this.recognition.start();
        sttOk = true;
      } catch (err) {
        if (onError) onError({ code: 'SPEECH_START_FAILED', raw: err.message });
      }
    } else if (!micOk && onError) {
      onError({ code: 'SPEECH_UNSUPPORTED', raw: 'Web Speech API unavailable' });
    }

    if (!micOk && !sttOk) {
      this.isRecording = false;
      this.stopVadMonitor();
      if (onEnd) onEnd();
      return false;
    }
    return true;
  }

  stopMediaOnly() {
    this.stopVadMonitor();
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch (e) {}
    }
  }

  async stopRecording() {
    this.isRecording = false;
    this.stopVadMonitor();
    const noiseMetrics = this.getNoiseMetrics();
    const browserConfidence = this.getAverageConfidence();

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      const waitAudio = new Promise((resolve) => {
        this.stopResolver = resolve;
        setTimeout(() => {
          if (this.stopResolver) {
            this.stopResolver({ audioDataUrl: this.lastAudioDataUrl, blob: null });
            this.stopResolver = null;
          }
        }, 1200);
      });
      this.stopMediaOnly();
      const audioRes = await waitAudio;
      return { ...audioRes, noiseMetrics, browserConfidence };
    }
    return { audioDataUrl: this.lastAudioDataUrl, blob: null, noiseMetrics, browserConfidence };
  }

  speak(text, lang = 'hi') {
    if (!this.isTtsSupported() || !text) return false;
    window.speechSynthesis.cancel();
    const cfg = getSpeechLangConfig(lang);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = cfg.bcp47;
    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices() || [];
    const base = String(lang).split('-')[0].toLowerCase();
    const exact = voices.find((v) => v.lang === cfg.bcp47);
    const prefix = voices.find((v) => v.lang?.toLowerCase().startsWith(base));
    const fallbackIn = voices.find((v) => v.lang === 'en-IN');

    utterance.voice = exact || prefix || fallbackIn || null;
    window.speechSynthesis.speak(utterance);
    return true;
  }
}

export default BrowserSpeechProvider;
