/**
 * MazdoorMitra Multilingual Entity Extractor, Dialect Detector & Spoken Number Normalizer
 * Supports English, Hindi (Devanagari & Hinglish), Bhojpuri, UP/Bihar, Rajasthani,
 * Telugu & Telugu-English, Marathi & Marathi-Hindi, Tamil & Tamil-English, Bengali, Urdu, and Indic numerals.
 */

const SPOKEN_NUMBERS = {
  // Hindi / Hinglish / Bhojpuri / Rajasthani / UP-Bihar
  "sau": 100, "ek sau": 100, "one hundred": 100, "sawa sau": 125,
  "dedh sau": 150, "derh sau": 150, "deh sau": 150, "one fifty": 150,
  "paune do sau": 175,
  "do sau": 200, "du sau": 200, "two hundred": 200, "sawa do sau": 225,
  "dhai sau": 250, "adhai sau": 250, "two fifty": 250,
  "teen sau": 300, "tin sau": 300, "three hundred": 300,
  "saade teen sau": 350, "saade tin sau": 350,
  "char sau": 400, "chaar sau": 400, "four hundred": 400,
  "saade char sau": 450, "saade chaar sau": 450,
  "paanch sau": 500, "panch sau": 500, "five hundred": 500,
  "saade paanch sau": 550, "saade panch sau": 550,
  "chhe sau": 600, "che sau": 600, "chhau sau": 600, "six hundred": 600,
  "saade chhe sau": 650, "saade che sau": 650,
  "saat sau": 700, "sat sau": 700, "seven hundred": 700,
  "saade saat sau": 750, "saade sat sau": 750,
  "aath sau": 800, "ath sau": 800, "eight hundred": 800,
  "saade aath sau": 850, "saade ath sau": 850,
  "nau sau": 900, "nine hundred": 900,
  "saade nau sau": 950,
  "hazaar": 1000, "hajar": 1000, "ek hazaar": 1000, "ek hajar": 1000, "one thousand": 1000,
  "dedh hazaar": 1500, "do hazaar": 2000, "dhai hazaar": 2500,
  "teen hazaar": 3000, "paanch hazaar": 5000,
  // Marathi Romanized
  "ekashe": 100, "ek she": 100, "did she": 150, "didshe": 150,
  "donshe": 200, "don she": 200, "adich she": 250, "tinshe": 300,
  "charshe": 400, "pachshe": 500, "sahshe": 600, "satshe": 700,
  "sade satshe": 750, "athshe": 800, "naushe": 900, "ek hajar": 1000,
  // Telugu Romanized
  "vanda": 100, "noota yabhai": 150, "rendu vandalu": 200, "rendu vandala yabhai": 250,
  "moodu vandalu": 300, "naalugu vandalu": 400, "aidu vandalu": 500,
  "aaru vandalu": 600, "edu vandalu": 700, "enimidi vandalu": 800,
  "tommidi vandalu": 900, "veyyi": 1000,
  // Tamil Romanized
  "noothu": 100, "nooru": 100, "noothi ambathu": 150, "irunooru": 200,
  "munnooru": 300, "naanooru": 400, "ayinooru": 500, "aranooru": 600,
  "ezhunooru": 700, "ettunooru": 800, "aayiram": 1000,
  // Hindi / Marathi Devanagari number words
  "डेढ़ सौ": 150, "दो सौ": 200, "ढाई सौ": 250, "तीन सौ": 300, "चार सौ": 400,
  "पांच सौ": 500, "पाँच सौ": 500, "छह सौ": 600, "सात सौ": 700,
  "साढ़े सात सौ": 750, "आठ सौ": 800, "नौ सौ": 900, "एक हजार": 1000, "एक हज़ार": 1000,
  "पाचशे": 500, "सातशे": 700, "आठशे": 800, "दीडशे": 150, "दोनशे": 200,
  // Telugu script number words
  "వంద": 100, "నూట యాభై": 150, "రెండు వందలు": 200, "రెండు వందల యాభై": 250,
  "మూడు వందలు": 300, "ఐదు వందలు": 500, "ఆరు వందలు": 600, "ఏడు వందలు": 700,
  "ఎనిమిది వందలు": 800, "వెయ్యి": 1000,
  // Tamil script number words
  "நூறு": 100, "இருநூறு": 200, "ஐநூறு": 500, "எழுநூறு": 700, "எண்ணூறு": 800, "ஆயிரம்": 1000,
  // Small numbers
  "aadha": 0.5, "ek": 1, "do": 2, "du": 2, "teen": 3, "tin": 3, "chaar": 4, "char": 4,
  "paanch": 5, "panch": 5, "chhe": 6, "saat": 7, "sat": 7, "aath": 8, "ath": 8, "nau": 9, "das": 10,
};

// Map common Indian script contractor names to Latin equivalents for matching registered accounts
const SCRIPT_NAME_ALIASES = {
  'रमेश': 'Ramesh', 'रमेष': 'Ramesh', 'రమేష్': 'Ramesh', 'ரமேஷ்': 'Ramesh', 'রমেশ': 'Ramesh', 'રમેશ': 'Ramesh', 'ರಮೇಶ್': 'Ramesh',
  'विक्रम': 'Vikram', 'విక్రమ్': 'Vikram', 'விக்ரம்': 'Vikram', 'বিক্রম': 'Vikram',
  'सुरेश': 'Suresh', 'సురేష్': 'Suresh', 'சுரேஷ்': 'Suresh',
  'महेश': 'Mahesh', 'మహేష్': 'Mahesh',
  'राजेश': 'Rajesh', 'రాజేష్': 'Rajesh',
  'गणेश': 'Ganesh', 'గణేష్': 'Ganesh',
  'दिनेश': 'Dinesh', 'దినేష్': 'Dinesh',
};

/**
 * Normalizes Indic Unicode digits (Devanagari, Telugu, Tamil, Bengali, Gujarati, Kannada, Malayalam, Gurmukhi) to ASCII 0-9
 */
export function normalizeIndicDigits(str) {
  if (!str) return '';
  const ranges = [0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66];
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    let replaced = false;
    for (const base of ranges) {
      if (code >= base && code <= base + 9) {
        out += String(code - base);
        replaced = true;
        break;
      }
    }
    if (!replaced) out += str[i];
  }
  return out;
}

export function getLocalTodayDate() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().split('T')[0];
}

/**
 * Detects the exact conversational language / code-mix blend spoken by the worker
 * so MazdoorMitra always responds in the matching blend without forcing manual switches.
 */
export function detectSpokenLanguageBlend(text, fallbackLang = 'en') {
  const raw = String(text || '').trim();
  const baseFallback = String(fallbackLang || 'en').split('-')[0].toLowerCase();
  if (!raw) return baseFallback;

  const hasEnglishTokens = /\b(hours?|site|contractor|advance|overtime|rate|bill|pdf|slip|confirm|edit|work|today|morning|evening|ot|upi)\b/i.test(raw);

  // Script-first detection
  if (/[\u0C00-\u0C7F]/.test(raw)) {
    return hasEnglishTokens ? 'telugu-english' : 'te';
  }
  if (/[\u0B80-\u0BFF]/.test(raw)) {
    return hasEnglishTokens ? 'tamil-english' : 'ta';
  }
  if (/[\u0900-\u097F]/.test(raw)) {
    if (/(तास|रोजंदारी|उचल|कंत्राटदार|पाठवा|आजची|बरोबर|किती|राहिले)/.test(raw)) {
      return /(काम किया|घंटे|दिहाड़ी|खर्ची|site|ot|advance)/i.test(raw) ? 'marathi-hindi' : 'mr';
    }
    if (/(कइनी|बानी|रउआ|हवे|बाकी बा|ठेकेदारवा|खर्चा)/.test(raw)) {
      return 'bhojpuri';
    }
    return 'hi';
  }
  if (/[\u0980-\u09FF]/.test(raw)) return 'bn';
  if (/[\u0600-\u06FF]/.test(raw)) return 'ur';

  const lower = raw.toLowerCase();

  // Romanized code-mix blends
  if (/\b(kaini|bani|raua|baate|baaki ba|kaam kaini|kharcha|hamar|du sau|tin sau|chhau sau)\b/i.test(lower)) {
    return 'bhojpuri';
  }
  if (/\b(chesanu|chesa|teeskunna|teesukunna|gantalu|ganta|mestri|daggara|entha|undi|ivvandi|avunu|kaadu|pampandi|eeroju|vanda|vandalu|rendu|aidu|edu|enimidi|site lo|lo work)\b/i.test(lower)) {
    return 'telugu-english';
  }
  if (/\b(velai|senjen|seidhen|mani|neram|munpanam|oppanthakarar|evvalavu|irukku|aam|anuppu|illai|inniku|noothu|ayinooru|ezhunooru|site la)\b/i.test(lower)) {
    return 'tamil-english';
  }
  if (/\b(taas|rojandari|uchal|kela|kelay|kitti|rahile|aahe|hoy|pathva|ekashe|donshe|pachshe|satshe|athshe|kamat)\b/i.test(lower)) {
    return 'marathi-hindi';
  }
  if (/\b(aaj|kal|ghante|ghanta|kaam|kiya|liye|liya|kharchi|peshgi|dihadi|haziri|thekedar|seth|kitna|kitni|baaki|bakaya|bhej|bhejo|haan|nahi|sahi|theek|thik|sau|hazaar|hajar|dedh|dhai|saade|paanch|saat|aath|aur|pe|ke|ka|ki|se|bol|karo)\b/i.test(lower)) {
    return 'hinglish';
  }

  return baseFallback;
}

export function normalizeSpokenNumber(text) {
  if (!text) return null;
  const lower = normalizeIndicDigits(text).toLowerCase().trim();

  const directMatch = lower.match(/\b\d+(\.\d+)?\b/);
  if (directMatch) {
    return parseFloat(directMatch[0]);
  }

  const padded = ` ${lower.replace(/[,\.\?!;:₹।]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const phrases = Object.keys(SPOKEN_NUMBERS).sort((a, b) => b.length - a.length);
  let bestMatch = null;
  for (const phrase of phrases) {
    const idx = padded.indexOf(` ${phrase} `);
    if (idx !== -1) {
      if (
        !bestMatch ||
        phrase.length > bestMatch.phrase.length ||
        (phrase.length === bestMatch.phrase.length && idx < bestMatch.idx)
      ) {
        bestMatch = { phrase, idx, value: SPOKEN_NUMBERS[phrase] };
      }
    }
  }
  if (bestMatch) return bestMatch.value;

  return null;
}

export function cleanSpokenText(text) {
  if (!text) return "";
  return normalizeIndicDigits(text)
    .toLowerCase()
    .replace(/[,\.\?!;:₹।]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isConfirmationUtterance(text) {
  const clean = cleanSpokenText(text);
  return /(?:^|\s)(haan|bhej do|bhej da|sahi hai|theek hai|thik hai|theek ba|ha|yes|confirm|send|submit|ok|okay|हाँ|हां|भेज दो|सही है|ठीक है|पुष्टि करें|అవును|పంపండి|సరే|నిర్ధారించు|నిర్ధారించండి|avunu|pampandi|sare|ஆம்|அனுப்பு|aam|anuppu|sari|হ্যাঁ|পাঠান|हो|पाठवा|hoy|pathva|barobar|હા|મોકલો|ಹೌದು|ಕಳುಹಿಸಿ|അതെ|അയയ്ക്കുക|ਹਾਂ|ਭੇਜੋ|جی ہاں|بھیج دیں)(?=\s|$)/i.test(clean);
}

/**
 * Attempts to match spoken contractor text against registered DB contractors
 */
export function matchRegisteredContractor(spokenText, registeredContractors = []) {
  if (!spokenText || !registeredContractors.length) return null;
  let normalized = cleanSpokenText(spokenText);
  for (const [alias, latin] of Object.entries(SCRIPT_NAME_ALIASES)) {
    if (normalized.includes(alias.toLowerCase()) || spokenText.includes(alias)) {
      normalized += ` ${latin.toLowerCase()}`;
    }
  }
  for (const c of registeredContractors) {
    const firstWord = (c.name || '').toLowerCase().split(' ')[0];
    if (firstWord && firstWord.length >= 3 && normalized.includes(firstWord)) {
      return c;
    }
  }
  return null;
}

/**
 * Multilingual work entity extractor
 */
export function extractWorkLogEntities(text, currentContext = {}, registeredContractors = []) {
  const clean = cleanSpokenText(text);
  const entities = { ...currentContext };
  const detected = {};

  // Preserve original shift transcript across follow-up turns
  const isShortConfirm = isConfirmationUtterance(text) && clean.split(' ').length <= 5;
  if (!entities.transcript && text && !isShortConfirm) {
    entities.transcript = text.trim();
  } else if (entities.transcript && text && !isShortConfirm && !entities.transcript.includes(text.trim())) {
    entities.transcript = `${entities.transcript} | ${text.trim()}`;
  }

  // 1. Detect Contractor from registered database list first, then spoken keyword patterns
  const matchedDbContractor = matchRegisteredContractor(text, registeredContractors);
  if (matchedDbContractor) {
    entities.contractorId = matchedDbContractor.id;
    entities.contractorName = matchedDbContractor.name;
    detected.contractorName = matchedDbContractor.name;
  } else if (!entities.contractorName) {
    const contractorMatch = clean.match(
      /([^\s]+)\s+(?:contractor|thekedar|thekedarwa|seth|sethji|malik|mestri|ji|ठेकेदार|कॉन्ट्रैक्टर|కాంట్రాక్టర్|మేస్త్రి|ஒப்பந்ததாரர்|ঠিকাদার|कंत्राटदार)/i
    );
    if (contractorMatch) {
      let rawName = contractorMatch[1];
      if (rawName && !['aaj', 'kal', 'at', 'with', 'hamar', 'आज', 'ఈరోజు'].includes(rawName)) {
        for (const [alias, latin] of Object.entries(SCRIPT_NAME_ALIASES)) {
          if (rawName === alias) rawName = latin;
        }
        const cap = rawName.charAt(0).toUpperCase() + rawName.slice(1);
        entities.contractorName = `${cap} Contractor`;
        detected.contractorName = entities.contractorName;
      }
    }
  }

  // 2. Detect Site / Work Location
  if (clean.includes("tower c") || clean.includes("tower-c")) {
    entities.site = "Sector 62 Tower C";
  } else if (clean.includes("basement")) {
    entities.site = "Basement Site";
  } else if (clean.includes("boundary") || clean.includes("wall")) {
    entities.site = "Boundary Wall Project";
  } else if (clean.includes("villa")) {
    entities.site = "Villa Construction Site";
  } else if ((clean.includes("site") || clean.includes("साइट") || clean.includes("సైట్")) && !entities.site) {
    entities.site = "Construction Site";
  }

  // 3. Detect Working Hours
  const hourUnitPattern = 'ghante|ghanta|hour|hours|hr|hrs|gantalu|ganta|taas|mani|घंटे|घंटा|గంటలు|గంట|மணி|ঘণ্টা|तास|કલાક|ಗಂಟೆ|മണിക്കൂർ|ਘੰਟੇ';
  const otUnitPattern = 'ot|overtime|extra|ओटी|ओवरटाइम|ఓవర్\\s*టైం|ఓటి|ஓவர்டைம்|ওভারটাইম|ओव्हरटाइम';

  const hoursRegex = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${hourUnitPattern})(?!\\s*(?:${otUnitPattern}))`, 'i');
  const hoursMatch = clean.match(hoursRegex);
  if (hoursMatch) {
    const hrs = parseFloat(hoursMatch[1]);
    if (hrs <= 24) {
      entities.hours = hrs;
      detected.hours = hrs;
    }
  } else if (clean.includes("poora din") || clean.includes("full day") || clean.includes("पूरा दिन") || clean.includes("రోజంతా")) {
    entities.hours = 8;
    detected.hours = 8;
  } else if (clean.includes("aadha din") || clean.includes("half day") || clean.includes("आधा दिन") || clean.includes("సగం రోజు")) {
    entities.hours = 4;
    detected.hours = 4;
  }

  // 4. Detect Overtime Hours
  const otHoursRegex1 = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:${hourUnitPattern})?\\s*(?:${otUnitPattern})`, 'i');
  const otHoursRegex2 = new RegExp(`(?:${otUnitPattern})\\s*(?:of|:)?\\s*(\\d+(?:\\.\\d+)?)\\s*(?:${hourUnitPattern})`, 'i');
  const otHoursMatch = clean.match(otHoursRegex1) || clean.match(otHoursRegex2);
  if (otHoursMatch) {
    const otHrs = parseFloat(otHoursMatch[1]);
    if (!isNaN(otHrs) && otHrs <= 16) {
      entities.overtimeHours = otHrs;
      detected.overtimeHours = otHrs;
    }
  }

  // 5. Detect Advance (Kharchi / Peshgi / Uchal / Munpanam / Advance across languages)
  const advPattern = 'kharchi|kharcha|peshgi|advance|uchal|munpanam|खर्ची|पेशगी|एडवांस|అడ్వాన్స్|మున్పణం|முன்பணம்|অগ্রিম|उचल|ॲडव्हान्स|એડવાન્સ|ಮುಂಗಡ|അഡ്വാൻസ്|ਪੇਸ਼ਗੀ';
  const currencyWords = 'rupaye|rupya|rupaiya|rupees|rs|inr|रुपये|रुपए|రూపాయలు|ரூபாய்|টাকা|रुपये|રૂપિયા|ರೂಪಾಯಿ|രൂപ';
  const currencyOptional = `(?:${currencyWords})?`;
  const advRegex1 = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${currencyOptional}\\s*(?:${advPattern})`, 'i');
  const advRegex2 = new RegExp(`(?:${advPattern})\\s*(?:ka|ke|ki|of)?\\s*(\\d+(?:\\.\\d+)?)`, 'i');
  const advMatch = clean.match(advRegex1) || clean.match(advRegex2);
  if (advMatch) {
    const adv = parseFloat(advMatch[1]);
    entities.advanceInr = adv;
    detected.advanceInr = adv;
  } else {
    for (const [phrase, num] of Object.entries(SPOKEN_NUMBERS)) {
      if (clean.includes(`${phrase} kharchi`) || clean.includes(`${phrase} advance`) || clean.includes(`advance ${phrase}`) || clean.includes(`${phrase} uchal`)) {
        entities.advanceInr = num;
        detected.advanceInr = num;
        break;
      }
    }
  }

  // 6. Detect Daily Wage / Rate
  const wagePattern = 'dihadi|dihari|haziri|rojandari|kooli|coolie|daily wage|daily rate|wage|rate|kamai|majduri|दिहाड़ी|हाजिरी|కూలీ|రోజు కూలీ|தினக்கூலி|মজুরি|रोजंदारी|मजुरी|ದಿನಗೂಲಿ|ദിവസക്കൂലി|ਦਿਹਾੜੀ';
  const dihadiRegex1 = new RegExp(`(?:${wagePattern})\\s*(?:ki|ka|is|of|:)?\\s*(\\d+(?:\\.\\d+)?)`, 'i');
  const dihadiRegex2 = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${currencyOptional}\\s*(?:${wagePattern})`, 'i');
  const dihadiMatch = clean.match(dihadiRegex1) || clean.match(dihadiRegex2);
  if (dihadiMatch) {
    const rate = parseFloat(dihadiMatch[1]);
    if (!isNaN(rate)) {
      entities.dailyRateInr = rate;
      detected.dailyRateInr = rate;
    }
  } else {
    for (const [phrase, num] of Object.entries(SPOKEN_NUMBERS)) {
      if (
        num >= 100 &&
        (clean.includes(`dihadi ${phrase}`) ||
          clean.includes(`rate ${phrase}`) ||
          clean.includes(`wage ${phrase}`) ||
          clean.includes(`kooli ${phrase}`) ||
          clean.includes(`rojandari ${phrase}`) ||
          clean.includes(`${phrase} dihadi`))
      ) {
        entities.dailyRateInr = num;
        detected.dailyRateInr = num;
        break;
      }
    }
  }

  // 7. Detect Overtime Amount
  const otAmtRegex = new RegExp(
    `(?:${otUnitPattern})\\s*(?:ka|ki|ke|rate|pay|amount|is|of|రేటు)?\\s*(\\d+(?:\\.\\d+)?)(?!(?:\\d|\\.|\\s*(?:(?:${currencyWords})\\s+)?(?:${advPattern}|${hourUnitPattern})))`,
    'i'
  );
  const otAmtMatch = clean.match(otAmtRegex);
  if (otAmtMatch) {
    const otAmt = parseFloat(otAmtMatch[1]);
    entities.overtimeInr = otAmt;
    detected.overtimeInr = otAmt;
  } else {
    for (const [phrase, num] of Object.entries(SPOKEN_NUMBERS)) {
      if (clean.includes(`ot ka ${phrase}`) || clean.includes(`overtime ${phrase}`) || clean.includes(`ot ${phrase}`)) {
        entities.overtimeInr = num;
        detected.overtimeInr = num;
        break;
      }
    }
  }

  // 8. Combined Follow-up Answers (e.g. "Saat sau, aur OT ka dedh sau." or "700 and 150 OT")
  if (entities.dailyRateInr === undefined || entities.dailyRateInr === null || entities.overtimeInr === undefined || entities.overtimeInr === null) {
    const combinedRegex = /\b(saat sau|sat sau|saade saat sau|paanch sau|panch sau|saade paanch sau|aath sau|ath sau|saade aath sau|chhe sau|chhau sau|saade chhe sau|nau sau|char sau|chaar sau|dhai sau|teen sau|tin sau|hazaar|hajar|ek hazaar|dedh hazaar|satshe|athshe|pachshe|ezhunooru|ayinooru|edu vandalu|aidu vandalu|\d{3,4})\b(?:\s*(?:aur|and|ani|mariyu|matrum|,|\+|rupaye|rupees|rs|రెండు|మరియు)\s*|\s+)(?:ot\s*(?:ka|ki|ke)?\s*|overtime\s*(?:ka|is)?\s*)?\b(dedh sau|deh sau|dhai sau|do sau|du sau|sau|ek sau|teen sau|paanch sau|aadha|\d{2,4})\b(?!\s*(?:kharchi|kharcha|peshgi|advance|uchal|ghante|ghanta|hour|hours|గంటలు|अडवांस|అడ్వాన్స్)\b)/i;
    const combinedMatch = clean.match(combinedRegex);
    if (combinedMatch && !clean.includes('kharchi') && !clean.includes('advance') && !clean.includes('అడ్వాన్స్')) {
      const firstNum = normalizeSpokenNumber(combinedMatch[1]);
      const secondNum = normalizeSpokenNumber(combinedMatch[2]);
      if (firstNum && (entities.dailyRateInr === undefined || entities.dailyRateInr === null)) {
        entities.dailyRateInr = firstNum;
        detected.dailyRateInr = firstNum;
      }
      if (secondNum !== null && (entities.overtimeInr === undefined || entities.overtimeInr === null)) {
        entities.overtimeInr = secondNum;
        detected.overtimeInr = secondNum;
      }
    } else if (
      currentContext &&
      Object.keys(currentContext).length > 0 &&
      (entities.dailyRateInr === undefined || entities.dailyRateInr === null)
    ) {
      const withoutOt = clean.replace(/\b(?:ot|overtime|extra|ఓవర్ టైం)\s*(?:ka|ki|ke|is|రేటు)?\s*(?:dedh sau|dhai sau|do sau|ek sau|sau|\d+)\b/gi, '').trim();
      const singleNum = normalizeSpokenNumber(withoutOt);
      if (singleNum && singleNum >= 100 && !clean.includes('kharchi') && !clean.includes('advance') && !clean.includes('అడ్వాన్స్')) {
        entities.dailyRateInr = singleNum;
        detected.dailyRateInr = singleNum;
      }
    }
  }

  // 9. Misheard / Edit Corrections ("Nahi, saat sau nahi, aath sau" / "No, 800 not 700" / "కాదు 800" / direct number replacement)
  const correctionMatch = clean.match(/nahi\s+([a-zA-Z\u0900-\u097F\s\d]+?)\s+nahi\s+([a-zA-Z\u0900-\u097F\s\d]+)/i) ||
                          clean.match(/(?:change|correct|not\s+\d+.*?to|kaadu|కాదు|नहीं|illai)\s*([a-zA-Z\u0900-\u097F\s\d]+)/i);
  if (correctionMatch) {
    const valStr = correctionMatch[2] || correctionMatch[1];
    const correctVal = normalizeSpokenNumber(valStr);
    if (correctVal !== null) {
      if (clean.includes('ot') || clean.includes('overtime')) {
        entities.overtimeInr = correctVal;
      } else if (clean.includes('kharchi') || clean.includes('advance') || clean.includes('uchal')) {
        entities.advanceInr = correctVal;
      } else {
        entities.dailyRateInr = correctVal;
      }
      detected.isCorrection = true;
    }
  } else if (currentContext && currentContext.dailyRateInr !== undefined && currentContext.dailyRateInr !== null) {
    // Handle direct single-field correction during confirmation (e.g., "aath sau" or "800" or "OT 200")
    const onlyNum = normalizeSpokenNumber(clean);
    if (onlyNum !== null && clean.split(' ').length <= 4 && !detected.dailyRateInr && !detected.overtimeInr && !detected.advanceInr) {
      if (clean.includes('ot') || clean.includes('overtime')) {
        entities.overtimeInr = onlyNum;
        detected.isCorrection = true;
      } else if (clean.includes('kharchi') || clean.includes('advance') || clean.includes('uchal')) {
        entities.advanceInr = onlyNum;
        detected.isCorrection = true;
      } else if (onlyNum >= 100) {
        entities.dailyRateInr = onlyNum;
        detected.isCorrection = true;
      }
    }
  }

  // 10. Confirmation Detection
  detected.isConfirmation = isConfirmationUtterance(text);

  // 10b. Date Extraction (explicit YYYY-MM-DD or relative yesterday/kal/ninna/today)
  const isoDateMatch = clean.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoDateMatch) {
    entities.date = isoDateMatch[1];
    detected.date = isoDateMatch[1];
  } else if (/\b(yesterday|kal|बीता\s*कल|कल|నిన్న|ninna|netru|నేత్రు|काल|গতকাল)\b/i.test(clean)) {
    const dt = new Date();
    dt.setDate(dt.getDate() - 1);
    const offsetMs = dt.getTimezoneOffset() * 60000;
    const yesterdayStr = new Date(dt.getTime() - offsetMs).toISOString().split('T')[0];
    entities.date = yesterdayStr;
    detected.date = yesterdayStr;
  }

  // 11. Net Due Calculation
  if (entities.dailyRateInr !== undefined && entities.dailyRateInr !== null) {
    const daily = Number(entities.dailyRateInr) || 0;
    const ot = Number(entities.overtimeInr) || 0;
    const adv = Number(entities.advanceInr) || 0;
    entities.netDueInr = daily + ot - adv;
  }

  if (!entities.date) {
    entities.date = getLocalTodayDate();
  }

  return {
    entities,
    detected,
    isComplete: Boolean(
      entities.hours !== undefined &&
      entities.hours !== null &&
      entities.dailyRateInr !== undefined &&
      entities.dailyRateInr !== null
    ),
    missingFields: getMissingFields(entities),
  };
}

export function getMissingFields(entities = {}) {
  const missing = [];
  if (!entities.contractorName) missing.push("contractorName");
  if (entities.hours === undefined || entities.hours === null) missing.push("hours");
  if (entities.dailyRateInr === undefined || entities.dailyRateInr === null) missing.push("dailyRateInr");
  if (entities.overtimeHours > 0 && (entities.overtimeInr === undefined || entities.overtimeInr === null)) {
    missing.push("overtimeInr");
  }
  return missing;
}
