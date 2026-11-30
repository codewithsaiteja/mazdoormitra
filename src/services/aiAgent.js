/**
 * MazdoorMitra Multilingual Conversational AI Agent
 *
 * - Auto-detects code-mixed blends (Hinglish, Telugu-English, Marathi-Hindi, Tamil-English, Bhojpuri, Hindi, Telugu, etc.)
 * - Integrates xAI Grok (`XAI_API_KEY` / `GROK_API_KEY`) -> Ollama -> deterministic multilingual NLU
 * - Enforces VAD/ASR confidence gating (< 80% never saves numbers silently)
 * - Strictly delegates all financial math & ledger balances to deterministic `wageCalculator.js`
 */

import {
  extractWorkLogEntities,
  cleanSpokenText,
  isConfirmationUtterance,
  detectSpokenLanguageBlend,
  normalizeSpokenNumber,
} from './entityExtractor.js';
import { calculateNetDue, formatINR } from './wageCalculator.js';
import { queryGrokStructured, isGrokConfigured } from './grokService.js';

export const INTENTS = {
  RECORD_WORKDAY: "RECORD_WORKDAY",
  PROVIDE_DETAILS: "PROVIDE_DETAILS",
  CONFIRM_AND_SUBMIT: "CONFIRM_AND_SUBMIT",
  CORRECT_RECORD: "CORRECT_RECORD",
  CHECK_BALANCE: "CHECK_BALANCE",
  GENERATE_BILL: "GENERATE_BILL",
  GET_HISTORY: "GET_HISTORY",
  DOWNLOAD_PDF: "DOWNLOAD_PDF",
  EXPLAIN_CALCULATION: "EXPLAIN_CALCULATION",
  UNKNOWN: "UNKNOWN",
};

const LANGUAGE_NAMES = {
  en: 'English', hi: 'Hindi', hinglish: 'Hinglish', bhojpuri: 'Bhojpuri',
  te: 'Telugu', 'telugu-english': 'Telugu-English',
  ta: 'Tamil', 'tamil-english': 'Tamil-English',
  mr: 'Marathi', 'marathi-hindi': 'Marathi-Hindi',
  bn: 'Bengali', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', pa: 'Punjabi',
  or: 'Odia', as: 'Assamese', ur: 'Urdu',
};

function shortContractorName(name) {
  if (!name) return 'Contractor';
  return String(name).split(' ')[0];
}

const AI_MESSAGES = {
  en: {
    askRate: ({ contractor, hours, advanceStr }) =>
      `Noted ${hours}h${advanceStr} at ${shortContractorName(contractor)}'s site. Today's daily wage?`,
    askDailyWageOnly: () => `Please say today's daily wage and overtime amount (e.g., 700, OT 150).`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} wage, ₹${ot} OT, ₹${adv} advance, today's balance ₹${net}. Correct? Say Yes.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `Updated: ₹${daily} wage, ₹${ot} OT, ₹${adv} advance. New balance ₹${net}. Correct? Say Yes.`,
    slipCreated: ({ slipId, contractor }) =>
      `Wage slip ${slipId} saved as Pending and sent to ${contractor} for 1-tap confirmation.`,
    balanceReply: ({ target, balance, slipCount, statusNote }) =>
      slipCount !== undefined && slipCount > 0
        ? `${target ? `${shortContractorName(target)} owes ` : 'Total pending '}₹${balance} across ${slipCount} day(s), ${statusNote}.`
        : `Your total outstanding balance${target ? ` with ${target}` : ''} is ₹${balance}.`,
    historyHeader: ({ count }) => `Found your last ${count} work record(s):`,
    historyEmpty: `No previous work records found yet.`,
    billReady: ({ contractor, balance, slipCount, statusNote }) =>
      slipCount > 0
        ? `${shortContractorName(contractor)} owes ₹${balance} for ${slipCount} day(s), ${statusNote}. UPI payment card ready.`
        : `Prepared itemized wage statement and ₹${balance} UPI payment link for ${contractor}.`,
    explainCalc: ({ daily, ot, adv, net }) =>
      `Calculation: Daily Wage ₹${daily} + Overtime ₹${ot} − Advance ₹${adv} = Net Payable ₹${net}.`,
    pdfReady: `Generating your downloadable dispute proof PDF.`,
    noiseAlert: () => `Too much background noise. Please repeat only the rupee amount clearly.`,
  },
  hinglish: {
    askRate: ({ contractor, hours, advanceInr }) => {
      const advPart = advanceInr ? ` aur ₹${advanceInr} advance` : '';
      return `${shortContractorName(contractor)} ji ke site par ${hours} ghante${advPart} note kiya. Aaj ki dihadi kitni thi?`;
    },
    askDailyWageOnly: () => `Aaj ki dihadi aur OT bataiye — jaise "saat sau, OT dedh sau".`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} dihadi, ₹${ot} OT, ₹${adv} advance, aaj ka baki ₹${net}. Sahi hai? Haan boliye.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `Update ho gaya: ₹${daily} dihadi, ₹${ot} OT, ₹${adv} advance, naya baki ₹${net}. Sahi hai? Haan boliye.`,
    slipCreated: ({ slipId, contractor }) =>
      `Slip ${slipId} Pending me save ho gayi aur ${contractor} ko WhatsApp/SMS slip bhej di gayi hai.`,
    balanceReply: ({ target, balance, slipCount, statusNote }) =>
      slipCount !== undefined && slipCount > 0
        ? `${target ? `${shortContractorName(target)} ji se ` : ''}${slipCount} din ka ₹${balance} baaki hai, ${statusNote}.`
        : `${target ? `${shortContractorName(target)} ji se ` : ''}aapka kul baaki ₹${balance} hai.`,
    historyHeader: ({ count }) => `Aapke pichhle ${count} kaam ke records:`,
    historyEmpty: `Abhi tak koi kaam record nahi mila hai.`,
    billReady: ({ contractor, balance, slipCount, statusNote }) =>
      slipCount > 0
        ? `${shortContractorName(contractor)} ji se ${slipCount} din ka ₹${balance} baaki hai, ${statusNote}. UPI payment card bhej diya.`
        : `${shortContractorName(contractor)} ji ka ₹${balance} UPI payment card taiyar hai.`,
    pdfReady: `Aapka Dispute Proof PDF download ho raha hai.`,
    noiseAlert: () => `Peeche shor zyada hai. Sirf rupay dobara bol dijiye.`,
  },
  bhojpuri: {
    askRate: ({ contractor, hours, advanceInr }) => {
      const advPart = advanceInr ? ` au ₹${advanceInr} kharcha` : '';
      return `${shortContractorName(contractor)} ji ke site par ${hours} ghanta${advPart} likh leli. Aaj ke dihadi ketna rahal?`;
    },
    askDailyWageOnly: () => `Aaj ke dihadi au OT batai — jaise "saat sau, OT dedh sau".`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} dihadi, ₹${ot} OT, ₹${adv} kharcha, aaj ke baki ₹${net}. Theek ba? Haan boli.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `Badal gail: ₹${daily} dihadi, ₹${ot} OT, ₹${adv} kharcha, naya baki ₹${net}. Theek ba?`,
    slipCreated: ({ slipId, contractor }) =>
      `Parchi ${slipId} save ho gail au ${contractor} ke bhej dihal gail.`,
    balanceReply: ({ target, balance, slipCount, statusNote }) =>
      slipCount !== undefined && slipCount > 0
        ? `${target ? `${shortContractorName(target)} ji se ` : ''}${slipCount} din ke ₹${balance} baaki ba, ${statusNote}.`
        : `${target ? `${shortContractorName(target)} ji se ` : ''}kul ₹${balance} baaki ba.`,
    historyHeader: ({ count }) => `Pichhla ${count} kaam ke hisaab:`,
    historyEmpty: `Abhi koi kaam record naikhe.`,
    billReady: ({ contractor, balance, slipCount, statusNote }) =>
      `${shortContractorName(contractor)} ji se ${slipCount || 1} din ke ₹${balance} baaki ba, ${statusNote || 'sab verified ba'}. UPI card taiyar ba.`,
    pdfReady: `Saboot PDF download ho rahal ba.`,
    noiseAlert: () => `Pichhe shor bahut ba. Khali rupaiya dobara bol di.`,
  },
  'telugu-english': {
    askRate: ({ contractor, hours, advanceInr }) => {
      const advPart = advanceInr ? ` and ₹${advanceInr} advance` : '';
      return `${shortContractorName(contractor)} site lo ${hours} hours${advPart} note chesanu. Ee roju kooli entha?`;
    },
    askDailyWageOnly: () => `Ee roju daily kooli and OT cheppandi (e.g., 700, OT 150).`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} kooli, ₹${ot} OT, ₹${adv} advance, ee roju balance ₹${net}. Sarena? Avunu cheppandi.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `Update ayyindi: ₹${daily} kooli, ₹${ot} OT, ₹${adv} advance, new balance ₹${net}. Sarena?`,
    slipCreated: ({ slipId, contractor }) =>
      `Slip ${slipId} Pending lo save ayyindi and ${contractor} ki WhatsApp slip pampamu.`,
    balanceReply: ({ target, balance, slipCount, statusNote }) =>
      slipCount !== undefined && slipCount > 0
        ? `${target ? `${shortContractorName(target)} daggara ` : ''}${slipCount} days ki ₹${balance} baaki undi, ${statusNote}.`
        : `${target ? `${shortContractorName(target)} daggara ` : ''}total balance ₹${balance}.`,
    historyHeader: ({ count }) => `Mee last ${count} work slips:`,
    historyEmpty: `Inka work records levu.`,
    billReady: ({ contractor, balance, slipCount, statusNote }) =>
      `${shortContractorName(contractor)} daggara ${slipCount || 1} days ki ₹${balance} baaki undi, ${statusNote || 'anni slips verified'}. UPI payment card ready.`,
    pdfReady: `Dispute Proof PDF download avutondi.`,
    noiseAlert: () => `Venaka noise ekkuva undi. Only rupees malli cheppandi.`,
  },
  'marathi-hindi': {
    askRate: ({ contractor, hours, advanceInr }) => {
      const advPart = advanceInr ? ` ani ₹${advanceInr} uchal` : '';
      return `${shortContractorName(contractor)} ji ke site var ${hours} taas${advPart} note kele. Aajchi rojandari kiti?`;
    },
    askDailyWageOnly: () => `Aajchi rojandari ani OT sanga (e.g., saat sau, OT dedh sau).`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} rojandari, ₹${ot} OT, ₹${adv} uchal, aajchi baaki ₹${net}. Barobar ahe? Hoy mhana.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `Update zale: ₹${daily} rojandari, ₹${ot} OT, ₹${adv} uchal, navi baaki ₹${net}. Barobar ahe?`,
    slipCreated: ({ slipId, contractor }) =>
      `Slip ${slipId} Pending madhe save zali ani ${contractor} na pathavli ahe.`,
    balanceReply: ({ target, balance, slipCount, statusNote }) =>
      slipCount !== undefined && slipCount > 0
        ? `${target ? `${shortContractorName(target)} kadun ` : ''}${slipCount} diwasache ₹${balance} baaki ahe, ${statusNote}.`
        : `${target ? `${shortContractorName(target)} kadun ` : ''}ekun ₹${balance} baaki ahe.`,
    historyHeader: ({ count }) => `Tumche magil ${count} kaamache records:`,
    historyEmpty: `Ajun konte hi record nahi.`,
    billReady: ({ contractor, balance, slipCount, statusNote }) =>
      `${shortContractorName(contractor)} kadun ${slipCount || 1} diwasache ₹${balance} baaki ahe, ${statusNote || 'sarva slips verified'}. UPI card taiyar ahe.`,
    pdfReady: `Dispute Proof PDF download hot ahe.`,
    noiseAlert: () => `Mage aawaj khup ahe. Fakta rupaye parat sanga.`,
  },
  'tamil-english': {
    askRate: ({ contractor, hours, advanceInr }) => {
      const advPart = advanceInr ? ` and ₹${advanceInr} advance` : '';
      return `${shortContractorName(contractor)} site la ${hours} hours${advPart} note panniyachu. Inniku kooli evvalavu?`;
    },
    askDailyWageOnly: () => `Inniku kooli and OT amount sollunga (e.g., 700, OT 150).`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} kooli, ₹${ot} OT, ₹${adv} advance, inniku baaki ₹${net}. Sariya? Aam sollunga.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `Update aayiduchu: ₹${daily} kooli, ₹${ot} OT, ₹${adv} advance, new baaki ₹${net}. Sariya?`,
    slipCreated: ({ slipId, contractor }) =>
      `Slip ${slipId} Pending la save aayiduchu and ${contractor} ku anupiyachu.`,
    balanceReply: ({ target, balance, slipCount, statusNote }) =>
      slipCount !== undefined && slipCount > 0
        ? `${target ? `${shortContractorName(target)} kitta ` : ''}${slipCount} days ku ₹${balance} baaki irukku, ${statusNote}.`
        : `${target ? `${shortContractorName(target)} kitta ` : ''}total balance ₹${balance}.`,
    historyHeader: ({ count }) => `Ungal last ${count} work records:`,
    historyEmpty: `Munbu work records illai.`,
    billReady: ({ contractor, balance, slipCount, statusNote }) =>
      `${shortContractorName(contractor)} kitta ${slipCount || 1} days ku ₹${balance} baaki irukku, ${statusNote || 'ellam verified'}. UPI card ready.`,
    pdfReady: `Dispute Proof PDF download aagudhu.`,
    noiseAlert: () => `Pinnadi satham athigam. Rupees mattum marupadi sollunga.`,
  },
  hi: {
    askRate: ({ contractor, hours, advanceStr }) =>
      `${contractor} के साइट पर ${hours} घंटे${advanceStr} नोट किया गया। आज की दिहाड़ी कितनी थी?`,
    askDailyWageOnly: () => `कृपया आज की दिहाड़ी बताएं — जैसे "सात सौ, और OT का डेढ़ सौ"।`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} दिहाड़ी, ₹${ot} ओवरटाइम, ₹${adv} खर्ची। आज का कुल बकाया ₹${net} है। सही है? "हाँ, भेज दो" बोलें।`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `अपडेट हो गया: ₹${daily} दिहाड़ी, ₹${ot} OT, ₹${adv} खर्ची। नया बकाया ₹${net} है। सही है? "हाँ" बोलें।`,
    slipCreated: ({ slipId, contractor }) =>
      `वेतन पर्ची (${slipId}) बन गई है और ${contractor} के इनबॉक्स में सत्यापन (PENDING) के लिए भेज दी गई है।`,
    balanceReply: ({ target, balance, slipCount, statusNote }) =>
      slipCount !== undefined && slipCount > 0
        ? `${target ? `${target} से ` : ''}${slipCount} दिन का ₹${balance} बकाया है, ${statusNote}।`
        : `${target ? `${target} से ` : ''}आपका कुल बकाया ₹${balance} है।`,
    historyHeader: ({ count }) => `आपके पिछले ${count} काम के रिकॉर्ड:`,
    historyEmpty: `अभी तक कोई पिछला काम रिकॉर्ड नहीं मिला है।`,
    billReady: ({ contractor, balance, slipCount, statusNote }) =>
      slipCount > 0
        ? `${contractor} से ${slipCount} दिन का ₹${balance} बाकी है, ${statusNote}। UPI भुगतान कार्ड तैयार है।`
        : `${contractor} का बिल और ₹${balance} का UPI भुगतान लिंक तैयार कर दिया गया है।`,
    explainCalc: ({ daily, ot, adv, net }) =>
      `गणना: दिहाड़ी ₹${daily} + ओवरटाइम ₹${ot} − खर्ची/एडवांस ₹${adv} = कुल बकाया ₹${net}।`,
    pdfReady: `आपका मजदूरी प्रमाण पत्र PDF डाउनलोड के लिए तैयार हो रहा है।`,
    noiseAlert: () => `पीछे शोर ज़्यादा है। कृपया सिर्फ़ रुपये दोबारा बोल दीजिए।`,
  },
  te: {
    askRate: ({ contractor, hours, advanceStr }) =>
      `${contractor} సైట్‌లో ${hours} గంటల పని${advanceStr} నమోదు చేశాము. ఈరోజు కూలీ ఎంత?`,
    askDailyWageOnly: () => `దయచేసి ఈరోజు కూలీ మరియు ఓవర్ టైం మొత్తం చెప్పండి (ఉదా: 700 కూలీ, 150 ఓవర్ టైం).`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} కూలీ, ₹${ot} ఓవర్ టైం, ₹${adv} అడ్వాన్స్. ఈరోజు రావలసిన నికర మొత్తం ₹${net}. సరైనదేనా? "అవును, పంపండి" చెప్పండి.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `మార్చబడింది: ₹${daily} కూలీ, ₹${ot} OT, ₹${adv} అడ్వాన్స్. కొత్త బకాయి ₹${net}. సరైనదేనా?`,
    slipCreated: ({ slipId, contractor }) =>
      `వేతన స్లిప్ (${slipId}) తయారైంది మరియు ${contractor} ఇన్‌బాక్స్‌కు ధృవీకరణ (PENDING) కోసం పంపబడింది.`,
    balanceReply: ({ target, balance, slipCount, statusNote }) =>
      slipCount !== undefined && slipCount > 0
        ? `${target ? `${target} వద్ద ` : ''}${slipCount} రోజులకు ₹${balance} బకాయి ఉంది, ${statusNote}.`
        : `${target ? `${target} వద్ద ` : ''}మీకు రావలసిన మొత్తం బకాయి ₹${balance}.`,
    historyHeader: ({ count }) => `మీ ఇటీవలి ${count} పని రికార్డులు:`,
    historyEmpty: `ఇంకా పాత పని రికార్డులు ఏవీ లేవు.`,
    billReady: ({ contractor, balance, slipCount, statusNote }) =>
      slipCount > 0
        ? `${contractor} వద్ద ${slipCount} రోజులకు ₹${balance} బకాయి ఉంది (${statusNote}). UPI చెల్లింపు కార్డు సిద్ధంగా ఉంది.`
        : `${contractor} కోసం ₹${balance} బిల్లు మరియు UPI చెల్లింపు లింక్ సిద్ధంగా ఉంది.`,
    explainCalc: ({ daily, ot, adv, net }) =>
      `లెక్క వివరాలు: రోజు కూలీ ₹${daily} + ఓవర్ టైం ₹${ot} − అడ్వాన్స్ ₹${adv} = నికర బకాయి ₹${net}.`,
    pdfReady: `మీ వేతన పత్రం PDF డౌన్‌లోడ్ అవుతోంది.`,
    noiseAlert: () => `వెనుక శబ్దం ఎక్కువగా ఉంది. దయచేసి రూపాయలు మాత్రమే మళ్ళీ చెప్పండి.`,
  },
  ta: {
    askRate: ({ contractor, hours, advanceStr }) =>
      `${contractor} தளத்தில் ${hours} மணி நேரம்${advanceStr} பதிவு செய்யப்பட்டது. இன்றைய தினக்கூலி என்ன?`,
    askDailyWageOnly: () => `இன்றைய தினக்கூலி மற்றும் ஓவர்டைம் தொகையைக் கூறவும்.`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `தினக்கூலி ₹${daily}, ஓவர்டைம் ₹${ot}, முன்பணம் ₹${adv}. இன்றைய நிலுவை ₹${net}. சரியா? "ஆம், அனுப்பு" கூறவும்.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `தினக்கூலி ₹${daily} ஆக மாற்றப்பட்டது. புதிய நிலுவை ₹${net}. சரியா?`,
    slipCreated: ({ slipId, contractor }) =>
      `ஊதியச் சீட்டு (${slipId}) உருவாக்கப்பட்டு ${contractor} இன்பாக்ஸுக்கு அனுப்பப்பட்டது.`,
    balanceReply: ({ target, balance }) =>
      `${target ? `${target} இடமிருந்து ` : ''}உங்கள் மொத்த நிலுவைத் தொகை ₹${balance}.`,
    historyHeader: ({ count }) => `உங்கள் சமீபத்திய ${count} வேலை பதிவுகள்:`,
    historyEmpty: `முந்தைய வேலை பதிவுகள் எதுவும் இல்லை.`,
    billReady: ({ contractor, balance }) =>
      `${contractor} க்கான ₹${balance} UPI கட்டண இணைப்பு தயார்.`,
    pdfReady: `உங்கள் ஊதிய அறிக்கை PDF உருவாக்கப்படுகிறது.`,
    noiseAlert: () => `பின்னணி சத்தம் அதிகமாக உள்ளது. ரூபாய் தொகையை மட்டும் மீண்டும் சொல்லுங்கள்.`,
  },
  bn: {
    askRate: ({ contractor, hours, advanceStr }) =>
      `${contractor}-এর সাইটে ${hours} ঘণ্টা কাজ${advanceStr} নোট করা হয়েছে। আজকের দৈনিক মজুরি কত ছিল?`,
    askDailyWageOnly: () => `অনুগ্রহ করে আজকের দৈনিক মজুরি এবং ওভারটাইমের পরিমাণ জানান।`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} মজুরি, ₹${ot} ওভারটাইম, ₹${adv} অগ্রিম। আজকের মোট পাওনা ₹${net}। ঠিক আছে? "হ্যাঁ, পাঠান" বলুন।`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `দৈনিক মজুরি ₹${daily} করা হয়েছে। নতুন বকেয়া ₹${net}। ঠিক আছে?`,
    slipCreated: ({ slipId, contractor }) =>
      `মজুরি স্লিপ (${slipId}) তৈরি হয়ে ${contractor}-এর ইনবক্সে পাঠানো হয়েছে।`,
    balanceReply: ({ target, balance }) =>
      `${target ? `${target}-এর কাছে ` : ''}আপনার মোট বকেয়া ₹${balance}।`,
    historyHeader: ({ count }) => `আপনার সাম্প্রতিক ${count}টি কাজের রেকর্ড:`,
    historyEmpty: `এখনো কোনো কাজের রেকর্ড নেই।`,
    billReady: ({ contractor, balance }) =>
      `${contractor}-এর জন্য ₹${balance}-এর UPI পেমেন্ট লিংক তৈরি হয়েছে।`,
    pdfReady: `আপনার মজুরি স্টেটমেন্ট PDF ডাউনলোড হচ্ছে।`,
    noiseAlert: () => `পিছনে অনেক শব্দ হচ্ছে। অনুগ্রহ করে শুধু টাকার পরিমাণ আবার বলুন।`,
  },
  mr: {
    askRate: ({ contractor, hours, advanceStr }) =>
      `${contractor} यांच्या साइटवर ${hours} तास काम${advanceStr} नोंदवले. आजची रोजंदारी किती होती?`,
    askDailyWageOnly: () => `कृपया आजची रोजंदारी आणि ओव्हरटाइम रक्कम सांगा.`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} रोजंदारी, ₹${ot} ओव्हरटाइम, ₹${adv} उचल. आजची निव्वळ बाकी ₹${net}. बरोबर आहे का? "हो, पाठवा" म्हणा.`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `रोजंदारी ₹${daily} केली आहे. नवीन बाकी ₹${net}. बरोबर आहे का?`,
    slipCreated: ({ slipId, contractor }) =>
      `वेतन स्लिप (${slipId}) तयार झाली असून ${contractor} यांच्या इनबॉक्समध्ये पाठवली आहे.`,
    balanceReply: ({ target, balance }) =>
      `${target ? `${target} कडून ` : ''}तुमची एकूण बाकी रक्कम ₹${balance} आहे.`,
    historyHeader: ({ count }) => `तुमचे अलीकडील ${count} कामाचे रेकॉर्ड:`,
    historyEmpty: `अजून कोणताही कामाचा रेकॉर्ड नाही.`,
    billReady: ({ contractor, balance }) =>
      `${contractor} साठी ₹${balance} चे UPI पेमेंट बिल तयार आहे.`,
    pdfReady: `तुमचे वेतन प्रमाणपत्र PDF डाउनलोड होत आहे.`,
    noiseAlert: () => `मागे आवाज खूप आहे. कृपया फक्त रुपये पुन्हा सांगा.`,
  },
  ur: {
    askRate: ({ contractor, hours, advanceStr }) =>
      `${contractor} کی سائٹ پر ${hours} گھنٹے کام${advanceStr} نوٹ کیا گیا۔ آج کی یومیہ اجرت کیا تھی؟`,
    askDailyWageOnly: () => `براہ کرم آج کی یومیہ اجرت اور اوور ٹائم بتائیں۔`,
    confirmPrompt: ({ daily, ot, adv, net }) =>
      `₹${daily} اجرت، ₹${ot} اوور ٹائم، ₹${adv} پیشگی۔ آج کا کل بقایا ₹${net} ہے۔ کیا یہ درست ہے؟ "جی ہاں، بھیج دیں" کہیں۔`,
    correctedPrompt: ({ daily, ot, adv, net }) =>
      `اجرت تبدیل کر کے ₹${daily} کر دی گئی ہے۔ نیا بقایا ₹${net} ہے۔`,
    slipCreated: ({ slipId, contractor }) =>
      `اجرت کی پرچی (${slipId}) بن گئی ہے اور ${contractor} کو تصدیق کے لیے بھیج دی گئی ہے۔`,
    balanceReply: ({ target, balance }) =>
      `${target ? `${target} سے ` : ''}آپ کا کل بقایا ₹${balance} ہے۔`,
    historyHeader: ({ count }) => `آپ کے حالیہ ${count} کام کے ریکارڈز:`,
    historyEmpty: `ابھی تک کوئی پرانا ریکارڈ موجود نہیں ہے۔`,
    billReady: ({ contractor, balance }) =>
      `${contractor} کے لیے ₹${balance} کا UPI ادائیگی لنک تیار ہے۔`,
    pdfReady: `آپ کا اجرت بیان PDF ڈاؤن لوڈ ہو رہا ہے۔`,
    noiseAlert: () => `پیچھے شور زیادہ ہے۔ براہ کرم صرف رقم دوبارہ بولیں۔`,
  },
};

function getAiStrings(lang = 'en') {
  if (AI_MESSAGES[lang]) return AI_MESSAGES[lang];
  const base = String(lang || 'en').split('-')[0].toLowerCase();
  return AI_MESSAGES[base] || AI_MESSAGES.en;
}

function getVerificationStatusPhrase(blend, allVerified, pendingCount, disputedCount) {
  if (blend === 'te') {
    if (allVerified) return 'అన్ని స్లిప్పులు ధృవీకరించబడ్డాయి';
    const parts = [];
    if (pendingCount > 0) parts.push(`${pendingCount} పెండింగ్`);
    if (disputedCount > 0) parts.push(`${disputedCount} వివాదాస్పదం`);
    return parts.join(', ');
  }
  if (blend === 'hi') {
    if (allVerified) return 'सभी पर्चियां सत्यापित हैं';
    const parts = [];
    if (pendingCount > 0) parts.push(`${pendingCount} लंबित`);
    if (disputedCount > 0) parts.push(`${disputedCount} विवादित`);
    return parts.join(', ');
  }
  if (blend === 'ta') {
    if (allVerified) return 'அனைத்து சீட்டுகளும் சரிபார்க்கப்பட்டன';
    const parts = [];
    if (pendingCount > 0) parts.push(`${pendingCount} நிலுவை`);
    if (disputedCount > 0) parts.push(`${disputedCount} மறுப்பு`);
    return parts.join(', ');
  }
  if (blend === 'ur') {
    if (allVerified) return 'تمام پرچیاں تصدیق شدہ ہیں';
    const parts = [];
    if (pendingCount > 0) parts.push(`${pendingCount} زیر التواء`);
    if (disputedCount > 0) parts.push(`${disputedCount} متنازعہ`);
    return parts.join('، ');
  }

  const isHindiLike = ['hinglish', 'bhojpuri', 'marathi-hindi'].includes(blend);
  if (allVerified) {
    if (blend === 'telugu-english') return 'anni slips verified unnay';
    if (blend === 'tamil-english') return 'ellam slips verified aayiduchu';
    if (blend === 'bhojpuri') return 'sab parchi verified ba';
    if (isHindiLike) return 'sab slips verified hain';
    return 'all slips are verified';
  }
  const parts = [];
  if (pendingCount > 0) parts.push(`${pendingCount} pending`);
  if (disputedCount > 0) parts.push(`${disputedCount} disputed`);
  if (isHindiLike) return `${parts.join(', ')} hain`;
  return parts.join(', ');
}

export async function queryOllamaStructured({ message, sessionContext = {}, lang = 'en', timeoutMs = 3500 }) {
  const baseUrl = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
  const model = process.env.OLLAMA_MODEL || 'llama3.2';
  const baseLang = String(lang || 'en').split('-')[0].toLowerCase();
  const langName = LANGUAGE_NAMES[baseLang] || 'English';

  const systemPrompt = `You are MazdoorMitra AI, an assistant for Indian daily-wage workers.
Active language: ${langName} (${baseLang}).
Extract intent and numeric work entities from the worker's utterance as strict JSON ONLY.
Valid intents: RECORD_WORKDAY, PROVIDE_DETAILS, CONFIRM_AND_SUBMIT, CORRECT_RECORD, CHECK_BALANCE, GENERATE_BILL, GET_HISTORY, DOWNLOAD_PDF.
Current stage: ${sessionContext.stage || 'IDLE'}. Existing draft: ${JSON.stringify(sessionContext.draftLog || {})}.
Return JSON with keys: { "intent": string, "contractorName": string|null, "site": string|null, "hours": number|null, "overtimeHours": number|null, "dailyRateInr": number|null, "overtimeInr": number|null, "advanceInr": number|null }.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message },
        ],
      }),
    });

    if (!response.ok) throw new Error(`Ollama HTTP ${response.status}`);
    const data = await response.json();
    const rawContent = data?.message?.content;
    if (!rawContent) return null;

    return { ok: true, model, parsed: JSON.parse(rawContent) };
  } catch (err) {
    return {
      ok: false,
      error: err.name === 'AbortError' ? `Ollama timeout after ${timeoutMs}ms` : err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function detectIntent(text, sessionContext = {}) {
  const clean = cleanSpokenText(text);

  if (
    clean.includes("explain") || clean.includes("how calculated") || clean.includes("kaise nikala") ||
    clean.includes("kaise joda") || clean.includes("breakdown") || clean.includes("ఎలా లెక్కించారు") ||
    clean.includes("कैसे जुड़ा")
  ) {
    return INTENTS.EXPLAIN_CALCULATION;
  }

  if (
    clean.includes("history") || clean.includes("purana") || clean.includes("pichhla") ||
    clean.includes("pichla") || clean.includes("records") || clean.includes("पाछला") ||
    clean.includes("చరిత్ర") || clean.includes("పాత పని")
  ) {
    return INTENTS.GET_HISTORY;
  }

  if (clean.includes("bill") || clean.includes("statement") || clean.includes("upi") || clean.includes("బిల్లు")) {
    return INTENTS.GENERATE_BILL;
  }

  if (
    clean.includes("balance") || clean.includes("baaki") || clean.includes("bakaya") ||
    clean.includes("hisab") || clean.includes("hisaab") || clean.includes("बकाया") ||
    clean.includes("బకాయి") || clean.includes("ఎంత రావాలి") || clean.includes("நிலுவை") ||
    clean.includes("evvalavu") || clean.includes("kiti")
  ) {
    return INTENTS.CHECK_BALANCE;
  }

  if (clean.includes("pdf") || clean.includes("saboot") || clean.includes("proof") || clean.includes("download")) {
    return INTENTS.DOWNLOAD_PDF;
  }

  if (
    (clean.includes("nahi") && (clean.includes("sau") || clean.includes("ghante") || clean.includes("rate") || /\d+/.test(clean))) ||
    clean.includes("galat") || clean.includes("badlo") || clean.includes("not ") || clean.includes("change rate") ||
    clean.includes("కాదు") || clean.includes("illai")
  ) {
    return INTENTS.CORRECT_RECORD;
  }

  if (sessionContext.stage === "AWAITING_CONFIRMATION") {
    if (isConfirmationUtterance(text)) {
      return INTENTS.CONFIRM_AND_SUBMIT;
    }
    const maybeNum = normalizeSpokenNumber(clean);
    if (maybeNum !== null && (clean.split(' ').length <= 5 || clean.includes('ot') || clean.includes('kharchi') || clean.includes('advance') || clean.includes('rate') || clean.includes('dihadi'))) {
      return INTENTS.CORRECT_RECORD;
    }
  }

  if (sessionContext.stage === "AWAITING_DETAILS") {
    return INTENTS.PROVIDE_DETAILS;
  }

  return INTENTS.RECORD_WORKDAY;
}

/**
 * Main Multilingual AI Agent Processor
 */
export async function processWorkerVoiceMessage({
  message,
  lang = 'en',
  strictLanguage = false,
  conversationHistory = [],
  sessionContext = {},
  ledgerData = {},
  registeredContractors = [],
  selectedContractor = null,
  asrConfidence = null,
  noiseMetrics = null,
  simulateNoise = false,
}) {
  const baseLang = String(lang || 'en').split('-')[0].toLowerCase();
  const configuredProvider = (process.env.AI_PROVIDER || 'local').toLowerCase();

  let providerUsed = 'local-deterministic';
  let ollamaInfo = { configured: configuredProvider, attempted: false, reachable: false };
  let grokInfo = { configured: isGrokConfigured(), attempted: false, reachable: false };
  let llmSuggested = null;

  // 1. Try xAI Grok / Groq first when API key is configured
  if ((configuredProvider === 'grok' || configuredProvider === 'auto') && isGrokConfigured()) {
    grokInfo.attempted = true;
    const grokRes = await queryGrokStructured({
      message,
      sessionContext,
      conversationHistory,
      lang: baseLang,
      strictLanguage,
      registeredContractors,
      ledgerData,
    });
    if (grokRes?.ok && grokRes.parsed) {
      providerUsed = `grok:${grokRes.model}`;
      grokInfo.reachable = true;
      grokInfo.model = grokRes.model;
      llmSuggested = grokRes.parsed;
    } else {
      grokInfo.reachable = false;
      grokInfo.fallbackReason = grokRes?.error || 'Grok unavailable';
    }
  }

  // 2. Otherwise try local Ollama if configured
  if (!llmSuggested && (configuredProvider === 'ollama' || configuredProvider === 'auto')) {
    ollamaInfo.attempted = true;
    const ollamaRes = await queryOllamaStructured({ message, sessionContext, lang: baseLang });
    if (ollamaRes?.ok && ollamaRes.parsed) {
      providerUsed = `ollama:${ollamaRes.model}`;
      ollamaInfo.reachable = true;
      ollamaInfo.model = ollamaRes.model;
      llmSuggested = ollamaRes.parsed;
    } else {
      ollamaInfo.reachable = false;
      ollamaInfo.fallbackReason = ollamaRes?.error || 'Ollama unavailable';
    }
  }

  const strictBlendKey = AI_MESSAGES[baseLang] ? baseLang : 'en';
  const scriptDetected = detectSpokenLanguageBlend(message, baseLang);
  const hasPureIndicScript =
    ['te', 'hi', 'ta', 'mr', 'bn', 'ur', 'bhojpuri'].includes(scriptDetected) &&
    !/[a-zA-Z]{3,}/.test(message);

  // When strictLanguage is true (UI / API selected language as single source of truth),
  // NEVER let Hinglish/English auto-detection override the user's chosen language.
  const detectedBlend = strictLanguage
    ? strictBlendKey
    : hasPureIndicScript
      ? scriptDetected
      : llmSuggested?.detectedLanguageBlend && AI_MESSAGES[llmSuggested.detectedLanguageBlend]
        ? llmSuggested.detectedLanguageBlend
        : scriptDetected;
  const msg = getAiStrings(detectedBlend);
  const detectedBlendLabel = LANGUAGE_NAMES[detectedBlend] || LANGUAGE_NAMES[baseLang] || 'English';

  // 3. Voice-Activity & Confidence Gate (< 80% never saves rupee figures silently)
  const effectiveConfidence =
    simulateNoise
      ? 0.61
      : typeof asrConfidence === 'number'
        ? asrConfidence
        : typeof llmSuggested?.confidence === 'number'
          ? llmSuggested.confidence
          : 0.94;

  const hasLowAsrConfidence =
    simulateNoise || (typeof asrConfidence === 'number' && asrConfidence < 0.80);
  const hasHighSiteNoiseDigits = Boolean(noiseMetrics?.highNoiseDetected && /\d/.test(message));
  const hasAmbiguousSpokenDigits =
    typeof asrConfidence === 'number' &&
    asrConfidence < 0.85 &&
    Array.isArray(llmSuggested?.lowConfidenceFields) &&
    llmSuggested.lowConfidenceFields.length > 0;
  const hasLowConfidence =
    hasLowAsrConfidence || hasHighSiteNoiseDigits || hasAmbiguousSpokenDigits;

  if (hasLowConfidence && !isConfirmationUtterance(message)) {
    const noiseText = msg.noiseAlert();
    return {
      intent: 'NOISE_CLARIFY',
      confidence: Number(effectiveConfidence.toFixed(2)),
      noiseAlert: true,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: noiseText,
      displayText: noiseText,
      cardData: sessionContext.draftLog ? { ...sessionContext.draftLog, noiseAlert: true } : null,
      stage: sessionContext.stage || 'IDLE',
      draftLog: sessionContext.draftLog || null,
      action: 'NOISE_RETRY',
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  let intent = detectIntent(message, sessionContext);
  if (llmSuggested?.intent && INTENTS[llmSuggested.intent] && intent === INTENTS.RECORD_WORKDAY) {
    intent = llmSuggested.intent;
  }

  // Build default context with selected contractor if explicitly chosen in UI
  const baseContext = { ...(sessionContext.draftLog || {}) };
  if (selectedContractor && !baseContext.contractorId) {
    baseContext.contractorId = selectedContractor.id;
    baseContext.contractorName = selectedContractor.name;
  }

  // 4. Misheard / Edit Correction
  if (intent === INTENTS.CORRECT_RECORD && (sessionContext.draftLog || Object.keys(baseContext).length > 0)) {
    const extraction = extractWorkLogEntities(message, baseContext, registeredContractors);
    const updatedDraft = extraction.entities;
    if (llmSuggested) {
      if (llmSuggested.correctionField === 'dailyRateInr' && typeof llmSuggested.dailyRateInr === 'number') {
        updatedDraft.dailyRateInr = llmSuggested.dailyRateInr;
      } else if (llmSuggested.correctionField === 'overtimeInr' && typeof llmSuggested.overtimeInr === 'number') {
        updatedDraft.overtimeInr = llmSuggested.overtimeInr;
      } else if (llmSuggested.correctionField === 'advanceInr' && typeof llmSuggested.advanceInr === 'number') {
        updatedDraft.advanceInr = llmSuggested.advanceInr;
      }
    }

    const netDue = calculateNetDue({
      dailyRateInr: updatedDraft.dailyRateInr,
      overtimeInr: updatedDraft.overtimeInr,
      advanceInr: updatedDraft.advanceInr,
    });
    updatedDraft.netDueInr = netDue;

    const textOut = msg.correctedPrompt({
      daily: updatedDraft.dailyRateInr ?? 0,
      ot: updatedDraft.overtimeInr ?? 0,
      adv: updatedDraft.advanceInr ?? 0,
      net: netDue,
    });
    return {
      intent: INTENTS.CORRECT_RECORD,
      confidence: effectiveConfidence,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: textOut,
      displayText: textOut,
      cardData: { ...updatedDraft, netDueInr: netDue },
      stage: "AWAITING_CONFIRMATION",
      draftLog: updatedDraft,
      action: "CONFIRM_PROMPT",
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  // 5. Final Confirmation & Submission
  if (intent === INTENTS.CONFIRM_AND_SUBMIT && sessionContext.draftLog) {
    const draft = { ...sessionContext.draftLog };
    const netDue = calculateNetDue({
      dailyRateInr: draft.dailyRateInr,
      overtimeInr: draft.overtimeInr,
      advanceInr: draft.advanceInr,
    });
    draft.netDueInr = netDue;

    const slipId = `SLIP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const contractorName = draft.contractorName || selectedContractor?.name || 'Contractor';
    const textOut = msg.slipCreated({ slipId, contractor: contractorName });

    return {
      intent: INTENTS.CONFIRM_AND_SUBMIT,
      confidence: 0.99,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: textOut,
      displayText: textOut,
      cardData: { ...draft, slipId, status: "PENDING", netDueInr: netDue },
      stage: "COMPLETED",
      draftLog: null,
      action: "CREATE_WORK_LOG",
      payload: {
        slipId,
        ...draft,
        contractorName,
        netDueInr: netDue,
        status: "PENDING",
        language: baseLang,
      },
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  // 6. Follow-up Details Answer
  if (intent === INTENTS.PROVIDE_DETAILS || sessionContext.stage === "AWAITING_DETAILS") {
    const extraction = extractWorkLogEntities(message, baseContext, registeredContractors);
    const draft = extraction.entities;

    if (llmSuggested) {
      if ((draft.dailyRateInr === undefined || draft.dailyRateInr === null) && typeof llmSuggested.dailyRateInr === 'number') {
        draft.dailyRateInr = llmSuggested.dailyRateInr;
      }
      if ((draft.overtimeInr === undefined || draft.overtimeInr === null) && typeof llmSuggested.overtimeInr === 'number') {
        draft.overtimeInr = llmSuggested.overtimeInr;
      }
    }

    if (draft.dailyRateInr !== undefined && draft.dailyRateInr !== null) {
      const netDue = calculateNetDue({
        dailyRateInr: draft.dailyRateInr,
        overtimeInr: draft.overtimeInr || 0,
        advanceInr: draft.advanceInr || 0,
      });
      draft.netDueInr = netDue;

      const textOut = msg.confirmPrompt({
        daily: draft.dailyRateInr,
        ot: draft.overtimeInr || 0,
        adv: draft.advanceInr || 0,
        net: netDue,
      });

      return {
        intent: INTENTS.PROVIDE_DETAILS,
        confidence: effectiveConfidence,
        detectedLanguageBlend: detectedBlend,
        detectedBlendLabel,
        speakText: textOut,
        displayText: textOut,
        cardData: { ...draft, netDueInr: netDue },
        stage: "AWAITING_CONFIRMATION",
        draftLog: draft,
        action: "CONFIRM_PROMPT",
        providerUsed,
        grokInfo,
        ollamaInfo,
      };
    }

    const askAgain = msg.askDailyWageOnly();
    return {
      intent: INTENTS.PROVIDE_DETAILS,
      confidence: 0.85,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: askAgain,
      displayText: askAgain,
      cardData: { ...draft, status: "DRAFT" },
      stage: "AWAITING_DETAILS",
      draftLog: draft,
      action: "ASK_FOLLOW_UP",
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  // Helper to resolve contractor balance details for Step 5
  const resolveContractorBalance = () => {
    let matchedGroup = null;
    if (ledgerData.contractorBalances?.length) {
      const lowerMsg = cleanSpokenText(message);
      for (const cb of ledgerData.contractorBalances) {
        const firstWord = (cb.contractorName || '').toLowerCase().split(' ')[0];
        if (firstWord && lowerMsg.includes(firstWord)) {
          matchedGroup = cb;
          break;
        }
      }
    }
    if (!matchedGroup && selectedContractor && ledgerData.contractorBalances?.length) {
      matchedGroup = ledgerData.contractorBalances.find((cb) => cb.contractorId === selectedContractor.id) || null;
    }
    return matchedGroup;
  };

  // 7. Check Balance
  if (intent === INTENTS.CHECK_BALANCE) {
    const matchedGroup = resolveContractorBalance();
    const targetName = matchedGroup?.contractorName || null;
    const balance = matchedGroup ? matchedGroup.outstandingBalance : (ledgerData.totalBalance ?? 0);
    const logs = matchedGroup?.logs || [];
    const slipCount = logs.length;
    const pendingCount = matchedGroup?.summary?.counts?.pending ?? 0;
    const disputedCount = matchedGroup?.summary?.counts?.disputed ?? 0;
    const allVerified = slipCount > 0 && pendingCount === 0 && disputedCount === 0;
    const statusNote = slipCount > 0 ? getVerificationStatusPhrase(detectedBlend, allVerified, pendingCount, disputedCount) : '';

    const textOut = msg.balanceReply({ target: targetName, balance, slipCount, statusNote });
    return {
      intent: INTENTS.CHECK_BALANCE,
      confidence: 0.95,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: textOut,
      displayText: textOut,
      cardData: matchedGroup
        ? {
            type: 'WEEKLY_BILL',
            contractorId: matchedGroup.contractorId,
            contractorName: matchedGroup.contractorName,
            amount: balance,
            slipCount,
            allVerified,
            logs: logs.slice(0, 7),
          }
        : null,
      stage: "IDLE",
      draftLog: null,
      action: "SHOW_BALANCE",
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  // 8. History Query
  if (intent === INTENTS.GET_HISTORY) {
    const logs = ledgerData.recentLogs || [];
    if (logs.length === 0) {
      const emptyTxt = msg.historyEmpty;
      return {
        intent: INTENTS.GET_HISTORY,
        confidence: 0.95,
        detectedLanguageBlend: detectedBlend,
        detectedBlendLabel,
        speakText: emptyTxt,
        displayText: emptyTxt,
        cardData: null,
        stage: "IDLE",
        draftLog: null,
        action: "SHOW_HISTORY",
        providerUsed,
        grokInfo,
        ollamaInfo,
      };
    }
    const header = msg.historyHeader({ count: logs.length });
    const lines = logs.slice(0, 4).map(
      (l) => `• ${l.date}: ${l.contractorName} — ${formatINR(l.netDueInr)} [${l.status}] (${l.slipId})`
    );
    return {
      intent: INTENTS.GET_HISTORY,
      confidence: 0.95,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: `${header} ${msg.balanceReply({ target: null, balance: ledgerData.totalBalance ?? 0 })}`,
      displayText: `${header}\n${lines.join('\n')}`,
      cardData: null,
      stage: "IDLE",
      draftLog: null,
      action: "SHOW_HISTORY",
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  // 9. Generate Bill / UPI Link (Step 5 itemized weekly wage card)
  if (intent === INTENTS.GENERATE_BILL) {
    const matchedGroup = resolveContractorBalance() || selectedContractor || ledgerData.contractorBalances?.[0] || {
      contractorId: null,
      contractorName: 'Contractor',
      outstandingBalance: ledgerData.totalBalance ?? 0,
      logs: [],
    };

    const balance = matchedGroup.outstandingBalance ?? ledgerData.totalBalance ?? 0;
    const logs = matchedGroup.logs || ledgerData.recentLogs || [];
    const slipCount = logs.length;
    const pendingCount = matchedGroup.summary?.counts?.pending ?? logs.filter((l) => l.status === 'PENDING').length;
    const disputedCount = matchedGroup.summary?.counts?.disputed ?? logs.filter((l) => l.status === 'DISPUTED').length;
    const allVerified = slipCount > 0 && pendingCount === 0 && disputedCount === 0;
    const statusNote = slipCount > 0 ? getVerificationStatusPhrase(detectedBlend, allVerified, pendingCount, disputedCount) : '';

    const textOut = msg.billReady({
      contractor: matchedGroup.contractorName || 'Contractor',
      balance,
      slipCount,
      statusNote,
    });

    return {
      intent: INTENTS.GENERATE_BILL,
      confidence: 0.96,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: textOut,
      displayText: textOut,
      cardData: {
        type: 'WEEKLY_BILL',
        contractorId: matchedGroup.contractorId,
        contractorName: matchedGroup.contractorName || 'Contractor',
        amount: balance,
        slipCount,
        allVerified,
        logs: logs.slice(0, 7),
      },
      stage: "IDLE",
      draftLog: null,
      action: "OPEN_UPI_BILL",
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  // 10. Download PDF
  if (intent === INTENTS.DOWNLOAD_PDF) {
    return {
      intent: INTENTS.DOWNLOAD_PDF,
      confidence: 0.98,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: msg.pdfReady,
      displayText: msg.pdfReady,
      cardData: null,
      stage: "IDLE",
      draftLog: null,
      action: "DOWNLOAD_PDF",
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  // 10b. Explain Wage Calculation (Deterministic Breakdown)
  if (intent === INTENTS.EXPLAIN_CALCULATION) {
    const refLog = sessionContext.draftLog || ledgerData.recentLogs?.[0] || {};
    const daily = refLog.dailyRateInr ?? 0;
    const ot = refLog.overtimeInr ?? 0;
    const adv = refLog.advanceInr ?? 0;
    const net = calculateNetDue({ dailyRateInr: daily, overtimeInr: ot, advanceInr: adv });
    const explainFn = msg.explainCalc || AI_MESSAGES.en.explainCalc;
    const explainTxt = explainFn({ daily, ot, adv, net });
    return {
      intent: INTENTS.EXPLAIN_CALCULATION,
      confidence: 0.96,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: explainTxt,
      displayText: explainTxt,
      cardData: sessionContext.draftLog || null,
      stage: sessionContext.stage || "IDLE",
      draftLog: sessionContext.draftLog || null,
      action: "SHOW_EXPLANATION",
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  // 11. Initial Workday Shift Extraction
  const extraction = extractWorkLogEntities(message, baseContext, registeredContractors);
  const draft = extraction.entities;

  if (llmSuggested) {
    if (!draft.contractorName && llmSuggested.contractorName) draft.contractorName = llmSuggested.contractorName;
    if (!draft.site && llmSuggested.site) draft.site = llmSuggested.site;
    if (!draft.hours && typeof llmSuggested.hours === 'number') draft.hours = llmSuggested.hours;
    if (!draft.overtimeHours && typeof llmSuggested.overtimeHours === 'number') draft.overtimeHours = llmSuggested.overtimeHours;
    if ((draft.dailyRateInr === undefined || draft.dailyRateInr === null) && typeof llmSuggested.dailyRateInr === 'number') {
      draft.dailyRateInr = llmSuggested.dailyRateInr;
    }
    if ((draft.overtimeInr === undefined || draft.overtimeInr === null) && typeof llmSuggested.overtimeInr === 'number') {
      draft.overtimeInr = llmSuggested.overtimeInr;
    }
    if ((draft.advanceInr === undefined || draft.advanceInr === null) && typeof llmSuggested.advanceInr === 'number') {
      draft.advanceInr = llmSuggested.advanceInr;
    }
  }

  if (draft.dailyRateInr === undefined || draft.dailyRateInr === null) {
    const contractorLabel = draft.contractorName || selectedContractor?.name || 'Contractor';
    const hrsLabel = draft.hours ?? 8;
    const advWordMap = {
      en: 'Advance',
      hi: 'एडवांस',
      te: 'అడ్వాన్స్',
      ta: 'முன்பணம்',
      bn: 'অগ্রিম',
      mr: 'उचल',
      ur: 'پیشگی',
    };
    const advWord = advWordMap[detectedBlend] || 'Advance';
    const advLabel = draft.advanceInr ? ` (${advWord}: ₹${draft.advanceInr})` : '';
    const askText = msg.askRate({
      contractor: contractorLabel,
      hours: hrsLabel,
      advanceStr: advLabel,
      advanceInr: draft.advanceInr || 0,
    });

    return {
      intent: INTENTS.RECORD_WORKDAY,
      confidence: effectiveConfidence,
      detectedLanguageBlend: detectedBlend,
      detectedBlendLabel,
      speakText: askText,
      displayText: askText,
      cardData: { ...draft, contractorName: contractorLabel, status: "DRAFT" },
      stage: "AWAITING_DETAILS",
      draftLog: { ...draft, contractorName: contractorLabel },
      action: "ASK_FOLLOW_UP",
      providerUsed,
      grokInfo,
      ollamaInfo,
    };
  }

  const netDue = calculateNetDue({
    dailyRateInr: draft.dailyRateInr,
    overtimeInr: draft.overtimeInr || 0,
    advanceInr: draft.advanceInr || 0,
  });
  draft.netDueInr = netDue;

  const confirmTxt = msg.confirmPrompt({
    daily: draft.dailyRateInr,
    ot: draft.overtimeInr || 0,
    adv: draft.advanceInr || 0,
    net: netDue,
  });

  return {
    intent: INTENTS.RECORD_WORKDAY,
    confidence: effectiveConfidence,
    detectedLanguageBlend: detectedBlend,
    detectedBlendLabel,
    speakText: confirmTxt,
    displayText: confirmTxt,
    cardData: { ...draft, netDueInr: netDue },
    stage: "AWAITING_CONFIRMATION",
    draftLog: draft,
    action: "CONFIRM_PROMPT",
    providerUsed,
    grokInfo,
    ollamaInfo,
  };
}
