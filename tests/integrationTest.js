import { spawn } from 'node:child_process';
import assert from 'node:assert';
import path from 'node:path';
import { resetAndSeedDatabase } from '../src/lib/seed.js';

console.log('--- STARTING COMPREHENSIVE PRODUCTION AUTH, MULTILINGUAL, SECURITY & API INTEGRATION TESTS ---');

const BASE_URL = 'http://127.0.0.1:3000';

function createClient() {
  const cookies = new Map();

  function parseSetCookies(res) {
    const rawList =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie')]
          : [];

    for (const raw of rawList) {
      if (!raw) continue;
      const firstPart = raw.split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx === -1) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const value = firstPart.slice(eqIdx + 1).trim();
      if (!value) {
        cookies.delete(name);
      } else {
        cookies.set(name, value);
      }
    }
  }

  async function req(pathname, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (cookies.size > 0 && !headers.Cookie) {
      headers.Cookie = Array.from(cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    }
    const res = await fetch(`${BASE_URL}${pathname}`, {
      ...options,
      headers,
      redirect: options.redirect || 'manual',
    });
    parseSetCookies(res);
    return res;
  }

  return { req, cookies };
}

const nextBin = path.resolve('node_modules/next/dist/bin/next');
let server = null;

async function waitForServer(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status) return true;
    } catch (e) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error(`Server failed to start at ${url} within ${timeoutMs}ms`);
}

async function runTests() {
  let exitCode = 0;

  try {
    console.log('0. Preparing clean SQLite seed before booting Next.js production server...');
    await resetAndSeedDatabase();

    server = spawn(process.execPath, [nextBin, 'start', '-p', '3000'], {
      stdio: 'pipe',
      env: { ...process.env, PORT: '3000' },
    });

    server.stdout.on('data', (d) => {
      console.log('[Server]:', d.toString().trim());
    });
    server.stderr.on('data', (d) => {
      const txt = d.toString().trim();
      if (txt) console.error('[Server Err]:', txt);
    });

    console.log('Waiting for Next.js production server on port 3000...');
    await waitForServer(`${BASE_URL}/`);
    console.log('Server is ready!\n');

    const anon = createClient();

    // 1. Public Pages, Logo Assets & Prod Seed Guard
    console.log('1. Checking public pages, MazdoorMitra logo assets, & production /api/seed block');
    const homeRes = await anon.req('/');
    assert.strictEqual(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.ok(homeHtml.includes('MazdoorMitra'));
    assert.ok(!homeHtml.includes('Judges Demo Shortcuts'), 'Must NOT contain old demo UI controls');
    assert.ok(!homeHtml.includes('Simulate 24h'), 'Must NOT contain simulate 24h control');

    const loginPageRes = await anon.req('/login');
    assert.strictEqual(loginPageRes.status, 200);
    const regPageRes = await anon.req('/register');
    assert.strictEqual(regPageRes.status, 200);

    const logoRes = await anon.req('/mazdoormitra-logo.png');
    assert.strictEqual(logoRes.status, 200, 'Official MazdoorMitra logo PNG must load');
    const emblemRes = await anon.req('/mazdoormitra-emblem.png');
    assert.strictEqual(emblemRes.status, 200, 'Official MazdoorMitra emblem PNG must load');

    const prodSeedRes = await anon.req('/api/seed', { method: 'POST' });
    assert.strictEqual(prodSeedRes.status, 403, 'POST /api/seed must return 403 in production server');
    console.log('   ✓ Public pages, official logo assets (200), and production /api/seed block (403) verified');

    // 2. Unauthenticated & Tampered Cookie Guards
    console.log('\n2. Verifying authentication & CSRF/tampering rejection');
    for (const protectedPath of ['/api/ledger', '/api/worklogs', '/api/profile', '/api/contractors', '/api/notifications']) {
      const r = await anon.req(protectedPath);
      assert.strictEqual(r.status, 401, `Unauthenticated GET ${protectedPath} must return 401`);
    }

    const tamperedRes = await anon.req('/api/ledger', {
      headers: { Cookie: 'mm_session=tampered.invalid_signature' },
    });
    assert.strictEqual(tamperedRes.status, 401, 'Tampered session cookie must return 401');

    const csrfRes = await anon.req('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example.com' },
      body: JSON.stringify({ phone: '+919876543210', password: 'mazdoor123' }),
    });
    assert.strictEqual(csrfRes.status, 403, 'Cross-origin POST must return 403');
    console.log('   ✓ Unauthenticated (401), tampered token (401), & cross-origin (403) blocked cleanly');

    // 3. Real User Registration & Multi-Tenant Isolation
    console.log('\n3. Testing fresh user registration (/api/auth/register) & tenant isolation');
    const newWorker = createClient();
    const regRes = await newWorker.req('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Sita Devi',
        phone: '9988776655',
        password: 'password123',
        role: 'WORKER',
        language: 'te',
        trade: 'Painter',
      }),
    });
    assert.strictEqual(regRes.status, 201, 'Registration must return HTTP 201');
    const regJson = await regRes.json();
    assert.strictEqual(regJson.user.role, 'WORKER');
    assert.strictEqual(regJson.user.language, 'te');
    assert.strictEqual(regJson.user.passwordHash, undefined, 'Must NEVER expose passwordHash in response');
    assert.ok(newWorker.cookies.has('mm_session'), 'Registration must set HttpOnly mm_session cookie');

    const newLedgerRes = await newWorker.req('/api/ledger');
    assert.strictEqual(newLedgerRes.status, 200);
    const newLedgerJson = await newLedgerRes.json();
    assert.strictEqual(newLedgerJson.summary.totalOutstandingBalance, 0, 'Fresh user must NOT inherit demo data');
    assert.strictEqual(newLedgerJson.workLogs.length, 0);
    console.log('   ✓ Registered Sita Devi (te) with isolated ₹0 ledger & no leaked credentials');

    // 4. Seeded Worker & Contractors Cookie Authentication
    console.log('\n4. Testing seeded Worker & Contractor logins (/api/auth/login)');
    const worker = createClient();
    const wLogin = await worker.req('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+91 98765 43210', password: 'mazdoor123' }),
    });
    assert.strictEqual(wLogin.status, 200);
    const wLoginJson = await wLogin.json();
    assert.strictEqual(wLoginJson.user.id, 'worker_raju_01');
    assert.strictEqual(wLoginJson.user.passwordHash, undefined);

    const ramesh = createClient();
    const cLogin = await ramesh.req('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9812345678', password: 'mazdoor123' }),
    });
    assert.strictEqual(cLogin.status, 200);
    const cLoginJson = await cLogin.json();
    assert.strictEqual(cLoginJson.user.id, 'contractor_ramesh_01');

    const vikram = createClient();
    const vLogin = await vikram.req('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+91 98222 33445', password: 'mazdoor123' }),
    });
    assert.strictEqual(vLogin.status, 200);

    const ledgerRes = await worker.req('/api/ledger');
    const ledgerJson = await ledgerRes.json();
    assert.strictEqual(ledgerJson.summary.totalAdvances, 500, 'Advances should be ₹500 (not double counted)');
    assert.strictEqual(ledgerJson.summary.totalOutstandingBalance, 2715, 'Outstanding should be ₹2715');
    console.log(`   ✓ Authenticated Raju, Ramesh & Vikram; Raju balance=₹${ledgerJson.summary.totalOutstandingBalance}`);

    // 5. Telugu & Hindi Multi-Turn Voice Chat -> Persistent Wage Slip
    console.log('\n5. Testing Telugu & Hinglish multi-turn POST /api/chat flows');
    const te1 = await (await worker.req('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang: 'te',
        message: 'ఈరోజు రమేష్ కాంట్రాక్టర్ దగ్గర 9 గంటలు పని చేశాను. 2 గంటలు ఓవర్ టైం చేశాను. 200 రూపాయలు అడ్వాన్స్ తీసుకున్నాను.',
      }),
    })).json();
    assert.strictEqual(te1.data.stage, 'AWAITING_DETAILS');
    assert.strictEqual(te1.data.cardData.contractorId, 'contractor_ramesh_01');
    assert.ok(te1.data.speakText.includes('కూలీ'), 'Telugu AI reply expected');

    const te2 = await (await worker.req('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang: 'te',
        message: 'రోజు కూలీ 700, ఓవర్ టైం 150',
        sessionContext: { stage: te1.data.stage, draftLog: te1.data.draftLog },
      }),
    })).json();
    assert.strictEqual(te2.data.stage, 'AWAITING_CONFIRMATION');
    assert.strictEqual(te2.data.cardData.netDueInr, 650);

    const te3 = await (await worker.req('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang: 'te',
        message: 'అవును, పంపండి',
        sessionContext: { stage: te2.data.stage, draftLog: te2.data.draftLog },
      }),
    })).json();
    assert.strictEqual(te3.data.action, 'CREATE_WORK_LOG');
    assert.strictEqual(te3.data.cardData.status, 'PENDING');
    assert.strictEqual(te3.data.cardData.netDueInr, 650);
    const createdSlip = te3.data.cardData;
    console.log(`   ✓ Created Telugu shift slip ${createdSlip.slipId} (net ₹650, PENDING -> Ramesh)`);

    // 6. Offline Sync Deduplication
    console.log('\n6. Testing Idempotent Offline Sync Deduplication');
    const offlinePayload = {
      slipId: 'SLIP-OFFLINE-DEDUP-999',
      contractorId: 'contractor_ramesh_01',
      hours: 8,
      dailyRateInr: 700,
      overtimeInr: 0,
      advanceInr: 100,
      transcript: 'Offline queued shift',
    };
    const sync1Res = await worker.req('/api/worklogs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(offlinePayload),
    });
    const sync1Json = await sync1Res.json();
    assert.strictEqual(sync1Res.status, 200);
    assert.strictEqual(sync1Json.data.netDueInr, 600);

    const sync2Res = await worker.req('/api/worklogs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(offlinePayload),
    });
    const sync2Json = await sync2Res.json();
    assert.strictEqual(sync2Res.status, 200);
    assert.strictEqual(sync2Json.deduplicated, true);
    console.log('   ✓ Duplicate offline slipId deduplicated without creating second row');

    // 7. Role & Input Validation Security Checks
    console.log('\n7. Testing Role Ownership & Input Validation Guards');
    const contractorChat = await ramesh.req('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Test' }),
    });
    assert.strictEqual(contractorChat.status, 403, 'Contractors must not invoke worker voice shift API');

    const patchForge = await worker.req(`/api/worklogs/${createdSlip.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'VERIFIED', netDueInr: 99999 }),
    });
    assert.strictEqual(patchForge.status, 403, 'Forging status/netDueInr via PATCH must return 403');

    const workerConfirm = await worker.req(`/api/worklogs/${createdSlip.id}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'CONFIRM' }),
    });
    assert.strictEqual(workerConfirm.status, 403, 'Worker cannot confirm own slip');

    const wrongContractor = await vikram.req(`/api/worklogs/${createdSlip.id}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'CONFIRM' }),
    });
    assert.strictEqual(wrongContractor.status, 403, 'Unassigned contractor Vikram cannot verify Ramesh slip');

    const wrongContractorGet = await vikram.req(`/api/worklogs/${createdSlip.id}`);
    assert.strictEqual(wrongContractorGet.status, 403, 'Vikram cannot inspect Ramesh slip');

    const emptyDispute = await ramesh.req(`/api/worklogs/${createdSlip.id}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'DISPUTE', reason: '' }),
    });
    assert.strictEqual(emptyDispute.status, 400, 'Dispute without reason must return 400');

    const badPay = await ramesh.req('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workerId: 'worker_raju_01', amountInr: -500 }),
    });
    assert.strictEqual(badPay.status, 400, 'Negative payment must return 400');
    console.log('   ✓ All role separation, tenant isolation, & validation guards enforced cleanly');

    // 8. Two-Sided Dispute Preservation, Notifications, Worksites, Language & Payments
    console.log('\n8. Testing Dispute Evidence Preservation, Worksites, Notifications, Language Pref & Payments');
    const disputeRes = await ramesh.req(`/api/worklogs/${createdSlip.id}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'DISPUTE',
        reason: 'Only 1h OT worked',
        adjustedNetDue: 575,
      }),
    });
    const disputeJson = await disputeRes.json();
    assert.strictEqual(disputeJson.data.status, 'DISPUTED');
    assert.strictEqual(disputeJson.data.netDueInr, 650, 'Original worker claim ₹650 must stay untouched');
    assert.strictEqual(disputeJson.data.disputedRate, 575);

    const workerAcceptRes = await worker.req(`/api/worklogs/${createdSlip.id}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'WORKER_ACCEPT' }),
    });
    const workerAcceptJson = await workerAcceptRes.json();
    assert.strictEqual(workerAcceptJson.data.status, 'VERIFIED');
    assert.strictEqual(workerAcceptJson.data.netDueInr, 575);
    assert.strictEqual(workerAcceptJson.verification.originalNetDue, 650);

    // Check reconciled /api/ledger balances after offline dedup (+600 PENDING) and accepted dispute (+575 VERIFIED)
    const midLedger = await (await worker.req('/api/ledger')).json();
    const s = midLedger.summary;
    assert.strictEqual(
      s.verifiedWages + s.uncontestedWages + s.pendingWages + s.disputedClaimedWages,
      s.totalNetClaimed,
      'Status partition sums must equal totalNetClaimed exactly'
    );
    assert.strictEqual(
      s.totalNetClaimed - s.totalStandaloneAdvances - s.totalPaymentsReceived,
      s.totalOutstandingBalance,
      'Total claimed minus deductions must equal totalOutstandingBalance'
    );
    assert.strictEqual(
      s.verifiedWages,
      1465 + 575,
      'Verified wages must reflect settled ₹575 amount'
    );

    const siteRes = await ramesh.req('/api/worksites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Sector 45 Metro Site', location: 'Gurugram' }),
    });
    assert.strictEqual(siteRes.status, 201);

    const langPrefRes = await worker.req('/api/profile/language', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'ur' }),
    });
    const langPrefJson = await langPrefRes.json();
    assert.strictEqual(langPrefJson.language, 'ur');

    const notifRes = await worker.req('/api/notifications');
    const notifJson = await notifRes.json();
    assert.ok(Array.isArray(notifJson.data) && notifJson.data.length > 0, 'Worker must receive in-app notification');

    const payRes = await ramesh.req('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workerId: 'worker_raju_01', amountInr: 250, method: 'UPI' }),
    });
    assert.strictEqual(payRes.status, 200);

    const speechHealth = await (await anon.req('/api/speech/health')).json();
    assert.strictEqual(speechHealth.success, true);
    assert.ok(speechHealth.languages.te && speechHealth.languages.ur);
    assert.strictEqual(typeof speechHealth.grokConfigured, 'boolean');
    assert.ok(speechHealth.grokChatModel && speechHealth.grokSttModel);

    // 9. Grok TTS fallback, <80% Noise Alert, Step 5 Weekly Bill, 24h Uncontested, & Contractor Demo Action
    console.log('\n9. Testing Grok TTS route, <80% Noise Alert, Step 5 Bill, 24h No-Reply, & Contractor Demo Handshake');
    const ttsRes = await anon.req('/api/speech/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Namaste Raju', lang: 'hi' }),
    });
    assert.strictEqual(ttsRes.status, 200);
    const ttsJson = await ttsRes.json();
    assert.strictEqual(typeof ttsJson.success, 'boolean');

    const noiseChat = await (await worker.req('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Saat sau rupay',
        simulateNoise: true,
        asrConfidence: 0.61,
      }),
    })).json();
    assert.strictEqual(noiseChat.data.action, 'NOISE_RETRY');
    assert.strictEqual(noiseChat.data.noiseAlert, true);

    const billChat = await (await worker.req('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Ramesh se kitna baaki hai? Bill bhej do.',
      }),
    })).json();
    assert.strictEqual(billChat.data.action, 'OPEN_UPI_BILL');
    assert.strictEqual(billChat.data.cardData.type, 'WEEKLY_BILL');

    // Create a pending slip and verify Simulate 24h No-Reply -> UNCONTESTED
    const pendingSlipRes = await worker.req('/api/worklogs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slipId: 'SLIP-24H-TEST-001',
        contractorId: 'contractor_ramesh_01',
        hours: 8,
        dailyRateInr: 700,
        overtimeInr: 0,
        advanceInr: 0,
        transcript: 'Ramesh site 8h 700',
      }),
    });
    const pendingSlipJson = await pendingSlipRes.json();
    assert.strictEqual(pendingSlipRes.status, 200);

    const uncontestedRes = await worker.req(`/api/worklogs/${pendingSlipJson.data.id}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'AUTO_UNCONTESTED', simulateNoReply: true }),
    });
    const uncontestedJson = await uncontestedRes.json();
    assert.strictEqual(uncontestedRes.status, 200);
    assert.strictEqual(uncontestedJson.data.status, 'UNCONTESTED');

    // Create another pending slip and test Contractor Demo View 1-tap Confirm
    const demoSlipRes = await worker.req('/api/worklogs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slipId: 'SLIP-DEMO-HANDSHAKE-002',
        contractorId: 'contractor_ramesh_01',
        hours: 9,
        overtimeHours: 2,
        dailyRateInr: 700,
        overtimeInr: 150,
        advanceInr: 200,
        transcript: 'Aaj Ramesh contractor ke site pe 9 ghante kaam kiya, 2 ghanta OT, 200 kharchi liya.',
      }),
    });
    const demoSlipJson = await demoSlipRes.json();
    assert.strictEqual(demoSlipRes.status, 200);

    const demoConfirmRes = await worker.req('/api/demo/contractor-action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workLogId: demoSlipJson.data.id, action: 'CONFIRM' }),
    });
    const demoConfirmJson = await demoConfirmRes.json();
    assert.strictEqual(demoConfirmRes.status, 200);
    assert.strictEqual(demoConfirmJson.data.status, 'VERIFIED');
    assert.ok(demoConfirmJson.spokenAlert.includes('₹650'));
    console.log('   ✓ Grok TTS fallback, <80% Noise Alert, Weekly Bill, 24h Uncontested, & Contractor Demo Handshake passed');

    // Verify Voice Preferences persistence & strict selected-language chat
    const voicePrefRes = await worker.req('/api/profile/language', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        language: 'te',
        voiceGender: 'female',
        speechRate: 1.1,
        speechPitch: 1.05,
      }),
    });
    const voicePrefJson = await voicePrefRes.json();
    assert.strictEqual(voicePrefRes.status, 200);
    assert.strictEqual(voicePrefJson.language, 'te');
    assert.strictEqual(voicePrefJson.voiceGender, 'female');
    assert.strictEqual(voicePrefJson.speechRate, 1.1);

    // Partial update of voiceGender without language must NOT reset language back to 'en'
    const partialVoiceRes = await worker.req('/api/profile/language', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voiceGender: 'male' }),
    });
    const partialVoiceJson = await partialVoiceRes.json();
    assert.strictEqual(partialVoiceJson.language, 'te', 'Partial voice preference update must preserve existing language');
    assert.strictEqual(partialVoiceJson.voiceGender, 'male');

    const getLangPref = await (await worker.req('/api/profile/language')).json();
    assert.strictEqual(getLangPref.language, 'te');
    assert.strictEqual(getLangPref.voiceGender, 'male');

    // Strict selected language chat in English even when input is Hinglish
    const strictEnChat = await (await worker.req('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Aaj Ramesh contractor site pe 9 ghante kaam kiya',
        lang: 'en',
        sessionContext: { sessionId: 'strict_en_session', stage: 'IDLE' },
      }),
    })).json();
    assert.strictEqual(strictEnChat.success, true);
    assert.ok(
      strictEnChat.data.speakText.includes('daily wage') || strictEnChat.data.speakText.includes('Noted'),
      `Expected strict English chat reply, got: ${strictEnChat.data.speakText}`
    );

    // Strict selected language chat in Telugu (even when romanized words appear)
    const strictTeChat = await (await worker.req('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Ramesh site lo ee roju 9 hours work chesanu, 200 advance',
        lang: 'te',
        sessionContext: { sessionId: 'strict_te_session', stage: 'IDLE' },
      }),
    })).json();
    assert.strictEqual(strictTeChat.success, true);
    assert.ok(
      /[\u0C00-\u0C7F]/.test(strictTeChat.data.speakText),
      `Expected strict Telugu chat reply, got: ${strictTeChat.data.speakText}`
    );
    console.log('   ✓ Voice preferences persistence & strict selected-language /api/chat passed');

    const logoutRes = await worker.req('/api/auth/logout', { method: 'POST' });
    assert.strictEqual(logoutRes.status, 200);
    const afterLogoutMe = await worker.req('/api/auth/me');
    const afterLogoutJson = await afterLogoutMe.json();
    assert.strictEqual(afterLogoutJson.authenticated, false);
    console.log('   ✓ Dispute audit trail, worksite creation, RTL language persistence, notifications, payment, & logout passed');

    // Clean reset after tests
    await resetAndSeedDatabase();

    console.log('\n================================================================================');
    console.log('ALL PRODUCTION AUTH, MULTILINGUAL, SECURITY & VERIFICATION TESTS PASSED CLEANLY');
    console.log('================================================================================');
  } catch (err) {
    console.error('Integration test failed:', err);
    exitCode = 1;
  } finally {
    if (server) server.kill();
    process.exit(exitCode);
  }
}

runTests();
