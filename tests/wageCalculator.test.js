import assert from 'node:assert';
import {
  calculateNetDue,
  calculateOvertimeAmount,
  calculateLedgerSummary,
  groupLogsByContractor,
  formatINRPlain,
  formatINR,
  formatDeductionINR,
} from '../src/services/wageCalculator.js';
import {
  normalizeSpokenNumber,
  normalizeIndicDigits,
  extractWorkLogEntities,
  detectSpokenLanguageBlend,
} from '../src/services/entityExtractor.js';
import { isGrokConfigured, getGrokConfig } from '../src/services/grokService.js';
import {
  processWorkerVoiceMessage,
  INTENTS,
} from '../src/services/aiAgent.js';
import { buildDisputeProofPDFDoc } from '../src/services/pdfGenerator.js';
import { SAMPLE_WORK_LOGS, SAMPLE_PAYMENTS, SAMPLE_ADVANCES } from '../src/lib/sampleData.js';
import { LANGUAGES, DIALECTS, getLanguageMeta } from '../src/i18n/config.js';
import {
  translate,
  resolveLangCode,
  getTranslationCoverage,
  getAllLanguagesCoverage,
  getMissingTranslationKeys,
  formatLocalizedCurrency,
  formatLocalizedDeduction,
} from '../src/i18n/index.js';
import { selectBestVoice, chunkSpeechText } from '../src/services/voice/speechSynthesisService.js';
import { normalizeVoicePreferences } from '../src/services/voice/voicePreferences.js';
import { normalizePhone, hashPassword, verifyPassword } from '../src/lib/password.js';
import { getSpeechLangConfig } from '../src/services/speech/speechLanguageConfig.js';

console.log('--- RUNNING MAZDOOR MITRA COMPREHENSIVE UNIT TESTS ---');

// TEST 1: Net Due Calculation & Zero Edge Case
console.log('Test 1: Net Due Calculation Formula & Zero Handling');
{
  const netDue = calculateNetDue({ dailyRateInr: 700, overtimeInr: 150, advanceInr: 200 });
  assert.strictEqual(netDue, 650, 'Net due should be ₹650');

  const zeroDue = calculateNetDue({ dailyRateInr: 500, overtimeInr: 0, advanceInr: 500 });
  assert.strictEqual(zeroDue, 0, 'Net due should be ₹0 when advance equals wage');

  const otCalc = calculateOvertimeAmount(2, 75);
  assert.strictEqual(otCalc, 150);
  console.log('✓ PASS: Net due and zero-balance formulas exact');
}

// TEST 2: Spoken Hindi Numbers Normalization
console.log('\nTest 2: Spoken Colloquial Number Normalization');
{
  assert.strictEqual(normalizeSpokenNumber('dedh sau'), 150);
  assert.strictEqual(normalizeSpokenNumber('dhai sau'), 250);
  assert.strictEqual(normalizeSpokenNumber('paanch sau'), 500);
  assert.strictEqual(normalizeSpokenNumber('saat sau'), 700);
  assert.strictEqual(normalizeSpokenNumber('aath sau'), 800);
  console.log('✓ PASS: All colloquial spoken terms correctly mapped to INR');
}

// TEST 3: Entity Extraction Turn 1 (Must NOT grab 200 kharchi as OT pay!)
console.log('\nTest 3: Entity Extraction - Turn 1 (Utterance with missing rate)');
{
  const utterance = 'Aaj Ramesh contractor ke site pe 9 ghante kaam kiya, 2 ghanta OT, 200 kharchi liya.';
  const result = extractWorkLogEntities(utterance);

  assert.strictEqual(result.entities.contractorName, 'Ramesh Contractor');
  assert.strictEqual(result.entities.hours, 9);
  assert.strictEqual(result.entities.overtimeHours, 2);
  assert.strictEqual(result.entities.advanceInr, 200);
  assert.strictEqual(result.entities.overtimeInr, undefined, 'Must NOT treat 200 kharchi as overtimeInr');
  assert.strictEqual(result.entities.dailyRateInr, undefined);
  assert.strictEqual(result.isComplete, false);
  assert.ok(result.missingFields.includes('dailyRateInr'));
  console.log('✓ PASS: Detected 9h, 2h OT, ₹200 advance, and left dailyRateInr & overtimeInr missing');
}

// TEST 4: Entity Extraction Turn 2 (Follow-up rates answer)
console.log('\nTest 4: Entity Extraction - Turn 2 (Answering rates)');
{
  const turn1Context = {
    contractorName: 'Ramesh Contractor',
    hours: 9,
    overtimeHours: 2,
    advanceInr: 200,
    transcript: 'Aaj Ramesh contractor ke site pe 9 ghante kaam kiya, 2 ghanta OT, 200 kharchi liya.',
  };
  const utterance = 'Saat sau, aur OT ka dedh sau.';
  const result = extractWorkLogEntities(utterance, turn1Context);

  assert.strictEqual(result.entities.dailyRateInr, 700);
  assert.strictEqual(result.entities.overtimeInr, 150);
  assert.strictEqual(result.entities.netDueInr, 650);
  assert.strictEqual(result.isComplete, true);
  assert.ok(result.entities.transcript.includes('9 ghante kaam kiya'));
  console.log('✓ PASS: Resolved daily wage ₹700, OT ₹150, net due ₹650, and preserved transcript');
}

// TEST 5: Misheard Input Correction (Colloquial & Numeric)
console.log('\nTest 5: Misheard Input Correction');
{
  const currentContext = {
    contractorName: 'Ramesh Contractor',
    hours: 9,
    overtimeHours: 2,
    dailyRateInr: 700,
    overtimeInr: 150,
    advanceInr: 200,
  };
  const r1 = extractWorkLogEntities('Nahi, saat sau nahi, aath sau.', currentContext);
  assert.strictEqual(r1.entities.dailyRateInr, 800);
  assert.strictEqual(r1.entities.netDueInr, 750);

  const r2 = extractWorkLogEntities('Nahi, 700 nahi, 900.', currentContext);
  assert.strictEqual(r2.entities.dailyRateInr, 900);
  assert.strictEqual(r2.entities.netDueInr, 850);
  console.log('✓ PASS: Colloquial and numeric corrections update net due properly');
}

// TEST 6: Sample Seed Data Financial Balance Integrity (No Double-Counting Advances)
console.log('\nTest 6: Sample Ledger Calculations (Linked Advances Must Not Double-Count)');
{
  // Simulate linked advances as created by seed.js
  const linkedAdvances = SAMPLE_ADVANCES.map((a, idx) => ({
    ...a,
    workLogId: `linked_${idx}`,
  }));
  const summary = calculateLedgerSummary(SAMPLE_WORK_LOGS, SAMPLE_PAYMENTS, linkedAdvances);

  // Gross = (700+175) + (700+90) + (700+250) + (700+150) + 750 = 4215
  // Advances = 200 + 100 + 200 = 500
  // Payments = 1000
  // Outstanding = 4215 - 500 - 1000 = 2715
  assert.strictEqual(summary.grossEarnings, 4215);
  assert.strictEqual(summary.totalAdvances, 500);
  assert.strictEqual(summary.totalPaymentsReceived, 1000);
  assert.strictEqual(summary.totalOutstandingBalance, 2715);
  assert.strictEqual(summary.counts.verified, 2);
  assert.strictEqual(summary.counts.pending, 1);
  assert.strictEqual(summary.counts.disputed, 1);
  assert.strictEqual(summary.counts.uncontested, 1);

  const groups = groupLogsByContractor(SAMPLE_WORK_LOGS, SAMPLE_PAYMENTS, linkedAdvances);
  // Ramesh: Gross 3465 - Adv 500 - Paid 1000 = 1965
  // Vikram: Gross 750 - Adv 0 - Paid 0 = 750
  assert.strictEqual(groups['contractor_ramesh_01'].outstandingBalance, 1965);
  assert.strictEqual(groups['contractor_vikram_02'].outstandingBalance, 750);
  console.log('✓ PASS: Total outstanding ₹2,715 (Ramesh ₹1,965 + Vikram ₹750)');
}

// TEST 7: AI Conversational Agent 3-Turn Flow, History, and Zero Balance Check
console.log('\nTest 7: AI Conversational Agent Flows & Zero Balance Check');
async function testAiDialogue() {
  const t1 = await processWorkerVoiceMessage({
    message: 'Aaj Ramesh contractor ke site pe 9 ghante kaam kiya, 2 ghanta OT, 200 kharchi liya.',
  });
  assert.strictEqual(t1.intent, INTENTS.RECORD_WORKDAY);
  assert.strictEqual(t1.stage, 'AWAITING_DETAILS');
  assert.strictEqual(t1.cardData.overtimeInr, undefined);

  const t2 = await processWorkerVoiceMessage({
    message: 'Saat sau, aur OT ka dedh sau.',
    sessionContext: { stage: t1.stage, draftLog: t1.draftLog },
  });
  assert.strictEqual(t2.stage, 'AWAITING_CONFIRMATION');
  assert.strictEqual(t2.cardData.netDueInr, 650);

  const t3 = await processWorkerVoiceMessage({
    message: 'Haan, bhej do.',
    sessionContext: { stage: t2.stage, draftLog: t2.draftLog },
  });
  assert.strictEqual(t3.action, 'CREATE_WORK_LOG');
  assert.strictEqual(t3.payload.netDueInr, 650);
  assert.ok(t3.payload.transcript.includes('9 ghante kaam kiya'), 'Must preserve shift transcript on confirmation');

  // Check zero balance does NOT return hardcoded 2315!
  const balZero = await processWorkerVoiceMessage({
    message: 'Ramesh se kitna baaki hai?',
    ledgerData: { rameshBalance: 0, totalBalance: 0 },
  });
  assert.ok(balZero.speakText.includes('₹0'), `Expected ₹0, got: ${balZero.speakText}`);

  // Check GET_HISTORY intent
  const hist = await processWorkerVoiceMessage({
    message: 'Pichhla kaam dikhao',
    ledgerData: { totalBalance: 2715, recentLogs: SAMPLE_WORK_LOGS },
  });
  assert.strictEqual(hist.intent, INTENTS.GET_HISTORY);
  assert.ok(hist.displayText.includes('SLIP-2026-101'));

  console.log('✓ PASS: Multi-turn dialogue, transcript preservation, history, and ₹0 balance verified');
}

// TEST 8: PDF Document Generation Integrity (No garbled ₹ / ✓, all logs included)
console.log('\nTest 8: PDF Dispute Proof Generation Check');
function testPdfGeneration() {
  const { doc, filename } = buildDisputeProofPDFDoc({
    worker: { name: 'Raju Kumar', trade: 'Raj Mistry', phone: '+91 98765 43210', upiId: 'raju.mazdoor@upi' },
    contractor: 'All Registered Contractors',
    workLogs: SAMPLE_WORK_LOGS,
    payments: SAMPLE_PAYMENTS,
  });
  assert.ok(filename.endsWith('.pdf'));
  const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
  assert.ok(pdfBuffer.length > 2000, 'PDF buffer must be valid and non-empty');
  const rawStr = pdfBuffer.toString('latin1');
  assert.ok(!rawStr.includes('₹'), 'Must not contain raw Unicode Rupee symbol incompatible with Helvetica');
  assert.ok(rawStr.includes('Rs. 2,715'), 'Must contain clean ASCII Rs. 2,715 balance');
  assert.ok(rawStr.includes('SLIP-2026-105'), 'Must include all 5 work slips');
  assert.ok(rawStr.includes('SENT & UNCONTESTED'), 'Must represent UNCONTESTED status accurately');
  assert.strictEqual(formatINRPlain(2715), 'Rs. 2,715');
  console.log(`✓ PASS: Generated clean PDF (${pdfBuffer.length} bytes) with deterministic evidence & Rs. formatting`);
}

// TEST 9: Multilingual i18n (22 Scheduled Indian Languages + English + Dialects + RTL)
console.log('\nTest 9: Multilingual Configuration, Coverage, Dialects & RTL Scripts');
function testMultilingualI18n() {
  assert.strictEqual(LANGUAGES.length, 23, 'Must configure 22 scheduled Indian languages + English (23 total)');
  assert.ok(DIALECTS.length >= 3, 'Must include Bhojpuri, Chhattisgarhi & Hinglish extensible dialects');

  const rtlLangs = ['ur', 'ks', 'sd'];
  for (const code of rtlLangs) {
    assert.strictEqual(getLanguageMeta(code).dir, 'rtl', `${code} must use dir="rtl"`);
  }
  assert.strictEqual(getLanguageMeta('te').dir, 'ltr');
  assert.strictEqual(getLanguageMeta('hi').reviewStatus, 'verified');
  assert.strictEqual(getLanguageMeta('te').reviewStatus, 'verified');

  assert.strictEqual(resolveLangCode('bho'), 'hi');
  assert.strictEqual(resolveLangCode('hi-IN'), 'hi');
  assert.strictEqual(resolveLangCode('te-IN'), 'te');

  const hiNav = translate('hi', 'navigation.bolo');
  const teNav = translate('te', 'navigation.bolo');
  const urNav = translate('ur', 'navigation.bolo');
  assert.notStrictEqual(hiNav, translate('en', 'navigation.bolo'), 'Hindi nav must not fall back to English');
  assert.notStrictEqual(teNav, translate('en', 'navigation.bolo'), 'Telugu nav must not fall back to English');
  assert.notStrictEqual(urNav, translate('en', 'navigation.bolo'), 'Urdu nav must not fall back to English');
  assert.ok(translate('te', 'pdf.subtitle').length > 0);
  assert.notStrictEqual(translate('te', 'pdf.subtitle'), translate('en', 'pdf.subtitle'));

  const cov = getAllLanguagesCoverage();
  assert.strictEqual(cov.length, 23);
  const enCov = getTranslationCoverage('en');
  const hiCov = getTranslationCoverage('hi');
  const teCov = getTranslationCoverage('te');
  assert.strictEqual(enCov.coveragePercent, 100);
  assert.strictEqual(hiCov.coveragePercent, 100);
  assert.strictEqual(teCov.coveragePercent, 100);
  for (const item of cov) {
    assert.ok(item.translatedKeys >= 20, `${item.code} should have translated core keys (got ${item.translatedKeys})`);
  }
  console.log(`✓ PASS: All 23 languages + ${DIALECTS.length} dialects loaded; en/hi/te at 100% coverage, ur/ks/sd RTL verified`);
}

// TEST 10: Telugu Multi-Turn AI Dialogue + Indic Digit Normalization + Localized Hindi/English Flows
console.log('\nTest 10: Telugu & Indic Script Multi-Turn Voice Processing');
async function testTeluguAndIndicFlows() {
  assert.strictEqual(normalizeIndicDigits('९ घंटे और २०० रुपये'), '9 घंटे और 200 रुपये');
  assert.strictEqual(normalizeIndicDigits('౨౦౦ రూపాయలు'), '200 రూపాయలు');

  const registeredContractors = [
    { id: 'contractor_ramesh_01', name: 'Ramesh Contractor', phone: '+91 98123 45678' },
  ];

  // Turn 1 in Telugu
  const teTurn1 = await processWorkerVoiceMessage({
    message: 'ఈరోజు రమేష్ కాంట్రాక్టర్ దగ్గర 9 గంటలు పని చేశాను. 2 గంటలు ఓవర్ టైం చేశాను. 200 రూపాయలు అడ్వాన్స్ తీసుకున్నాను.',
    lang: 'te',
    registeredContractors,
  });
  assert.strictEqual(teTurn1.stage, 'AWAITING_DETAILS');
  assert.strictEqual(teTurn1.cardData.contractorId, 'contractor_ramesh_01');
  assert.strictEqual(teTurn1.cardData.hours, 9);
  assert.strictEqual(teTurn1.cardData.overtimeHours, 2);
  assert.strictEqual(teTurn1.cardData.advanceInr, 200);
  assert.ok(teTurn1.speakText.includes('కూలీ'), `Expected Telugu prompt, got: ${teTurn1.speakText}`);

  // Turn 2 in Telugu
  const teTurn2 = await processWorkerVoiceMessage({
    message: 'రోజు కూలీ 700, ఓవర్ టైం 150',
    lang: 'te',
    sessionContext: { stage: teTurn1.stage, draftLog: teTurn1.draftLog },
    registeredContractors,
  });
  assert.strictEqual(teTurn2.stage, 'AWAITING_CONFIRMATION');
  assert.strictEqual(teTurn2.cardData.dailyRateInr, 700);
  assert.strictEqual(teTurn2.cardData.overtimeInr, 150);
  assert.strictEqual(teTurn2.cardData.netDueInr, 650);
  assert.ok(teTurn2.speakText.includes('₹650'), `Expected Telugu ₹650 confirmation, got: ${teTurn2.speakText}`);

  // Turn 3 in Telugu
  const teTurn3 = await processWorkerVoiceMessage({
    message: 'అవును, పంపండి',
    lang: 'te',
    sessionContext: { stage: teTurn2.stage, draftLog: teTurn2.draftLog },
    registeredContractors,
  });
  assert.strictEqual(teTurn3.action, 'CREATE_WORK_LOG');
  assert.strictEqual(teTurn3.payload.netDueInr, 650);
  assert.strictEqual(teTurn3.payload.language, 'te');
  assert.ok(teTurn3.speakText.includes('వేతన స్లిప్'), `Expected Telugu slip confirmation, got: ${teTurn3.speakText}`);

  // Hindi Devanagari follow-up reply verification
  const hiTurn1 = await processWorkerVoiceMessage({
    message: 'आज रमेश ठेकेदार के साइट पर 8 घंटे काम किया, 100 रुपये खर्ची लिया',
    lang: 'hi',
    registeredContractors,
  });
  assert.strictEqual(hiTurn1.stage, 'AWAITING_DETAILS');
  assert.ok(hiTurn1.speakText.includes('दिहाड़ी'), `Expected Hindi reply, got: ${hiTurn1.speakText}`);

  console.log('✓ PASS: Telugu 3-turn shift recording (₹650), Hindi Devanagari, and Indic numeral normalization verified');
}

// TEST 11: Auth Cryptography & Speech Language Matrix
console.log('\nTest 11: Password Hashing, Phone Normalization & Speech Config');
function testAuthAndSpeech() {
  assert.strictEqual(normalizePhone('9876543210'), '+91 98765 43210');
  assert.strictEqual(normalizePhone('+919876543210'), '+91 98765 43210');

  const hash = hashPassword('mazdoor123');
  assert.ok(hash.includes(':'));
  assert.strictEqual(verifyPassword('mazdoor123', hash), true);
  assert.strictEqual(verifyPassword('wrongpass', hash), false);

  const teSpeech = getSpeechLangConfig('te');
  assert.strictEqual(teSpeech.bcp47, 'te-IN');
  assert.strictEqual(teSpeech.sarvam, true);
  const bdoSpeech = getSpeechLangConfig('brx');
  assert.strictEqual(bdoSpeech.browserSttLikely, false);
  assert.strictEqual(bdoSpeech.bhashini, true);
  console.log('✓ PASS: scrypt password verification, E.164/IN phone normalization, and BCP-47 speech matrix verified');
}

// TEST 12: Branded PDF with Embedded Logo & Language Tag
console.log('\nTest 12: Branded PDF Wage Evidence (Logo & Multilingual Metadata)');
function testBrandedPdf() {
  const { doc } = buildDisputeProofPDFDoc({
    worker: { name: 'Raju Kumar', trade: 'Mason', phone: '+91 98765 43210' },
    workLogs: SAMPLE_WORK_LOGS,
    payments: SAMPLE_PAYMENTS,
    lang: 'te',
  });
  const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
  const rawStr = pdfBuffer.toString('latin1');
  assert.ok(
    rawStr.includes('Telugu') && rawStr.includes('te-IN'),
    'Must stamp Telugu (te-IN) language metadata on PDF header'
  );
  assert.ok(pdfBuffer.length > 20000, `Expected embedded PNG logo in PDF (>20KB), got ${pdfBuffer.length} bytes`);
  console.log(`✓ PASS: Branded PDF includes embedded MazdoorMitra logo & Telugu metadata (${pdfBuffer.length} bytes)`);
}

// TEST 13: Exact Financial Reconciliation (Verified + Uncontested + Pending + Disputed Claim - Payments - Standalone Advances)
console.log('\nTest 13: Financial Reconciliation, Status Separation & No Double-Counting');
function testFinancialReconciliation() {
  // Scenario reproducing Verified ₹1,465 + Pending ₹650 + Disputed Proposed ₹1,300 (Claim ₹1,500) - ₹1,000 Paid = ₹2,615
  const logs = [
    { id: '1', contractorId: 'c1', contractorName: 'C1', status: 'VERIFIED', dailyRateInr: 700, overtimeInr: 175, advanceInr: 0, netDueInr: 875 },
    { id: '2', contractorId: 'c1', contractorName: 'C1', status: 'VERIFIED', dailyRateInr: 700, overtimeInr: 90, advanceInr: 200, netDueInr: 590 },
    { id: '3', contractorId: 'c1', contractorName: 'C1', status: 'PENDING', dailyRateInr: 700, overtimeInr: 150, advanceInr: 200, netDueInr: 650 },
    { id: '4', contractorId: 'c1', contractorName: 'C1', status: 'DISPUTED', dailyRateInr: 700, overtimeInr: 250, advanceInr: 100, netDueInr: 850, disputedRate: 725 },
    { id: '5', contractorId: 'c1', contractorName: 'C1', status: 'DISPUTED', dailyRateInr: 700, overtimeInr: 150, advanceInr: 200, netDueInr: 650, disputedRate: 575 },
  ];
  const payments = [{ contractorId: 'c1', amountInr: 1000 }];
  // Mix linked advance (must NOT double count) + standalone advance (150 MUST count)
  const mixedAdvances = [
    { contractorId: 'c1', workLogId: '2', amountInr: 200 },
    { contractorId: 'c1', workLogId: null, amountInr: 150 },
  ];

  const baseSum = calculateLedgerSummary(logs, payments, [{ contractorId: 'c1', workLogId: '2', amountInr: 200 }]);
  assert.strictEqual(baseSum.verifiedWages, 1465);
  assert.strictEqual(baseSum.pendingWages, 650);
  assert.strictEqual(baseSum.disputedClaimedWages, 1500);
  assert.strictEqual(baseSum.disputedProposedWages, 1300);
  assert.strictEqual(baseSum.disputedVariance, 200);
  assert.strictEqual(
    baseSum.verifiedWages + baseSum.uncontestedWages + baseSum.pendingWages + baseSum.disputedClaimedWages,
    baseSum.totalNetClaimed
  );
  assert.strictEqual(baseSum.totalOutstandingBalance, 2615, '1465 + 650 + 1500 - 1000 must equal ₹2,615');
  assert.strictEqual(baseSum.verifiedPayableBalance, 465, 'Verified ₹1,465 - Paid ₹1,000 must equal ₹465 payable now');
  assert.strictEqual(baseSum.contractorAgreedBalance, 2415);

  const withStandalone = calculateLedgerSummary(logs, payments, mixedAdvances);
  assert.strictEqual(withStandalone.totalStandaloneAdvances, 150);
  assert.strictEqual(withStandalone.totalAdvances, 850, '700 shift advances + 150 standalone = 850 (no linked double count)');
  assert.strictEqual(withStandalone.totalOutstandingBalance, 2465, '2615 - 150 standalone advance = 2465');
  assert.strictEqual(withStandalone.verifiedPayableBalance, 315, '465 - 150 standalone advance = 315');

  const overpaid = calculateLedgerSummary(
    [{ contractorId: 'c1', status: 'VERIFIED', dailyRateInr: 500, overtimeInr: 0, advanceInr: 0 }],
    [{ contractorId: 'c1', amountInr: 700 }],
    []
  );
  assert.strictEqual(overpaid.totalOutstandingBalance, 0);
  assert.strictEqual(overpaid.overpaidCredit, 200);

  const grouped = groupLogsByContractor(logs, payments, mixedAdvances);
  assert.strictEqual(grouped['c1'].outstandingBalance, 2465);
  assert.strictEqual(grouped['c1'].verifiedPayableBalance, 315);

  // Verify translation placeholders have no leftover demo phone number
  assert.ok(!translate('en', 'auth.phonePlaceholder').includes('98765'));
  assert.ok(!translate('hi', 'auth.phonePlaceholder').includes('98765'));
  assert.ok(!translate('te', 'auth.phonePlaceholder').includes('98765'));
  assert.strictEqual(getTranslationCoverage('hi').coveragePercent, 100);
  assert.strictEqual(getTranslationCoverage('te').coveragePercent, 100);
  console.log('✓ PASS: Financial reconciliation (₹2,615 breakdown, ₹465 verified payable), no double-counting, & i18n parity verified');
}

// TEST 14: Code-Mixed Language Blends, Noise Confidence Gate (<80%), Numeric Correction, Weekly Bill & Grok Adapter
console.log('\nTest 14: Code-Mixed Blends, Noise Gate (<80%), Numeric Correction & Grok Config');
async function testCodeMixNoiseAndGrok() {
  assert.strictEqual(detectSpokenLanguageBlend('Aaj Ramesh contractor ke site pe 9 ghante kaam kiya'), 'hinglish');
  assert.strictEqual(detectSpokenLanguageBlend('Ramesh mestri daggara 9 gantalu work chesanu, 200 advance teeskunna'), 'telugu-english');
  assert.strictEqual(detectSpokenLanguageBlend('Ramesh site var 9 taas kaam kela ani 200 uchal ghetla'), 'marathi-hindi');
  assert.strictEqual(detectSpokenLanguageBlend('Inniku Ramesh site la 9 mani neram velai senjen'), 'tamil-english');
  assert.strictEqual(detectSpokenLanguageBlend('Aaj Ramesh thekedar ke site par kaam kaini, du sau kharcha'), 'bhojpuri');

  assert.strictEqual(normalizeSpokenNumber('satshe'), 700);
  assert.strictEqual(normalizeSpokenNumber('ezhunooru'), 700);
  assert.strictEqual(normalizeSpokenNumber('edu vandalu'), 700);
  assert.strictEqual(normalizeSpokenNumber('du sau'), 200);

  // Noise gate (<80%) must NEVER save figures silently and must trigger NOISE_RETRY
  const noisy = await processWorkerVoiceMessage({
    message: 'Saat sau aur dedh sau',
    sessionContext: {
      stage: 'AWAITING_DETAILS',
      draftLog: { contractorName: 'Ramesh Contractor', hours: 9, advanceInr: 200 },
    },
    asrConfidence: 0.61,
  });
  assert.strictEqual(noisy.action, 'NOISE_RETRY');
  assert.strictEqual(noisy.noiseAlert, true);
  assert.strictEqual(noisy.draftLog.dailyRateInr, undefined, 'Must NEVER save low-confidence rupee figure');
  assert.ok(noisy.speakText.toLowerCase().includes('shor'), `Expected Hinglish noise prompt, got: ${noisy.speakText}`);

  // Standalone numeric correction during confirmation ("800" or "Nahi, saat sau nahi aath sau")
  const corrected = await processWorkerVoiceMessage({
    message: '800',
    sessionContext: {
      stage: 'AWAITING_CONFIRMATION',
      draftLog: {
        contractorName: 'Ramesh Contractor',
        hours: 9,
        dailyRateInr: 700,
        overtimeInr: 150,
        advanceInr: 200,
        netDueInr: 650,
      },
    },
  });
  assert.strictEqual(corrected.intent, INTENTS.CORRECT_RECORD);
  assert.strictEqual(corrected.cardData.dailyRateInr, 800);
  assert.strictEqual(corrected.cardData.netDueInr, 750);

  // Step 5 itemized weekly bill
  const bill = await processWorkerVoiceMessage({
    message: 'Ramesh se kitna baaki hai? Bill bhej do.',
    ledgerData: {
      totalBalance: 1965,
      contractorBalances: [
        {
          contractorId: 'contractor_ramesh_01',
          contractorName: 'Ramesh Contractor',
          outstandingBalance: 1965,
          summary: { counts: { verified: 4, pending: 0, disputed: 0 } },
          logs: SAMPLE_WORK_LOGS.slice(0, 4).map((l) => ({ ...l, status: 'VERIFIED' })),
        },
      ],
    },
  });
  assert.strictEqual(bill.action, 'OPEN_UPI_BILL');
  assert.strictEqual(bill.cardData.type, 'WEEKLY_BILL');
  assert.strictEqual(bill.cardData.amount, 1965);
  assert.ok(bill.speakText.includes('sab slips verified hain'), `Expected verified status in bill reply, got: ${bill.speakText}`);

  const cfg = getGrokConfig();
  assert.strictEqual(typeof cfg.configured, 'boolean');
  assert.strictEqual(isGrokConfigured(), Boolean(process.env.XAI_API_KEY || process.env.GROK_API_KEY));
  console.log('✓ PASS: Code-mixed blends, <80% noise gate, numeric correction, Step 5 bill, & Grok config verified');
}

// TEST 15: Zero / -₹0 Normalization & Strict Selected Language Enforcement
console.log('\nTest 15: Zero Currency Normalization (-₹0 Fix), i18n Diagnostics & Strict Selected Language');
async function testZeroFormattingAndStrictLang() {
  assert.strictEqual(formatINR(-0), '₹0');
  assert.strictEqual(formatINRPlain(-0), 'Rs. 0');
  assert.strictEqual(formatDeductionINR(0), '₹0');
  assert.strictEqual(formatDeductionINR(-0), '₹0');
  assert.strictEqual(formatDeductionINR(-0.001), '₹0');
  assert.strictEqual(formatDeductionINR(200), '-₹200');
  assert.strictEqual(formatLocalizedCurrency(-0, 'te'), '₹0');
  assert.strictEqual(formatLocalizedDeduction(0, 'en'), '₹0');
  assert.strictEqual(formatLocalizedDeduction(0, 'hi'), '₹0');
  assert.strictEqual(formatLocalizedDeduction(250, 'te'), '-₹250');

  assert.strictEqual(getMissingTranslationKeys('hi').missingCount, 0);
  assert.strictEqual(getMissingTranslationKeys('te').missingCount, 0);
  assert.ok(getMissingTranslationKeys('as').missingCount > 0, 'Incomplete draft language must report non-zero missing keys');

  // Strict Language Enforcement: Even if user sends Hinglish message while UI selected English, reply must be English!
  const strictEn = await processWorkerVoiceMessage({
    message: 'Aaj Ramesh ke site pe 9 ghante kaam kiya, 200 kharchi',
    lang: 'en',
    strictLanguage: true,
    registeredContractors: [{ id: 'c1', name: 'Ramesh Contractor' }],
  });
  assert.ok(strictEn.speakText.includes('daily wage'), `Expected English follow-up in strict en mode, got: ${strictEn.speakText}`);

  // Strict Telugu Mode with Bill/Balance check & Explain Calculation
  const strictTe = await processWorkerVoiceMessage({
    message: 'Aaj Ramesh ke site pe 9 ghante kaam kiya, 700 dihadi, 200 kharchi',
    lang: 'te',
    strictLanguage: true,
    registeredContractors: [{ id: 'c1', name: 'Ramesh Contractor' }],
  });
  assert.ok(strictTe.speakText.includes('కూలీ'), `Expected Telugu reply in strict te mode, got: ${strictTe.speakText}`);

  const explainEn = await processWorkerVoiceMessage({
    message: 'Explain how calculation was done',
    lang: 'en',
    strictLanguage: true,
    sessionContext: {
      stage: 'AWAITING_CONFIRMATION',
      draftLog: { dailyRateInr: 700, overtimeInr: 150, advanceInr: 200, netDueInr: 650 },
    },
  });
  assert.strictEqual(explainEn.intent, INTENTS.EXPLAIN_CALCULATION);
  assert.ok(explainEn.speakText.includes('₹650'), 'Explain intent must state exact deterministic total');
  console.log('✓ PASS: -₹0 prevention, i18n missing-key diagnostics, & strict selected-language AI verified');
}

// TEST 16: Voice Preferences & SpeechSynthesis Gender/Chunking Logic
console.log('\nTest 16: Voice Gender Selection, Chunking, & Honest Fallback Diagnostics');
function testVoiceSelectionAndChunking() {
  const norm = normalizeVoicePreferences({ voiceGender: 'FEMALE', speechRate: 2.5, speechPitch: 0.2 });
  assert.strictEqual(norm.voiceGender, 'female');
  assert.strictEqual(norm.speechRate, 1.4, 'Rate clamped cleanly');
  assert.strictEqual(norm.speechPitch, 0.7, 'Pitch clamped cleanly');

  const mockVoices = [
    { name: 'Microsoft Ravi - Hindi (India)', lang: 'hi-IN', voiceURI: 'ravi-male' },
    { name: 'Microsoft Swara Online - Hindi (India)', lang: 'hi-IN', voiceURI: 'swara-female' },
    { name: 'Google తెలుగు', lang: 'te-IN', voiceURI: 'google-te' },
  ];

  const femaleHi = selectBestVoice(mockVoices, 'hi', 'female');
  assert.strictEqual(femaleHi.genderMatched, true);
  assert.strictEqual(femaleHi.voice.name, 'Microsoft Swara Online - Hindi (India)');

  const maleHi = selectBestVoice(mockVoices, 'hi', 'male');
  assert.strictEqual(maleHi.genderMatched, true);
  assert.strictEqual(maleHi.voice.name, 'Microsoft Ravi - Hindi (India)');

  // Ungendered Telugu voice must NOT falsely claim explicit female match
  const femaleTe = selectBestVoice(mockVoices, 'te', 'female');
  assert.strictEqual(femaleTe.languageMatched, true);
  assert.strictEqual(femaleTe.genderMatched, false);
  assert.strictEqual(femaleTe.fallbackReason, 'NO_EXPLICIT_GENDER_VOICE');

  // Missing Tamil voice must honestly report NO_NATIVE_LANG_VOICE
  const tamilMissing = selectBestVoice(mockVoices, 'ta', 'auto');
  assert.strictEqual(tamilMissing.languageMatched, false);
  assert.strictEqual(tamilMissing.fallbackReason, 'NO_NATIVE_LANG_VOICE');

  const longText = 'Sentence one recorded for today. Sentence two shows overtime calculation clearly. Sentence three confirms two-sided contractor slip delivery. Sentence four reminds you of UPI options.';
  const chunks = chunkSpeechText(longText, 90);
  assert.ok(chunks.length >= 2, 'Long TTS strings must split into safe utterance chunks');
  assert.ok(chunks.every((c) => c.length <= 90));
  console.log('✓ PASS: Voice gender selection, honest fallback metadata, & TTS chunking verified');
}

// TEST 17: Round 2 Exact Multi-Turn Wage Flow & Relative Date Extraction
console.log('\nTest 17: Round 2 English Multi-Turn Wage Flow & Relative Date Extraction');
async function testRound2WageFlow() {
  const contractors = [{ id: 'c1', name: 'Ramesh Contractor' }];
  const turn1 = await processWorkerVoiceMessage({
    message: 'Today I worked 9 hours for Ramesh contractor, including 2 hours overtime. I took a ₹200 advance.',
    lang: 'en',
    strictLanguage: true,
    registeredContractors: contractors,
  });
  assert.strictEqual(turn1.stage, 'AWAITING_DETAILS');
  assert.strictEqual(turn1.draftLog.hours, 9);
  assert.strictEqual(turn1.draftLog.overtimeHours, 2);
  assert.strictEqual(turn1.draftLog.advanceInr, 200);

  const turn2 = await processWorkerVoiceMessage({
    message: 'Daily wage is ₹700 and overtime is ₹150.',
    lang: 'en',
    strictLanguage: true,
    sessionContext: { stage: turn1.stage, draftLog: turn1.draftLog },
    registeredContractors: contractors,
  });
  assert.strictEqual(turn2.stage, 'AWAITING_CONFIRMATION');
  assert.strictEqual(turn2.cardData.dailyRateInr, 700);
  assert.strictEqual(turn2.cardData.overtimeInr, 150);
  assert.strictEqual(turn2.cardData.advanceInr, 200);
  assert.strictEqual(turn2.cardData.netDueInr, 650);

  const yesterdayEnt = extractWorkLogEntities('Yesterday 8 hours at Ramesh site 700 rate', {}, contractors);
  assert.ok(yesterdayEnt.entities.date < new Date().toISOString().split('T')[0], 'Yesterday keyword must resolve prior date');
  console.log('✓ PASS: Round 2 exact wage calculation (₹650) & date extraction verified');
}

await testAiDialogue();
testPdfGeneration();
testMultilingualI18n();
await testTeluguAndIndicFlows();
testAuthAndSpeech();
testBrandedPdf();
testFinancialReconciliation();
await testCodeMixNoiseAndGrok();
await testZeroFormattingAndStrictLang();
testVoiceSelectionAndChunking();
await testRound2WageFlow();

console.log('\n================================================');
console.log('ALL COMPREHENSIVE AUDIT TESTS PASSED SUCCESSFULLY');
console.log('================================================');
