import { useState, useEffect, useCallback, useRef, useMemo } from "react";

// ═══════════════════════════════════════════════════════════════
// בית מדרש QUEST v3 — Aramaic for Talmud
// Real SRS · Interlinear Reader · Unlimited Vocab · Full Bavli
// ═══════════════════════════════════════════════════════════════

// ─── STORAGE ────────────────────────────────────────────────
const SAVE_KEY = "bmq-v3";
function load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; } }
function save(d) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch {} }

const DEFAULT_STATE = {
  xp: 0, level: 1, streak: 0, lastPlayDate: null,
  achievements: [],
  // SRS deck: { [word]: { meaning, transliteration, interval, ease, nextReview, reps, lapses, source } }
  srs: {},
  // Words the user has marked as "known" (hidden in interlinear)
  knownWords: [],
  // Grammar lessons completed
  grammarDone: [],
  // Pages explored
  explored: [],
  totalReviews: 0,
  totalCorrect: 0,
};

// ─── SRS ENGINE (SM-2 variant) ──────────────────────────────
// Quality: 0=forgot, 1=hard, 2=good, 3=easy
function srsUpdate(card, quality) {
  let { interval = 0, ease = 2.5, reps = 0, lapses = 0 } = card;

  if (quality < 1) {
    // Failed: reset
    reps = 0;
    interval = 1; // review in 1 minute (stored as minutes)
    lapses += 1;
    ease = Math.max(1.3, ease - 0.2);
  } else {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 10;
    else interval = Math.round(interval * ease);

    if (quality === 1) ease = Math.max(1.3, ease - 0.15);
    else if (quality === 3) ease += 0.15;
    reps += 1;
  }

  const now = Date.now();
  const nextReview = now + interval * 60 * 1000;

  return { ...card, interval, ease, reps, lapses, nextReview, lastReview: now };
}

function isDue(card) {
  if (!card.nextReview) return true;
  return Date.now() >= card.nextReview;
}

function getDueCards(srs) {
  return Object.entries(srs)
    .filter(([_, card]) => isDue(card))
    .sort((a, b) => (a[1].nextReview || 0) - (b[1].nextReview || 0));
}

function getNewCards(srs, seedVocab, limit = 5) {
  return seedVocab.filter(v => !srs[v.word]).slice(0, limit);
}

// ─── XP & LEVELS ────────────────────────────────────────────
function xpForLevel(l) { return l * 80 + l * l * 8; }
const TITLES = ["","תלמיד חדש","תלמיד","בר בי רב","חברותא","בקי","מתקיף","אמורא","סבורא","גאון","ריש מתיבתא","ראש ישיבה","רבנא","רב","רבי","רבן","נשיא","ראש גלותא","גדול הדור"];
function getTitle(l) { return TITLES[Math.min(l, TITLES.length - 1)] || "גדול הדור"; }

// How many words to auto-hide in interlinear based on level
function getHideRatio(level, knownCount) {
  // At level 1, hide nothing extra (user manually hides known words)
  // By level 10+, seed words are hidden, user sees only unknown
  return Math.min(0.9, (level - 1) * 0.05 + knownCount * 0.001);
}

// ─── ACHIEVEMENTS ───────────────────────────────────────────
const ACHIEVEMENTS = [
  { id: "first_review", title: "First Review", desc: "Completed your first SRS review", icon: "🌱", req: s => s.totalReviews >= 1 },
  { id: "ten_reviews", title: "Consistent", desc: "50 total reviews", icon: "📚", req: s => s.totalReviews >= 50 },
  { id: "hundred_reviews", title: "Dedicated", desc: "200 reviews", icon: "🏛️", req: s => s.totalReviews >= 200 },
  { id: "ten_words", title: "Growing Vocab", desc: "10 words in your deck", icon: "🌿", req: s => Object.keys(s.srs).length >= 10 },
  { id: "fifty_words", title: "Serious Learner", desc: "50 words in your deck", icon: "🌳", req: s => Object.keys(s.srs).length >= 50 },
  { id: "hundred_words", title: "Lexicon Builder", desc: "100 words in deck", icon: "👑", req: s => Object.keys(s.srs).length >= 100 },
  { id: "first_page", title: "Explorer", desc: "Read your first sugya", icon: "🗺️", req: s => s.explored.length >= 1 },
  { id: "five_pages", title: "Traveler", desc: "Read 5 different pages", icon: "🧭", req: s => s.explored.length >= 5 },
  { id: "streak3", title: "3-Day Streak", desc: "3 days in a row", icon: "🔥", req: s => s.streak >= 3 },
  { id: "streak7", title: "Week Warrior", desc: "7-day streak", icon: "💎", req: s => s.streak >= 7 },
  { id: "level5", title: "Rising Scholar", desc: "Reached level 5", icon: "🌟", req: s => s.level >= 5 },
  { id: "level10", title: "Talmud Knight", desc: "Reached level 10", icon: "🛡️", req: s => s.level >= 10 },
  { id: "accuracy80", title: "Sharp Mind", desc: "80%+ accuracy over 50+ reviews", icon: "🎯", req: s => s.totalReviews >= 50 && (s.totalCorrect / s.totalReviews) >= 0.8 },
  { id: "grammar1", title: "Grammar Start", desc: "Completed a grammar lesson", icon: "📐", req: s => s.grammarDone.length >= 1 },
];

// ─── SEED VOCABULARY (high-frequency, ordered by importance) ─
// These are the starting words. The real vocabulary grows from reading.
const SEED_VOCAB = [
  // === TIER 1: The words you see on literally every page ===
  { word: "אמר", t: "amar", m: "said", pos: "v", cat: "discourse", tip: "The most common word in the Talmud. אמר רב = 'Rav said.'" },
  { word: "רב", t: "rav", m: "Rav (title); great", pos: "n", cat: "titles", tip: "Both a name and a title. The Babylonian equivalent of 'Rabbi.'" },
  { word: "רבי", t: "rabbi", m: "Rabbi (title)", pos: "n", cat: "titles", tip: "Title for Tannaim (Mishnaic rabbis) in the Land of Israel." },
  { word: "דאמר", t: "de'amar", m: "who said / as he said", pos: "v", cat: "discourse", tip: "ד + אמר. The ד means 'who' or 'that.' You'll see this constantly." },
  { word: "מאי", t: "mai", m: "what?", pos: "pron", cat: "question", tip: "The go-to question word. 'Mai' opens up the investigation." },
  { word: "הכי", t: "hakhi", m: "thus, so, like this", pos: "adv", cat: "logic", tip: "Pointing word: 'read it THIS way' or 'it means THUS.'" },
  { word: "לא", t: "la", m: "no, not", pos: "adv", cat: "logic", tip: "Same as Hebrew. Negation." },
  { word: "אלא", t: "ela", m: "but rather, rather", pos: "conj", cat: "logic", tip: "The great pivot. 'Ela' = 'scratch that, here's the real answer.'" },
  { word: "דכתיב", t: "dikhtiv", m: "as it is written", pos: "v", cat: "discourse", tip: "ד + כתיב. Introduces a Biblical proof text." },
  { word: "מתני", t: "matni", m: "taught / our Mishnah", pos: "n", cat: "discourse", tip: "Short for מתניתין. References the Mishnah being discussed." },
  { word: "תנא", t: "tana", m: "taught (a Tannaitic source)", pos: "v", cat: "discourse", tip: "Signals a teaching from the Mishnaic period." },
  { word: "תניא", t: "tanya", m: "it was taught (in a baraita)", pos: "v", cat: "discourse", tip: "Like pressing play on an ancient recording." },
  { word: "נמי", t: "nami", m: "also, too", pos: "adv", cat: "logic", tip: "Small word, big job — connects ideas." },
  { word: "הא", t: "ha", m: "this; behold; but", pos: "pron", cat: "logic", tip: "Context-dependent. Can mean 'this one,' 'look!,' or 'but.'" },
  { word: "ליה", t: "leih", m: "to him", pos: "pron", cat: "general", tip: "אמר ליה = 'he said TO HIM.' Aramaic pronoun suffix." },
  { word: "דהא", t: "deha", m: "because / since this", pos: "conj", cat: "logic", tip: "ד + הא. Gives a reason: 'since this is the case...'" },
  { word: "כל", t: "kol", m: "all, every", pos: "adj", cat: "general", tip: "Same as Hebrew כל." },
  { word: "לאו", t: "lav", m: "not, no (emphatic)", pos: "adv", cat: "logic", tip: "Stronger than לא. A formal negation." },
  { word: "התם", t: "hatam", m: "there (in that case)", pos: "adv", cat: "logic", tip: "Points to another passage: 'THERE the case is different.'" },
  { word: "הכא", t: "hakha", m: "here (in our case)", pos: "adv", cat: "logic", tip: "The counterpart to התם. 'HERE the situation is...'" },

  // === TIER 2: Argumentative framework ===
  { word: "קשיא", t: "kashya", m: "difficulty, contradiction", pos: "n", cat: "argument", tip: "Something doesn't match up. A problem has been found." },
  { word: "פשיטא", t: "peshita", m: "it is obvious!", pos: "adv", cat: "argument", tip: "The Talmud's way of saying 'DUH!' — then usually explains why it's NOT obvious." },
  { word: "תא שמע", t: "ta shma", m: "come and hear (a proof)", pos: "phr", cat: "argument", tip: "Like a lawyer calling a witness. A source is brought as evidence." },
  { word: "שמע מינה", t: "shma minah", m: "conclude from this", pos: "phr", cat: "argument", tip: "Detective moment: 'Aha! This proves that...'" },
  { word: "איתמר", t: "itmar", m: "it was stated (a dispute)", pos: "v", cat: "discourse", tip: "Two Amoraim are about to disagree." },
  { word: "בעי", t: "ba'i", m: "asked, inquired", pos: "v", cat: "question", tip: "A great question is coming." },
  { word: "מתקיף", t: "matkif", m: "challenged, objected", pos: "v", cat: "argument", tip: "Raising your hand to say 'Wait a minute!'" },
  { word: "פריך", t: "parikh", m: "refuted, objected", pos: "v", cat: "argument", tip: "Poking a hole in an argument." },
  { word: "מותיב", t: "motiv", m: "raised an objection (from a source)", pos: "v", cat: "argument", tip: "Formal objection backed by a text." },
  { word: "תיקו", t: "teku", m: "the question stands unresolved", pos: "n", cat: "argument", tip: "Some say it stands for: Elijah will resolve all difficulties!" },
  { word: "קמ״ל", t: "kml (ka mashma lan)", m: "it teaches us (novelty)", pos: "phr", cat: "argument", tip: "The Mishnah is revealing something we wouldn't have guessed." },
  { word: "לימא", t: "leima", m: "shall we say, let us say", pos: "v", cat: "discourse", tip: "Testing a theory. Often followed by rejection." },

  // === TIER 3: Question words ===
  { word: "אמאי", t: "amai", m: "why?", pos: "adv", cat: "question", tip: "Digs deeper — not just 'what' but 'WHY?'" },
  { word: "היכי", t: "heikhi", m: "how?", pos: "adv", cat: "question", tip: "Wants to know the mechanism." },
  { word: "היכא", t: "heikha", m: "where?", pos: "adv", cat: "question", tip: "Location matters." },
  { word: "אימתי", t: "eimatai", m: "when?", pos: "adv", cat: "question", tip: "Pinning down the exact timing." },
  { word: "מנא", t: "mana", m: "from where? (what source?)", pos: "adv", cat: "question", tip: "Show your sources! Demands proof." },
  { word: "מאן", t: "man", m: "who?", pos: "pron", cat: "question", tip: "Identifying the speaker or subject." },

  // === TIER 4: Logic & connectors ===
  { word: "דילמא", t: "dilma", m: "perhaps, maybe", pos: "adv", cat: "logic", tip: "Opens up an alternative possibility." },
  { word: "מסתברא", t: "mistabra", m: "it is reasonable", pos: "v", cat: "logic", tip: "Trusting logic over proof." },
  { word: "השתא", t: "hashta", m: "now (in the argument)", pos: "adv", cat: "logic", tip: "'Now, given what we just established...'" },
  { word: "הלכך", t: "hilkhakh", m: "therefore", pos: "conj", cat: "logic", tip: "Drawing a conclusion." },
  { word: "משום", t: "mishum", m: "because of", pos: "prep", cat: "logic", tip: "Gives the reason." },
  { word: "אי", t: "i", m: "if", pos: "conj", cat: "logic", tip: "Conditional. 'IF this is true, THEN...'" },
  { word: "אף", t: "af", m: "even, also", pos: "adv", cat: "logic", tip: "Extending a rule: 'EVEN in this case.'" },
  { word: "אין", t: "in", m: "yes (Aramaic)", pos: "adv", cat: "logic", tip: "Opposite of Hebrew! In Aramaic אין = YES." },
  { word: "או", t: "o", m: "or", pos: "conj", cat: "logic", tip: "Same as Hebrew." },
  { word: "כגון", t: "kegon", m: "such as, for example", pos: "prep", cat: "logic", tip: "Introduces an example." },

  // === TIER 5: Legal terminology ===
  { word: "הלכתא", t: "hilkheta", m: "the law, the ruling", pos: "n", cat: "law", tip: "The debate is over. This is what we do in practice." },
  { word: "דינא", t: "dina", m: "law, judgment", pos: "n", cat: "law", tip: "A legal case." },
  { word: "חייב", t: "ḥayav", m: "liable, obligated", pos: "adj", cat: "law", tip: "You're on the hook." },
  { word: "פטור", t: "patur", m: "exempt", pos: "adj", cat: "law", tip: "You're off the hook." },
  { word: "מותר", t: "mutar", m: "permitted", pos: "adj", cat: "law", tip: "Green light." },
  { word: "אסור", t: "asur", m: "forbidden", pos: "adj", cat: "law", tip: "Red light." },
  { word: "איסורא", t: "isura", m: "a prohibition", pos: "n", cat: "law", tip: "The category of forbidden things." },
  { word: "ממונא", t: "mamona", m: "money, property matters", pos: "n", cat: "law", tip: "Civil/financial law, as opposed to ritual law." },
  { word: "טעמא", t: "ta'ama", m: "reason", pos: "n", cat: "logic", tip: "Same root as 'taste.' The reason gives flavor to a law." },
  { word: "סברא", t: "sevara", m: "logical reasoning", pos: "n", cat: "logic", tip: "Pure logic — no verse needed." },

  // === TIER 6: Common nouns & verbs ===
  { word: "מילתא", t: "milta", m: "matter, thing, statement", pos: "n", cat: "general", tip: "Everything discussed is a 'milta.'" },
  { word: "גברא", t: "gavra", m: "man, person", pos: "n", cat: "general", tip: "The person performing the action." },
  { word: "ביתא", t: "baita", m: "house (the house)", pos: "n", cat: "general", tip: "The א at the end = 'THE house.' Aramaic's definite article!" },
  { word: "ארעא", t: "ar'a", m: "land, ground", pos: "n", cat: "general", tip: "Same root as Hebrew ארץ, Aramaic-ified." },
  { word: "מיא", t: "maya", m: "water", pos: "n", cat: "general", tip: "Comes up constantly in purity discussions." },
  { word: "זוזי", t: "zuzei", m: "coins, money", pos: "n", cat: "general", tip: "A zuz was a real silver coin." },
  { word: "לישנא", t: "lishna", m: "version, wording", pos: "n", cat: "discourse", tip: "Sometimes two versions of a statement: lishna kama vs lishna batra." },
  { word: "ברייתא", t: "baraita", m: "external Tannaitic teaching", pos: "n", cat: "discourse", tip: "Didn't make it into the Mishnah — bonus tracks!" },
  { word: "סוגיא", t: "sugya", m: "passage, discussion unit", pos: "n", cat: "discourse", tip: "One complete discussion." },
  { word: "אשכח", t: "ashkaḥ", m: "found", pos: "v", cat: "general", tip: "Discovery! Found a source or proof." },
  { word: "אזל", t: "azal", m: "went", pos: "v", cat: "general", tip: "Hebrew הלך = Aramaic אזל." },
  { word: "אתא", t: "ata", m: "came", pos: "v", cat: "general", tip: "Hebrew בא = Aramaic אתא." },
  { word: "יתיב", t: "yativ", m: "sat", pos: "v", cat: "general", tip: "Hebrew ישב = Aramaic יתיב." },
  { word: "קאמר", t: "ka'amar", m: "is saying (present)", pos: "v", cat: "discourse", tip: "Present participle of אמר with the prefix קא-." },
  { word: "בעינן", t: "ba'inan", m: "we need / we require", pos: "v", cat: "law", tip: "The law requires this condition." },
  { word: "תרגמא", t: "targemah", m: "explained, interpreted", pos: "v", cat: "discourse", tip: "Same root as Targum. Reinterpreted a teaching." },

  // === TIER 7: Structural/discourse markers ===
  { word: "מתניתין", t: "matnitin", m: "our Mishnah", pos: "n", cat: "discourse", tip: "The Gemara referring back to the Mishnah it's discussing." },
  { word: "גמרא", t: "gemara", m: "the learning / Talmudic discussion", pos: "n", cat: "discourse", tip: "The word itself means 'learning' or 'completion.'" },
  { word: "רבנן", t: "rabbanan", m: "the Rabbis (as a group)", pos: "n", cat: "titles", tip: "The collective opinion of the Sages." },
  { word: "תנן", t: "tenan", m: "we learned (in the Mishnah)", pos: "v", cat: "discourse", tip: "References a Mishnah as evidence." },
  { word: "ותניא", t: "ve'tanya", m: "and it was taught", pos: "v", cat: "discourse", tip: "Introduces supporting baraita." },
  { word: "מנהני מילי", t: "mehani milei", m: "from where are these things derived?", pos: "phr", cat: "question", tip: "Asking for the Scriptural source of a law." },
  { word: "למאי", t: "lemai", m: "for what? / what is the practical difference?", pos: "phr", cat: "question", tip: "Asks what real-world difference an argument makes." },
  { word: "נפקא מינה", t: "nafka minah", m: "the practical difference is", pos: "phr", cat: "logic", tip: "The real-world consequence of this theoretical debate." },
];

// ─── COMMON WORD GLOSSARY (for interlinear) ─────────────────
// Quick-lookup dictionary for the most common small words
// so we don't need API calls for them
const QUICK_GLOSS = {};
SEED_VOCAB.forEach(v => { QUICK_GLOSS[v.word] = v.m; });
// Add common particles/prefixes
Object.assign(QUICK_GLOSS, {
  "ד":"that/of","ב":"in","ל":"to/for","מ":"from","כ":"like/as","ו":"and",
  "את":"(object marker)","על":"on/about","עם":"with","אם":"if","כי":"because/that",
  "מן":"from","בין":"between","אף":"even","גם":"also","שם":"there","כאן":"here",
  "לו":"to him","בו":"in it","לה":"to her","בה":"in it(f)","להם":"to them",
  "אחד":"one","שני":"two","שלשה":"three","ארבעה":"four","חמשה":"five",
  "עשרה":"ten","מאה":"hundred","אלף":"thousand",
  "רבא":"Rava","אביי":"Abaye","רבה":"Rabbah","רב":"Rav",
  "שמואל":"Shmuel","רבי":"Rabbi","רבן":"Rabban",
  "יוחנן":"Yoḥanan","לקיש":"Lakish","פפא":"Papa","הונא":"Huna",
  "נחמן":"Naḥman","יהודה":"Yehudah","שמעון":"Shimon","אלעזר":"Elazar",
  "יוסי":"Yosi","מאיר":"Meir","עקיבא":"Akiva","ישמעאל":"Yishmael",
});

// ─── BAVLI STRUCTURE ────────────────────────────────────────
const BAVLI = {
  "Seder Zeraim": { emoji: "🌾", t: ["Berakhot"] },
  "Seder Moed": { emoji: "🕯️", t: ["Shabbat","Eruvin","Pesachim","Shekalim","Yoma","Sukkah","Beitzah","Rosh Hashanah","Taanit","Megillah","Moed Katan","Chagigah"] },
  "Seder Nashim": { emoji: "💍", t: ["Yevamot","Ketubot","Nedarim","Nazir","Sotah","Gittin","Kiddushin"] },
  "Seder Nezikin": { emoji: "⚖️", t: ["Bava Kamma","Bava Metzia","Bava Batra","Sanhedrin","Makkot","Shevuot","Avodah Zarah","Horayot"] },
  "Seder Kodashim": { emoji: "🔥", t: ["Zevachim","Menachot","Chullin","Bekhorot","Arakhin","Temurah","Keritot","Meilah","Tamid"] },
  "Seder Tahorot": { emoji: "💧", t: ["Niddah"] }
};

const HEB = {"Berakhot":"ברכות","Shabbat":"שבת","Eruvin":"עירובין","Pesachim":"פסחים","Shekalim":"שקלים","Yoma":"יומא","Sukkah":"סוכה","Beitzah":"ביצה","Rosh Hashanah":"ראש השנה","Taanit":"תענית","Megillah":"מגילה","Moed Katan":"מועד קטן","Chagigah":"חגיגה","Yevamot":"יבמות","Ketubot":"כתובות","Nedarim":"נדרים","Nazir":"נזיר","Sotah":"סוטה","Gittin":"גיטין","Kiddushin":"קידושין","Bava Kamma":"בבא קמא","Bava Metzia":"בבא מציעא","Bava Batra":"בבא בתרא","Sanhedrin":"סנהדרין","Makkot":"מכות","Shevuot":"שבועות","Avodah Zarah":"עבודה זרה","Horayot":"הוריות","Zevachim":"זבחים","Menachot":"מנחות","Chullin":"חולין","Bekhorot":"בכורות","Arakhin":"ערכין","Temurah":"תמורה","Keritot":"כריתות","Meilah":"מעילה","Tamid":"תמיד","Niddah":"נידה"};

// ─── GRAMMAR: COMPREHENSIVE TALMUDIC ARAMAIC ───────────────
// 69 lessons covering every grammatical point needed to read Bavli
const GRAMMAR_SECTIONS = [
  { id: "phonology", title: "Sound & Script", emoji: "🔤" },
  { id: "nouns", title: "Nouns", emoji: "📝" },
  { id: "pronouns", title: "Pronouns", emoji: "👆" },
  { id: "prepositions", title: "Prepositions", emoji: "🔗" },
  { id: "verbs", title: "Verb System", emoji: "⚡" },
  { id: "weak", title: "Weak Verbs", emoji: "🔧" },
  { id: "particles", title: "Particles & Connectors", emoji: "🧩" },
  { id: "syntax", title: "Syntax & Clauses", emoji: "📐" },
  { id: "discourse", title: "Talmudic Forms", emoji: "🏛️" },
];

const GRAMMAR = [
  // ═══════════════ 1. PHONOLOGY & SCRIPT (5 lessons) ═══════════════
  { id:"ph-1",section:"phonology",title:"Hebrew vs. Aramaic",sub:"Spotting the Differences at a Glance",
    body:"Hebrew and Aramaic are sister languages — close enough to feel familiar, different enough to confuse you. The fastest way to tell them apart on a Talmud page: look for the definite article. Hebrew puts הַ at the beginning (הַבַּיִת). Aramaic puts א at the end (בֵּיתָא). If you see words ending in א or ין-, you're in Aramaic. If you see הַ or ים-, you're in Hebrew. The Talmud constantly switches — the Mishnah is mostly Hebrew, the Gemara mostly Aramaic. Other quick tells: ד- instead of של, words like הכא/התם instead of כאן/שם, verb plurals ending -ין.",
    examples:[["Hebrew הַמֶּלֶךְ → Aramaic מַלְכָּא","the king"],["Hebrew מְלָכִים → Aramaic מַלְכִין","kings"],["Hebrew שֶׁל → Aramaic ד-","of/that"],["Hebrew זֶה → Aramaic הַאי","this"],["Hebrew אֵיךְ → Aramaic הֵיכִי","how"],["Hebrew כָּאן/שָׁם → Aramaic הָכָא/הָתָם","here/there"]],
    quiz:[{q:"How does Aramaic say 'the'?",a:"Suffix א at the end",ch:["Suffix א at the end","Prefix ה at the start","No definite article","Prefix ד"]},{q:"Which ending signals an Aramaic plural?",a:"ין-",ch:["ין-","ים-","ות-","ן-"]},{q:"The Mishnah is mostly ___ and the Gemara mostly ___.",a:"Hebrew; Aramaic",ch:["Hebrew; Aramaic","Aramaic; Hebrew","Both Hebrew","Both Aramaic"]}]},
  { id:"ph-2",section:"phonology",title:"Consonant Shifts",sub:"Systematic Sound Changes",
    body:"Several consonants systematically shift between Hebrew and Aramaic. Most important: Hebrew שׁ → Aramaic ת (שׁור → תורא, ox; שׁלשׁה → תלתא, three). Hebrew ז → Aramaic ד (זהב → דהבא, gold). Hebrew צ → Aramaic ע or ט (ארץ → ארעא). Hebrew initial י sometimes drops or changes. Knowing these shifts is essential — much of your Hebrew vocabulary transfers to Aramaic once you spot the pattern. When you see an unfamiliar Aramaic word, try mentally reversing these shifts to find the Hebrew cognate.",
    examples:[["Heb. שׁוֹר → Aram. תּוֹרָא","ox (שׁ→ת)"],["Heb. זָהָב → Aram. דַּהֲבָא","gold (ז→ד)"],["Heb. שְׁלֹשָׁה → Aram. תְּלָתָא","three (שׁ→ת)"],["Heb. אֶרֶץ → Aram. אַרְעָא","land (צ→ע)"],["Heb. שׁמר → Aram. נטר","guard (different root)"],["Heb. צַדִּיק → Aram. זַכָּאָה","righteous"]],
    quiz:[{q:"Hebrew שׁ often shifts to which Aramaic letter?",a:"ת",ch:["ת","ש","ס","צ"]},{q:"If Hebrew זהב = gold, what is the Aramaic?",a:"דהבא",ch:["דהבא","זהבא","דהב","זהבין"]},{q:"What is the Aramaic for 'three'?",a:"תלתא",ch:["תלתא","שלשא","תלת","שלתא"]}]},
  { id:"ph-3",section:"phonology",title:"Prosthetic א",sub:"The Extra Aleph at the Start",
    body:"Aramaic often adds an א at the beginning of words where Hebrew doesn't have one, especially to break up consonant clusters or where the first root letter is weak. Hebrew יד (hand) → Aramaic אִידָא. This 'prosthetic aleph' is cosmetic — it doesn't change the root meaning. When you encounter an unfamiliar word starting with א, try stripping it off to find the root. This is especially common in Af'el and Itpe'el verb forms, where the א or אית prefix is grammatical.",
    examples:[["Heb. יַד → Aram. אִידָא","hand"],["Heb. אִישׁ → Aram. אִינָשׁ","man/person"],["שׁכח → אַשְׁכַּח","found (Af'el)"],["זל → אֵיזַל","went"],["Heb. אֶתְמוֹל → Aram. אַמוֹל","yesterday"]],
    quiz:[{q:"What is 'prosthetic aleph'?",a:"An extra א added to word beginnings",ch:["An extra א added to word beginnings","Aleph at the end","A type of vowel","A scribal error"]},{q:"Hebrew יד becomes Aramaic:",a:"אידא",ch:["אידא","ידא","ידין","אידין"]},{q:"Does the prosthetic א change the root meaning?",a:"No, it's cosmetic",ch:["No, it's cosmetic","Yes, it negates","Yes, makes definite","Yes, pluralizes"]}]},
  { id:"ph-4",section:"phonology",title:"Vowel Patterns",sub:"How Aramaic Vowels Differ from Hebrew",
    body:"Aramaic tends toward 'a' vowels (patach/qamatz) where Hebrew uses other vowels. Hebrew מֶלֶךְ (melekh) → Aramaic מַלְכָּא (malkā). Hebrew's segolate pattern (CeCeC) reshapes to CaCCa in Aramaic. Hebrew שֵׁם (shem) → Aramaic שְׁמָא (shma). The Aramaic qamatz (ā) is everywhere — in noun emphatic endings, verb forms, and participles. When reading unvocalized Talmud text, assume 'a' vowels more often than you would in Hebrew. This shift is the reason Aramaic sounds 'flatter' or more guttural than Hebrew to many ears.",
    examples:[["Heb. מֶלֶךְ → Aram. מַלְכָּא","king: e→a"],["Heb. סֵפֶר → Aram. סִפְרָא","book"],["Heb. שֵׁם → Aram. שְׁמָא","name"],["Heb. קֹדֶשׁ → Aram. קוּדְשָׁא","holy"],["Heb. דֶּרֶךְ → Aram. אוֹרְחָא","way (diff. root)"]],
    quiz:[{q:"Aramaic tends toward which vowel?",a:"a-vowels (patach/qamatz)",ch:["a-vowels (patach/qamatz)","i-vowels","o-vowels","u-vowels"]},{q:"Hebrew's CeCeC pattern in Aramaic becomes:",a:"CaCCā",ch:["CaCCā","CiCCā","CoCCā","CeCeC"]},{q:"Hebrew מלך becomes Aramaic:",a:"מלכא (malkā)",ch:["מלכא (malkā)","מלך (melekh)","מלכו","מלכי"]}]},
  { id:"ph-5",section:"phonology",title:"Reading Mixed Text",sub:"Navigating Hebrew-Aramaic Code-Switching",
    body:"A single Talmud page switches between Hebrew and Aramaic constantly. The Mishnah is in Mishnaic Hebrew. The Gemara discussion is in Aramaic. Biblical quotations revert to Biblical Hebrew. Key signals: תנן/תניא/מתני = about to quote Hebrew Mishnah/Baraita. דכתיב/שנאמר = Biblical Hebrew incoming. אמר רב X = Aramaic argument continuing. Over time this becomes automatic — your brain learns to switch languages mid-sentence just as the original rabbis did. Practice identifying the switches when reading any sugya.",
    examples:[["מַתְנִי': הַמְבִיא גֵּט...","Mishnah in Hebrew"],["גְּמָ': מְנָא הָנֵי מִילֵי?","Gemara in Aramaic"],["דִּכְתִיב: 'וְנָתַן בְּיָדָהּ'","Biblical Hebrew quote"],["אָמַר רָבָא: הָכָא בְּמַאי עָסְקִינַן","Aramaic analysis"],["תָּנוּ רַבָּנָן: הָאִישׁ מְקַדֵּשׁ","Baraita in Hebrew"]],
    quiz:[{q:"תניא signals:",a:"A Hebrew Baraita follows",ch:["A Hebrew Baraita follows","Aramaic discussion","Biblical verse","A question"]},{q:"דכתיב introduces:",a:"A Biblical Hebrew verse",ch:["A Biblical Hebrew verse","An Aramaic argument","A Mishnah","A ruling"]},{q:"אמר רבא is in:",a:"Aramaic",ch:["Aramaic","Hebrew","Biblical Hebrew","Mixed"]}]},

  // ═══════════════ 2. NOUNS (9 lessons) ═══════════════
  { id:"n-1",section:"nouns",title:"Three States of Nouns",sub:"Absolute, Construct, and Emphatic",
    body:"Every Aramaic noun appears in three forms. ABSOLUTE: bare, indefinite (מלך = a king). CONSTRUCT: before 'of' phrases (מלך מלכיא = king of kings). EMPHATIC: adds א- suffix (מלכא = the king). Critical nuance: in Talmudic Aramaic, the emphatic state has largely lost its strictly definite meaning and is the default form. ביתא doesn't always mean 'THE house' — it often just means 'house.' The absolute is rare except in fixed phrases. The construct appears mainly in set expressions and before ד. Most nouns you encounter will be emphatic.",
    examples:[["מֶלֶךְ (absolute) → a king","bare form"],["מֶלֶךְ מַלְכַיָּא (construct)","king of kings"],["מַלְכָּא (emphatic)","the king / king (default)"],["בֵּית (abs.) → בֵּי (const.) → בֵּיתָא (emph.)","house"],["גְּבַר → גְּבַר → גַּבְרָא","man"],["רֵישׁ → רֵישׁ → רֵישָׁא","head"]],
    quiz:[{q:"Which state is default in Talmudic Aramaic?",a:"Emphatic",ch:["Emphatic","Absolute","Construct","Infinitive"]},{q:"Does ביתא ALWAYS mean 'THE house'?",a:"No, emphatic often = indefinite too",ch:["No, emphatic often = indefinite too","Yes, always definite","Only in Mishnah","Only with names"]},{q:"What suffix marks the emphatic?",a:"א-",ch:["א-","ה-","ת-","ן-"]}]},
  { id:"n-2",section:"nouns",title:"Masculine Nouns",sub:"Singular and Plural Patterns",
    body:"Masculine singular emphatic ends in א- (מלכא, גברא, ביתא). Masculine plural ends in ין- (מלכין, גברין, יומין). Construct plural drops the ן: מלכי מלכיא = kings of kings. ין- is the most reliable Aramaic marker — when you see it, you're reading Aramaic. Some irregular plurals: ביתא → בתין (houses), גברא → גוברין (alternate). The pattern CaCCīn is very common: מלכין, גברין, ספרין, דינין, יומין, עלמין.",
    examples:[["מלכא → מלכין","king → kings"],["גברא → גברין","man → men"],["יומא → יומין","day → days"],["ביתא → בתין","house → houses"],["ספרא → ספרין","book → books"],["דינא → דינין","law → laws"],["עלמא → עלמין","world → worlds"]],
    quiz:[{q:"Masculine Aramaic plurals end in:",a:"ין-",ch:["ין-","ים-","ות-","ן-"]},{q:"Plural of יומא?",a:"יומין",ch:["יומין","ימים","יומות","יומי"]},{q:"In construct plural, מלכין becomes:",a:"מלכי",ch:["מלכי","מלכ","מלכא","מלכו"]}]},
  { id:"n-3",section:"nouns",title:"Feminine Nouns",sub:"Singular and Plural Patterns",
    body:"Feminine singular emphatic typically ends in תא- (מילתא, שעתא, ברייתא) or plain א- with inherent feminine gender. Feminine plural: common endings are ן-, תא-, or ות- (borrowed from Hebrew). Key patterns: מילתא → מילי (irregular), אתתא → נשי (suppletive — different root), ארעא → ארעתא. Words ending in תא- are almost always feminine. But some in plain א- are also feminine by convention (ארעא = land).",
    examples:[["מילתא → מילי","word/thing → words"],["שעתא → שעתי","hour → hours"],["ארעא → ארעתא","land → lands"],["אתתא → נשי","woman → women (suppletive)"],["ברייתא → ברייתות","baraita → baraitot"],["חיותא → חיוון","animal → animals"]],
    quiz:[{q:"The ending תא- usually marks:",a:"Feminine emphatic singular",ch:["Feminine emphatic singular","Masculine plural","Construct state","Absolute"]},{q:"Plural of מילתא?",a:"מילי",ch:["מילי","מילין","מילתין","מילתות"]},{q:"אתתא (woman) has the irregular plural:",a:"נשי",ch:["נשי","אתתין","נשים","אתתות"]}]},
  { id:"n-4",section:"nouns",title:"The ד Prefix",sub:"Aramaic's Swiss Army Knife",
    body:"ד- does four jobs: (1) POSSESSIVE: ביתא דמלכא = house OF the king. (2) RELATIVE: גברא דאמר = the man WHO said. (3) CONJUNCTION: משום דאמר = because he said. (4) CONTENT: דכתיב = THAT it is written. You will see ד- on virtually every line. Context tells you which function it's performing. It replaces Hebrew של, שׁ-, and אשר all at once. The contracted form is דְּ before consonants. Before proper names, it's often דַּ or דְּ.",
    examples:[["ביתא דמלכא","house OF the king"],["גברא דאמר","the man WHO said"],["משום דאמר רב","BECAUSE Rav said"],["דכתיב","THAT it is written"],["מילתא דרבנן","a matter OF the rabbis"],["היינו דקתני","this is WHAT it teaches"]],
    quiz:[{q:"How many functions does ד- serve?",a:"At least 3-4: of, who/that, because, content",ch:["At least 3-4: of, who/that, because, content","Just 'of'","Just 'that'","Only before verbs"]},{q:"גברא דאמר means:",a:"the man who said",ch:["the man who said","the man of speech","he said to the man","the great saying"]},{q:"דכתיב means:",a:"as it is written",ch:["as it is written","he wrote","of the writing","don't write"]}]},
  { id:"n-5",section:"nouns",title:"Numbers",sub:"Aramaic Numerals",
    body:"Aramaic numbers differ from Hebrew. Key ones: חד/חדא = one, תרי/תרתי = two, תלתא/תלת = three, ארבעא = four, חמשא = five, שיתא = six, שבעא = seven, תמניא = eight, תשעא = nine, עשרא = ten. Masculine forms tend to end in -א. Ordinals: קדמאה/קדמייתא = first, תניינא = second. בתרא = last (as in Bava Batra!). 'Hundred' = מאה, 'thousand' = אלפא. For legal contexts involving specific quantities, recognize these instantly.",
    examples:[["חד / חדא","one (m/f)"],["תרי / תרתי","two (m/f)"],["תלתא / תלת","three (m/f)"],["קדמאה / קדמייתא","first (m/f)"],["בתרא / בתרייתא","last (m/f)"],["מאה / אלפא","hundred / thousand"]],
    quiz:[{q:"'One' in Aramaic:",a:"חד (m), חדא (f)",ch:["חד (m), חדא (f)","אחד","חד only","תרי"]},{q:"בתרא means:",a:"last / latter",ch:["last / latter","first","house","gate"]},{q:"'Three' in Aramaic:",a:"תלתא / תלת",ch:["תלתא / תלת","שלשה","שלתא","תרי"]}]},
  { id:"n-6",section:"nouns",title:"Irregular Nouns",sub:"High-Frequency Exceptions",
    body:"Several common nouns have irregular forms. אב: אבוה (his father), אבוהון (their father). בר/ברא (son): plural בנין. ברתא (daughter): plural בנתא. שמא (name): plural שמהתא. פומא (mouth): פומיה (his mouth). אימא (mother): אימיה (his mother). These possessive forms (אבוה, אבוך) are used more than independent + ד constructions. Memorize the kinship terms — they appear in legal contexts everywhere.",
    examples:[["אבוה = his father","irregular possessive"],["בר/ברא → בנין","son → sons"],["ברתא → בנתא","daughter → daughters"],["שמא → שמהתא","name → names"],["פומיה = his mouth","+ suffix"],["אימיה = his mother","+ suffix"]],
    quiz:[{q:"אבוה means:",a:"his father",ch:["his father","the father","fathers","our father"]},{q:"Plural of ברא (son):",a:"בנין",ch:["בנין","ברין","בראין","ברתין"]},{q:"ברתא means:",a:"daughter",ch:["daughter","baraita","blessing","house"]}]},
  { id:"n-7",section:"nouns",title:"Verbal Nouns & Infinitives",sub:"Nouns Derived from Verbs",
    body:"Aramaic creates abstract nouns from verb roots. Agent nouns: דיינא (judge, from דין), גזלנא (robber, from גזל). Place nouns with מ-: מדרשא (study house, from דרש). Infinitives as nouns: למיכל (eating/to eat), למיעבד (doing/to do). The infinitive with ל functions as both infinitive and gerund. Abstract nouns: סהדותא (testimony), מלכותא (kingship). Many legal concepts are verbal nouns: חזקה (possession/presumption), שמירה (guarding), הנאה (benefit).",
    examples:[["דיינא (from דין)","judge"],["מדרשא (from דרש)","study house"],["למיכל (from אכל)","to eat / eating"],["למיעבד (from עבד)","to do / doing"],["סהדותא (from סהד)","testimony"],["גזלנא (from גזל)","robber"]],
    quiz:[{q:"דיינא means:",a:"judge (from דין)",ch:["judge (from דין)","law","judgment","court"]},{q:"ל before an infinitive means:",a:"to (do something)",ch:["to (do something)","not","the","from"]},{q:"מדרשא is:",a:"study house (place noun)",ch:["study house (place noun)","agent noun","abstract noun","diminutive"]}]},
  { id:"n-8",section:"nouns",title:"בי Compounds & Characterization",sub:"House-of and Son-of Patterns",
    body:"The construct בי + noun creates locations: בי מדרשא = academy, בי דינא = court, בי כנישתא = synagogue. These בי forms are everywhere. The pattern בר/בת + noun characterizes: בר דעת = person of understanding, בר מזלא = lucky person, בר מצוה = obligated person, בר סמכא = authoritative person, בת קול = heavenly voice (lit. daughter of a voice). These aren't literal — they describe qualities or associations. Learn them as idioms.",
    examples:[["בי מדרשא","academy (house of study)"],["בי דינא","court"],["בי כנישתא","synagogue"],["בר דעת","person of understanding"],["בר מזלא","lucky person"],["בת קול","heavenly voice"]],
    quiz:[{q:"בי מדרשא means:",a:"academy / house of study",ch:["academy / house of study","about study","without study","for study"]},{q:"בר דעת literally means:",a:"son of understanding",ch:["son of understanding","great wisdom","no knowledge","teacher"]},{q:"בי + noun creates:",a:"location nouns",ch:["location nouns","plural nouns","verb forms","negations"]}]},
  { id:"n-9",section:"nouns",title:"Legal Noun Pairs",sub:"The Paired Concepts of Halakhic Analysis",
    body:"Talmudic argument is built on distinctions. Memorize these: חייב/פטור = liable/exempt. מותר/אסור = permitted/forbidden. טמא/טהור = impure/pure. כשר/פסול = valid/invalid. מדאורייתא/מדרבנן = Biblical/Rabbinic law. לכתחילה/בדיעבד = ideally/after the fact. גברא/חפצא = person-focused/object-focused legal analysis. איסורא/ממונא = ritual matters/monetary matters. These pairs form the backbone of legal reasoning — knowing them lets you follow the structure of any halakhic argument.",
    examples:[["חייב / פטור","liable / exempt"],["מותר / אסור","permitted / forbidden"],["מדאורייתא / מדרבנן","Biblical / Rabbinic"],["לכתחילה / בדיעבד","ideally / after the fact"],["גברא / חפצא","person / object focus"],["איסורא / ממונא","ritual / monetary"]],
    quiz:[{q:"מדאורייתא means:",a:"from the Torah (Biblical law)",ch:["from the Torah (Biblical law)","from the Rabbis","from the land","from today"]},{q:"Opposite of לכתחילה:",a:"בדיעבד",ch:["בדיעבד","לכתחילה","מותר","אסור"]},{q:"איסורא vs ממונא distinguishes:",a:"ritual vs monetary law",ch:["ritual vs monetary law","permitted vs forbidden","pure vs impure","Biblical vs Rabbinic"]}]},

  // ═══════════════ 3. PRONOUNS (6 lessons) ═══════════════
  { id:"pr-1",section:"pronouns",title:"Independent Pronouns",sub:"I, You, He, She, We, They",
    body:"Aramaic independent pronouns: אנא = I, אנת = you (m.s.), את = you (f.s.), הוא = he, היא = she, אנן = we, אתון = you (pl.), אינהו/הנהו = they. These appear less than you'd expect because Aramaic relies on verb conjugation and suffixes. You see them mainly for emphasis ('HE said, not someone else') or in equational sentences: הוא דאמר = he is the one who said. The 3rd person forms הוא/היא also function as copulas: X הוא = X IS (the case).",
    examples:[["אֲנָא = I","1st sing."],["אַנְתְּ = you (m.s.)","2nd m.s."],["הוּא / הִיא = he/she","same as Hebrew"],["אֲנַן = we","1st pl."],["אִינְהוּ = they","3rd pl."],["הוּא דְּאָמַר = he is the one who said","emphatic"]],
    quiz:[{q:"'I' in Aramaic:",a:"אנא",ch:["אנא","אני","אנן","אנת"]},{q:"אנן means:",a:"we",ch:["we","I","they","you (pl.)"]},{q:"Independent pronouns are mainly used for:",a:"emphasis or equational sentences",ch:["emphasis or equational sentences","always as subjects","only in questions","only in negation"]}]},
  { id:"pr-2",section:"pronouns",title:"Pronoun Suffixes on Nouns",sub:"My, Your, His, Her, Our, Their",
    body:"Aramaic attaches possessive suffixes directly to nouns. The 3rd masculine -יה is by far the most common: ביתיה (his house), שמיה (his name). Full paradigm on ביתא: ביתי (my), ביתך (your m.), ביתיך (your f.), ביתיה (his), ביתה (her), ביתן/ביתנא (our), ביתכון (your pl.), ביתהון (their). Suffixes attach to the construct form, not emphatic. Memorize: -י, -ך, -יה, -ה, -ן/-נא, -כון, -הון.",
    examples:[["ביתיה = his house","-יה (3ms) — most common"],["שמיה = his name","-יה on שמא"],["ביתך = your (m) house","-ך (2ms)"],["ביתהון = their house","-הון (3pl)"],["ביתן = our house","-ן (1pl)"],["ידיה = his hand","from ידא"]],
    quiz:[{q:"Most common pronoun suffix:",a:"-יה (his)",ch:["-יה (his)","-י (my)","-הון (their)","-ך (your)"]},{q:"ביתהון means:",a:"their house",ch:["their house","his houses","our house","your house"]},{q:"Suffixes attach to which form?",a:"Construct (not emphatic)",ch:["Construct (not emphatic)","Emphatic","Absolute","Any"]}]},
  { id:"pr-3",section:"pronouns",title:"Pronoun Suffixes on Verbs & Preps",sub:"He Told HIM, From THEM, To US",
    body:"The most common pattern in Talmud is ל + suffix for indirect objects: ליה (to him), לה (to her), להו (to them), לן (to us). אמר ליה = he said to him — appears hundreds of times. Direct verb suffixes also exist: חזייה = he saw HIM, שמעינהו = he heard THEM. Prepositions + suffixes: מיניה (from him), ביה (in it), עלויה (upon him), בהדיה (with him), קמיה (before him), בתריה (after him). Memorize ליה, מיניה, עלויה — they're on almost every page.",
    examples:[["ליה = to him","ל + יה"],["להו = to them","ל + הו"],["אמר ליה = he said to him","standard formula"],["מיניה = from him","מן + יה"],["עלויה = upon him","על + suffix"],["קמיה = before him","קמי + suffix"]],
    quiz:[{q:"אמר ליה means:",a:"he said to him",ch:["he said to him","he said it","his saying","they said"]},{q:"להו is the suffix for:",a:"to them",ch:["to them","to him","to her","to us"]},{q:"מיניה means:",a:"from him",ch:["from him","to him","with him","about him"]}]},
  { id:"pr-4",section:"pronouns",title:"Demonstrative Pronouns",sub:"This, That, These, Those",
    body:"'This': האי (m.), הדא/הא (f.) — האי is extremely common. 'That': ההוא (m.), ההיא (f.) — used in narrative. 'These': הני/הנך. 'Those': הנהו. Key idioms: הני מילי = 'these matters' = 'this applies when...' ההוא גברא = 'that man' — introduces stories. הא multifunctions: 'this,' 'behold,' or 'but' depending on context. Learn האי and הני first — they dominate everyday usage.",
    examples:[["האי = this (m.)","most common demonstrative"],["ההוא גברא = that man","narrative introduction"],["ההיא איתתא = that woman","feminine"],["הני מילי = these matters","= 'this applies when...'"],["הנהו = those (people)","introduces narratives"],["הא = this / behold / but","context-dependent"]],
    quiz:[{q:"האי means:",a:"this (masculine)",ch:["this (masculine)","that","these","those"]},{q:"הני מילי means:",a:"these matters / this applies when",ch:["these matters / this applies when","those words","my things","new matters"]},{q:"ההוא introduces:",a:"a specific person/case in narrative",ch:["a specific person/case in narrative","a question","a refutation","a quote"]}]},
  { id:"pr-5",section:"pronouns",title:"Interrogative Pronouns",sub:"Who? What? Which?",
    body:"מאי = what? (most common question in the Talmud). מאן = who? היכי = how? אמאי = why? (א + מאי). היכא = where? אימתי = when? מנא = from where/what source? כמה = how much? הי מינייהו = which of them? Set phrases: מאי טעמא = what is the reason? מנא הני מילי = from where is this derived? מאי קמ״ל = what is it teaching us? למאי = for what purpose?",
    examples:[["מאי = what?","most common question"],["מאן = who?","identifies people"],["היכי = how?","mechanism"],["אמאי = why?","reason"],["מנא הני מילי = from where derived?","set phrase"],["מאי טעמא = what is the reason?","set phrase"]],
    quiz:[{q:"מאי means:",a:"what?",ch:["what?","who?","where?","when?"]},{q:"אמאי is:",a:"why? (א + מאי)",ch:["why? (א + מאי)","what?","who?","how?"]},{q:"מנא הני מילי asks:",a:"what is the scriptural source?",ch:["what is the scriptural source?","what does this mean?","who said this?","why this rule?"]}]},
  { id:"pr-6",section:"pronouns",title:"Relative & Reflexive",sub:"Who/Which/That and Self",
    body:"The relative pronoun is ד-. It covers 'who, which, that, where, when': גברא דאזל = the man WHO went. ביתא דחזית = the house THAT you saw. אתרא דיתבי = the place WHERE they sit. כל דאמר = whoever says. For reflexive: נפשיה = himself (lit. his soul). קטל נפשיה = killed himself. עביד לנפשיה = did for himself. The Itpe'el verb stem also carries reflexive meaning.",
    examples:[["גברא דאזל","man who went"],["מילתא דאמרן","thing we said"],["אתרא דיתבי","place where they sit"],["קטל נפשיה","killed himself"],["כל דאמר","whoever says"],["עביד לנפשיה","did for himself"]],
    quiz:[{q:"Aramaic relative pronoun:",a:"ד-",ch:["ד-","ש-","אשר","מי"]},{q:"קטל נפשיה means:",a:"he killed himself",ch:["he killed himself","he killed his soul","his soul died","he was killed"]},{q:"כל דאמר means:",a:"whoever says",ch:["whoever says","all speech","everything said","don't say"]}]},

  // ═══════════════ 4. PREPOSITIONS (6 lessons) ═══════════════
  { id:"pp-1",section:"prepositions",title:"Prefix Prepositions",sub:"ב, ל, מ, כ",
    body:"Like Hebrew, Aramaic has single-letter prefix prepositions: ב (in/with), ל (to/for), מ (from), כ (like/as). These attach directly: בביתא = in the house, למלכא = to the king, מדינא = from judgment. The ל prefix is especially important: it marks dative (to) and is used in the jussive construction (ליעביד = he should do). Before suffixes: ליה = to him, ביה = in it, מיניה = from him.",
    examples:[["בביתא = in the house","ב + ביתא"],["למלכא = to the king","ל + מלכא"],["מדינא = from the law","מ + דינא"],["כמלכא = like a king","כ + מלכא"],["ליה = to him","ל + suffix"],["ביה = in it","ב + suffix"]],
    quiz:[{q:"ב as prefix means:",a:"in / with",ch:["in / with","to","from","like"]},{q:"בביתא means:",a:"in the house",ch:["in the house","the house","to the house","from the house"]},{q:"ל + suffix functions as:",a:"indirect object marker (to/for)",ch:["indirect object marker (to/for)","from","in","not"]}]},
  { id:"pp-2",section:"prepositions",title:"Independent Prepositions",sub:"על, עם, בין, מן, קמי, בתר",
    body:"Beyond prefixes: על = on/about, עם = with, בין = between, מן = from (full form of מ). Talmud-specific: קמי = before/in the presence of (אמר קמיה דרב = he said before Rav). בתר = after. לגבי = next to/regarding. With suffixes: קמיה (before him), בתריה (after him), עלויה (upon him), מיניה (from him), בהדיה (with him). Many take ד before a noun: בתר דאזל = after he went.",
    examples:[["קמי רב = before Rav","in his presence"],["קמיה = before him","+ suffix"],["בתר דאזל = after he went","temporal"],["בתריה = after him","+ suffix"],["עלויה = upon/about him","+ suffix"],["בהדיה = with him","+ suffix"]],
    quiz:[{q:"קמיה means:",a:"before him / in his presence",ch:["before him / in his presence","after him","about him","with him"]},{q:"בתר דאזל means:",a:"after he went",ch:["after he went","he went behind","before going","without going"]},{q:"מיניה means:",a:"from him",ch:["from him","to him","with him","about him"]}]},
  { id:"pp-3",section:"prepositions",title:"Complete Suffix Paradigms",sub:"Every Preposition + Every Person",
    body:"Using ל: לי, לך, ליה, לה, לן, לכו, להו. Using מן: מיני, מינך, מיניה, מינה, מינן, מינייכו, מינהון. Using ב: בי, בך, ביה, בה, בן, בכו, בהו. Using על: עלי, עלך, עילויה, עלה, עלן, עלייכו, עלייהו. Memorize ליה, מיניה, עלויה — they appear on almost every page. The 3rd person plural forms: להו, מינהון, בהו, עלייהו. Once you know these paradigms, pronouns stop being mysterious.",
    examples:[["ליה / לה / להו","to him / her / them"],["מיניה / מינה / מינהון","from him / her / them"],["ביה / בה / בהו","in him / her / them"],["עלויה / עלה / עלייהו","upon him / her / them"],["לי / לן","to me / to us"],["מינך / מינייכו","from you (s.) / from you (pl.)"]],
    quiz:[{q:"מיניה means:",a:"from him",ch:["from him","to him","in him","on him"]},{q:"עלויה means:",a:"upon him / concerning him",ch:["upon him / concerning him","from him","to him","in him"]},{q:"להו means:",a:"to them",ch:["to them","to him","to her","to us"]}]},
  { id:"pp-4",section:"prepositions",title:"Talmudic Prepositional Idioms",sub:"Fixed Phrases You Must Know",
    body:"Many Talmudic terms are preposition + noun combinations. במאי עסקינן = what are we dealing with? לענין מאי = regarding what? בהדי הדדי = together. כולהו = all of them. חד מינייהו = one of them. ליכא למימר = one cannot say. בדוכתא = in its place. מדעתא = intentionally. בעל כרחיה = against his will. Learn these as fixed units rather than parsing each word.",
    examples:[["במאי עסקינן","what is the case?"],["בהדי הדדי","together"],["כולהו","all of them"],["חד מינייהו","one of them"],["ליכא למימר","one cannot say"],["בעל כרחיה","against his will"]],
    quiz:[{q:"במאי עסקינן means:",a:"what is the case?",ch:["what is the case?","what did he say?","where is the proof?","who is speaking?"]},{q:"כולהו means:",a:"all of them",ch:["all of them","one of them","which of them","none of them"]},{q:"בהדי הדדי means:",a:"together / simultaneously",ch:["together / simultaneously","with difficulty","against each other","one by one"]}]},
  { id:"pp-5",section:"prepositions",title:"Directional & Textual Position",sub:"Above, Below, Inside, Outside",
    body:"Spatial prepositions: לעילא = above, לתתא = below, לברא/אבראי = outside, לגו/לגואי = inside. Crucially, these are textual metaphors: לקמן = 'below' = later in the text. לעיל = 'above' = earlier in the text. לעיל מיניה = above it (earlier passage). Temporal: מעיקרא = originally/at first. השתא = now (in the argument). מיכאן ואילך = from here onward. These spatial metaphors for textual position are unique to Talmudic discourse.",
    examples:[["לעיל = above (earlier in text)","textual position"],["לקמן = below (later in text)","textual position"],["מעיקרא = originally","temporal"],["השתא = now","current point"],["לברא = outside","spatial"],["מיכאן ואילך = from here onward","boundary"]],
    quiz:[{q:"לקמן in Talmudic context:",a:"later in the text",ch:["later in the text","before them","outside","above"]},{q:"מעיקרא means:",a:"originally / at first",ch:["originally / at first","from the root","essentially","mainly"]},{q:"השתא means:",a:"now (in the argument)",ch:["now (in the argument)","therefore","however","thus"]}]},
  { id:"pp-6",section:"prepositions",title:"Expressing Possession",sub:"Three Ways: ד, ל, Suffixes",
    body:"Three ways to say 'belongs to': (1) ד: ביתא דראובן = Reuven's house. (2) ל + dative: אית ליה ביתא = he has a house (there-is to-him a-house). (3) Suffix: ביתיה = his house. Key phrases: אית ליה = he has. לית ליה = he doesn't have. דידיה = HIS (emphatic). דידן = OURS (emphatic — 'our position'). Aramaic has no verb 'to have' — it uses the existential construction (אית + ל) instead.",
    examples:[["ביתא דראובן","Reuven's house (ד)"],["אית ליה ביתא","he has a house (ל)"],["לית ליה","he doesn't have"],["ביתיה","his house (suffix)"],["דידיה","his (emphatic)"],["דידן","ours (emphatic)"]],
    quiz:[{q:"אית ליה means:",a:"he has",ch:["he has","there is","he said","he found"]},{q:"'He doesn't have':",a:"לית ליה",ch:["לית ליה","לא ליה","אין לו","בלי ליה"]},{q:"דידיה means:",a:"his (emphatic possessive)",ch:["his (emphatic possessive)","his name","his opinion","this one"]}]},

  // ═══════════════ 5. VERB SYSTEM (12 lessons) ═══════════════
  { id:"v-1",section:"verbs",title:"Overview of the 7 Stems",sub:"The Aramaic Binyanim",
    body:"Aramaic has 7 verb stems: PE'AL (basic, like Qal), PA'EL (intensive, like Pi'el — doubled middle letter), AF'EL (causative, like Hif'il — א prefix), ITPE'EL (passive/reflexive of Pe'al, like Nif'al), ITPA'AL (reflexive of Pa'el, like Hitpa'el), ITTAF'AL (passive of Af'el, like Huf'al — rare), SHAFEL (uniquely Aramaic causative, שׁ prefix). Pe'al and Itpe'el are by far the most common in the Talmud. Af'el is frequent. Pa'el and Shafel appear in specific verbs.",
    examples:[["Pe'al: כתב = wrote","basic active"],["Pa'el: גלּי = revealed","intensive"],["Af'el: אפיק = brought out","causative"],["Itpe'el: איתמר = was said","passive"],["Itpa'al: אשתמש = used","reflexive of Pa'el"],["Shafel: שעבד = enslaved","Aramaic causative"]],
    quiz:[{q:"How many verb stems?",a:"7",ch:["7","5","3","10"]},{q:"Most common stem in Talmud:",a:"Pe'al",ch:["Pe'al","Pa'el","Af'el","Shafel"]},{q:"Af'el parallels Hebrew:",a:"Hif'il",ch:["Hif'il","Pi'el","Nif'al","Qal"]}]},
  { id:"v-2",section:"verbs",title:"Pe'al Perfect",sub:"Past Tense: He Said, He Went, He Found",
    body:"Pe'al perfect conjugation: כתב (he wrote), כתבת (you m./I wrote), כתבנא (I wrote — alternate), כתבה (she wrote), כתבו (they wrote), כתבתון (you pl. wrote). Key difference from Hebrew: 1st person can end in -ת or -נא. 3rd plural ends in -ו. In Talmud, 3rd singular dominates because the Gemara narrates what rabbis did: אמר (he said), אזל (went), אשכח (found), אותיב (objected), אוקים (established).",
    examples:[["כתב = he wrote","3ms"],["כתבנא = I wrote","1s with -נא"],["כתבו = they wrote","3pl"],["אמר = he said","extremely common"],["אזל = he went","common"],["אשכח = he found","common"]],
    quiz:[{q:"1st person Pe'al can end in:",a:"-ת or -נא",ch:["-ת or -נא","-תי","-ני","-ית"]},{q:"כתבו means:",a:"they wrote",ch:["they wrote","he wrote","you wrote","she wrote"]},{q:"Which person dominates Talmudic narrative?",a:"3rd singular",ch:["3rd singular","1st person","2nd person","3rd plural"]}]},
  { id:"v-3",section:"verbs",title:"Pe'al Participle",sub:"The Tense That Runs the Gemara",
    body:"The participle is arguably the most important form. The Gemara uses present tense constantly. Active: אזיל (goes), יתיב (sits), אמרי (they say), קאי (stands). Prefix קא- marks ongoing action: קאמר = is saying, קא חזינן = we see right now. Passive participle: כתיב = is written (extremely common — introduces verse quotations). Pattern: CāCiC/CāCēC (m.s.), add -א (f.s.), add -ין (m.pl.). Without קא, the participle is timeless/gnomic.",
    examples:[["אזיל = going/goes","active ms"],["יתיב = sitting/sits","active ms"],["אמרי = they say","active mpl"],["קאמר = is currently saying","קא + participle"],["כתיב = is written","passive — very common"],["שרי = is permitted","active of שרא"]],
    quiz:[{q:"קא- indicates:",a:"ongoing/present action",ch:["ongoing/present action","past","future","negation"]},{q:"כתיב as passive participle:",a:"is written",ch:["is written","he wrote","writing","will write"]},{q:"The Gemara primarily uses:",a:"participle (present tense)",ch:["participle (present)","perfect (past)","imperfect (future)","imperative"]}]},
  { id:"v-4",section:"verbs",title:"Pe'al Imperfect",sub:"Future, Subjunctive, and Jussive",
    body:"The imperfect (prefix conjugation): יכתוב (he will write), תכתוב (she/you will write), אכתוב (I will), נכתוב (we will). In Talmud, imperfect mainly appears in: ל + imperfect = jussive (should/let): ליעביד = he should do, לימא = shall we say. Hypotheticals: אי הוה אמר = if he were to say. Purpose: כדי שלא = so that not. Negated jussive: לא ליעביד = he should not do. The imperfect is less common than participle or perfect.",
    examples:[["ליעביד = he should do","ל + imperfect"],["לימא = shall we say","ל + 1cp imperfect"],["לא ליעביד = should not do","negated jussive"],["תיבעי = it will be asked","in תיקו"],["נימא = we should say","alternate 1cp"],["ליהוי = should be","jussive of הוה"]],
    quiz:[{q:"ל + imperfect expresses:",a:"should / let him (jussive)",ch:["should / let him (jussive)","not","past","possession"]},{q:"לימא means:",a:"shall we say / let us say",ch:["shall we say","he didn't say","they say","don't say"]},{q:"Imperfect mainly appears in:",a:"jussive and hypotheticals",ch:["jussive and hypotheticals","main narrative","quotations","greetings"]}]},
  { id:"v-5",section:"verbs",title:"Infinitive & Imperative",sub:"To Do / Do!",
    body:"Infinitive: ל + מ/מי + root: למכתב (to write), למימר (to say), למיעבד (to do), למיכל (to eat). Different from Hebrew's simpler לכתוב. When you see ל + מ, you're looking at an infinitive. Imperative: כתוב (write!), זיל (go!), תא (come!), אימא (say!). Key Talmudic imperatives: תא שמע (come and hear = introducing proof), פוק (go out — as in 'derive it'), אימא (say — propose). The infinitive after בעי: בעי למימר = he wants to say.",
    examples:[["למכתב = to write","ל + מ + root"],["למימר = to say","infinitive"],["למיעבד = to do","infinitive"],["זיל = go!","imperative"],["תא שמע = come and hear","discourse imperative"],["אימא = say!","propose/suggest"]],
    quiz:[{q:"Aramaic infinitive pattern:",a:"ל + מ/מי + root",ch:["ל + מ/מי + root","ל + root","ה + root","just root"]},{q:"למימר means:",a:"to say",ch:["to say","he said","saying","don't say"]},{q:"תא שמע literally:",a:"come and hear",ch:["come and hear","we learned","it was taught","listen well"]}]},
  { id:"v-6",section:"verbs",title:"Pa'el Stem",sub:"Intensive and Factitive",
    body:"Pa'el doubles the middle root letter (like Hebrew Pi'el). It intensifies or makes factitive (causing a state). גלּי = revealed, שלּים = completed, צלּי = prayed, קבּיל = received, פרּיש = explained, סבּיר = held an opinion. Participle: מגלּי, מקבּיל, מפרּיש. Pa'el is less common than Pe'al in the Talmud but appears in key verbs. סביר ליה = 'he holds the opinion' is one of the most important Pa'el expressions.",
    examples:[["גלּי = he revealed","Pa'el"],["שלּים = he completed","Pa'el"],["צלּי = he prayed","Pa'el"],["סבּיר ליה = he holds the opinion","key expression"],["קבּיל = received","Pa'el"],["פרּיש = explained","Pa'el"]],
    quiz:[{q:"Pa'el is characterized by:",a:"doubled middle letter",ch:["doubled middle letter","א prefix","ת prefix","ה prefix"]},{q:"Pa'el = Hebrew:",a:"Pi'el",ch:["Pi'el","Qal","Hif'il","Nif'al"]},{q:"סביר ליה means:",a:"he holds the opinion",ch:["he holds the opinion","he broke it","he heard it","he forgot"]}]},
  { id:"v-7",section:"verbs",title:"Af'el Stem",sub:"Causative — Making Things Happen",
    body:"Af'el adds א- prefix and means 'CAUSE to do X.' נפק → אפיק (brought out), עאל → אעיל (brought in), קום → אוקים (established), סלק → אסיק (concluded). Parallels Hebrew Hif'il. In Talmudic discourse: אוקים = 'established the interpretation' — extremely common. אפיק = 'derived a law.' אסיק = 'concluded.' Participle: מפיק, מוקים. These Af'el forms are argumentative tools, not just verbs of physical action.",
    examples:[["אפיק = brought out / derived","Af'el of נפק"],["אעיל = brought in","Af'el of עאל"],["אוקים = established","Af'el of קום"],["אסיק = concluded","Af'el of סלק"],["אשכח = found","Af'el"],["אוקימנא = we established","+ 1pl suffix"]],
    quiz:[{q:"אוקימנא means:",a:"we established (the interpretation)",ch:["we established","we stood","we asked","we refused"]},{q:"Af'el marker:",a:"א prefix",ch:["א prefix","doubled middle","ת prefix","ה prefix"]},{q:"Af'el = Hebrew:",a:"Hif'il",ch:["Hif'il","Pi'el","Hitpa'el","Pu'al"]}]},
  { id:"v-8",section:"verbs",title:"Itpe'el Stem",sub:"Passive/Reflexive of Pe'al",
    body:"Itpe'el adds אית- prefix to make Pe'al passive or reflexive. אמר → איתמר (it was said). עבד → איתעביד (it was done). שכח → אישתכח (it was found). ידע → איתידע (it became known). In the Talmud, איתמר is structural: it opens disputes ('It was stated: X says A, Y says B'). אישתכח = 'it turned out.' These forms narrate what happened to ideas, not just people. Listen for -it- or -isht- inside the verb.",
    examples:[["איתמר = it was said","opens disputes"],["איתעביד = it was done","passive"],["אישתכח = it was found","passive"],["איתיהיב = it was given","passive"],["איתידע = became known","reflexive"],["אצטריך = it was needed","Itpe'el — very common"]],
    quiz:[{q:"איתמר signals:",a:"a dispute is being introduced",ch:["a dispute is introduced","verse quoted","question asked","agreement"]},{q:"Itpe'el prefix:",a:"אית- / אישת-",ch:["אית- / אישת-","א-","ה-","מ-"]},{q:"אישתכח means:",a:"it was found / turned out",ch:["it was found","he forgot","they searched","it was lost"]}]},
  { id:"v-9",section:"verbs",title:"Itpa'al, Ittaf'al, Shafel",sub:"The Remaining Three Stems",
    body:"ITPA'AL = reflexive/passive of Pa'el: אשתמש (he used), אתחזי (it appeared), אצטריך (it was needed — very common!). ITTAF'AL = passive of Af'el: extremely rare, usually replaced by Itpe'el. SHAFEL uses שׁ- prefix: שעבד (enslaved), שבח (praised). Its reflexive: אשתעבד (became obligated). Practical rule: if you see אית-/אישת- + a Pa'el pattern, it's Itpa'al. Shafel matters mainly for שעבד/שעבוד (obligation/lien) in legal contexts.",
    examples:[["אשתמש = he used","Itpa'al"],["אתחזי = it appeared","Itpa'al"],["אצטריך = it was needed","Itpa'al — very common"],["שעבד = enslaved/obligated","Shafel"],["שעבוד = obligation/lien","noun from Shafel"],["אשתעבד = became obligated","reflexive Shafel"]],
    quiz:[{q:"אצטריך means:",a:"it was needed / necessary",ch:["it was needed","he required","they needed","not needed"]},{q:"Shafel prefix:",a:"שׁ-",ch:["שׁ-","א-","ה-","ת-"]},{q:"שעבד means:",a:"enslaved / obligated",ch:["enslaved / obligated","worked","served","freed"]}]},
  { id:"v-10",section:"verbs",title:"Irregular Verbs",sub:"הוה, אית, לית, אתא, יהב",
    body:"These appear hundreds of times and follow no regular pattern. הוה = was (past of 'to be'). No present copula. Future/jussive: ליהוי. אית = there is. לית = there is not. אתא = came (root אתי, not את). יהב = gave (imperfect: ליתיב — irregular). נפק = went out (imperfect: ייפוק). חזא/חזי = saw/sees. Memorize these as whole paradigms — trying to derive them from rules will confuse you.",
    examples:[["הוה = was","past 'to be'"],["ליהוי = should be","jussive"],["אית = there is","existential"],["לית = there is not","negated"],["אתא = came","root אתי"],["יהב = gave","imperfect: ליתיב"]],
    quiz:[{q:"'He was' in Aramaic:",a:"הוה",ch:["הוה","היה","הוא","הואי"]},{q:"אית means:",a:"there is / exists",ch:["there is","not","he came","he saw"]},{q:"Negation of אית:",a:"לית",ch:["לית","לא אית","אין","לאו"]}]},
  { id:"v-11",section:"verbs",title:"הוה + Participle",sub:"Past Progressive & Habitual Past",
    body:"הוה + participle = past progressive or habitual: הוה אזיל = was going / used to go. הוה יתיב = was sitting. הוה אמר = used to say. This construction is essential for Talmudic narrative: רבא הוה יתיב קמיה דרב נחמן = Rava was sitting before R. Naḥman. Plural: הוו יתבי = they were sitting. Negated: לא הוה ידע = he didn't know (at that time). Without הוה, participle alone = present. With הוה = past.",
    examples:[["הוה אזיל = was going","past progressive"],["הוה יתיב = was sitting","past progressive"],["הוה אמר = used to say","habitual"],["הוו יתבי = they were sitting","plural"],["לא הוה ידע = didn't know","negated"],["הוה קא מיבעיא ליה","complex: it was being asked of him"]],
    quiz:[{q:"הוה + participle =",a:"past progressive / habitual past",ch:["past progressive / habitual","future","imperative","present"]},{q:"הוה יתיב means:",a:"he was sitting",ch:["he was sitting","he sits","he will sit","sit!"]},{q:"Without הוה, participle alone is:",a:"present tense",ch:["present","past","future","imperative"]}]},
  { id:"v-12",section:"verbs",title:"Participle + Object Suffixes",sub:"He Sees HIM, They Know IT",
    body:"Active participles can take direct object suffixes: חזי ליה = he sees him, ידעי ליה = they know him, בעי ליה = he wants/asks him. The construction is usually participle + ל + suffix (indirect), not direct suffix on the participle. But some forms exist with direct suffixes: חזינן = we see (participle + 1pl suffix merged). ידעינן = we know. שמעינן = we hear. These 1st-plural forms (ending -ינן) are extremely common: 'we see,' 'we know,' 'we hear' — the Gemara speaking as a collective voice.",
    examples:[["חזינן = we see","ptcp + 1pl — very common"],["ידעינן = we know","ptcp + 1pl"],["שמעינן = we hear","ptcp + 1pl"],["בעינן = we require","ptcp + 1pl"],["חזי ליה = he sees him","ptcp + ל + suffix"],["ידע ליה = he knows him","ptcp + ל + suffix"]],
    quiz:[{q:"חזינן means:",a:"we see",ch:["we see","he sees","they saw","see!"]},{q:"The ending -ינן marks:",a:"1st person plural participle",ch:["1st person plural participle","3rd person","past tense","feminine"]},{q:"The Gemara uses -ינן forms to:",a:"speak as a collective voice ('we')",ch:["speak as collective 'we'","quote individuals","ask questions","tell stories"]}]},

  // ═══════════════ 6. WEAK VERBS (8 lessons) ═══════════════
  { id:"wk-1",section:"weak",title:"What Are Weak Verbs?",sub:"Why Some Verbs Behave Strangely",
    body:"Weak verbs have a root letter that drops, changes, or assimilates. The weak letters: נ (initial-nun = פ״נ), י/ו (middle = ע״ו/ע״י, or initial = פ״י), ה/א (final = ל״ה/ל״א). Why this matters: these verbs look different from expected. נפל should be ינפול in imperfect — but it's ייפול (nun drops). קום should be *קוים — but it's קם (vav absorbs). If you don't know weak-verb rules, you won't recognize common forms. These are the most frequent verbs in the Talmud.",
    examples:[["נפל → ייפול","initial-nun drops"],["קום → קאי/קם","hollow: ו absorbed"],["חזי → חזא","final-yod changes"],["אתא → אתי","initial-aleph weak"],["הוה → ליהוי","final-he weak"],["יהב → ליתיב","multiple irregularities"]],
    quiz:[{q:"A 'weak' root letter:",a:"drops or changes in some forms",ch:["drops or changes in some forms","is always silent","doesn't exist","only appears in plural"]},{q:"The weak letters:",a:"נ, י, ו, ה, א",ch:["נ, י, ו, ה, א","ב, כ, פ","ד, ט, ת","ג, ז, ק"]},{q:"פ״נ means:",a:"first root letter is נ",ch:["first root letter is נ","last is נ","no נ","double נ"]}]},
  { id:"wk-2",section:"weak",title:"Initial-Nun (פ״נ)",sub:"נפק, נפל, נחת, נטר",
    body:"The initial נ assimilates (disappears) in imperfect and imperative. נפק: imperfect ייפוק, imperative פוק. נפל: imperfect ייפול, imperative פול. נחת: imperfect ייחות. נטר: imperfect ייטור. The pattern: initial נ vanishes, next letter may get dagesh. In Af'el: assimilation gives אפיק (from נפק). This is one of the most common weak patterns — נפק, נפל, נחת, נטר, נסיב all follow it.",
    examples:[["נפק → ייפוק / פוק!","went out → will go out / go!"],["נפל → ייפול","fell → will fall"],["נחת → ייחות","descended → will descend"],["Af'el: נפק → אפיק","nun assimilates in causative"],["נסיב → ייסוב","took → will take"],["נטר → ייטור","guarded → will guard"]],
    quiz:[{q:"In פ״נ verbs, the נ:",a:"assimilates in imperfect",ch:["assimilates in imperfect","doubles","moves to end","becomes ת"]},{q:"Imperfect of נפק:",a:"ייפוק",ch:["ייפוק","ינפוק","ינפיק","יפוק"]},{q:"אפיק comes from:",a:"Af'el of נפק",ch:["Af'el of נפק","Pe'al of אפק","Pa'el of פקק","root אפק"]}]},
  { id:"wk-3",section:"weak",title:"Hollow Verbs (ע״ו/ע״י)",sub:"קום, שים, דין",
    body:"Middle ו or י contracts or disappears. קום: perfect = קם, participle = קאי/קאים, Af'el = אוקים. שים: perfect = שם. דין: perfect = דן, participle = דאין. The middle vowel absorbs the weak letter. קאי is one of the most common words in the Gemara — it means 'stands,' used for 'the question stands,' 'it refers to,' 'it is talking about.' Af'el of hollow verbs: אוקים (established), אותיב (seated/objected).",
    examples:[["קם = he stood","ו absorbed"],["קאי = stands / refers to","extremely common"],["דן = he judged","י absorbed"],["שם = he placed","י absorbed"],["אוקים = established","Af'el of קום"],["אותיב = seated / objected","Af'el — dual meaning!"]],
    quiz:[{q:"In hollow verbs, middle ו/י:",a:"is absorbed into a vowel",ch:["is absorbed into a vowel","doubles","moves to start","stays"]},{q:"קאי means:",a:"stands / refers to",ch:["stands / refers to","he stood up","stand!","standing room"]},{q:"Perfect of קום:",a:"קם",ch:["קם","קום","קאם","קימ"]}]},
  { id:"wk-4",section:"weak",title:"Final-Aleph/He (ל״א/ל״ה)",sub:"חזא, בעא, הוה",
    body:"Final א or ה changes or disappears. חזא (saw): participle = חזי. בעא (asked): participle = בעי. קרא (read): participle = קרי. הוה (was): only past tense. With suffixes: חזייה = he saw HIM (א → י). חזי and בעי are among the most common Talmud words. מיבעיא ליה = it should be asked of him (impersonal). The shift between -א (perfect) and -י (participle) is the key pattern to memorize.",
    examples:[["חזא → חזי","saw → sees (א→י)"],["בעא → בעי","asked → asks/wants"],["קרא → קרי","read → reads/is called"],["הוה","was (no present form)"],["חזייה","he saw HIM (suffix)"],["מיבעיא ליה","should be asked of him"]],
    quiz:[{q:"בעי means:",a:"asks / wants / inquires",ch:["asks / wants","he asked","don't ask","asking others"]},{q:"When suffix added to חזא:",a:"א changes to י (חזייה)",ch:["א→י (חזייה)","stays","doubles","drops"]},{q:"הוה exists only in:",a:"past tense",ch:["past tense","present","future","all tenses"]}]},
  { id:"wk-5",section:"weak",title:"Initial-Yod (פ״י)",sub:"ידע, יתב, ילף, יהב",
    body:"Initial י often drops in imperfect or changes. ידע: imperfect = יידע. יתב: imperative = תיב. ילף: participle = יליף (he derives — very common). יהב: imperfect = ליתיב (irregular). In Af'el: ידע → אודע (made known), יתב → אותיב (seated/OBJECTED). אותיב is crucial: 'he raised an objection from a baraita.' יליף = 'he derives/learns a law' — appears constantly in hermeneutical discussions.",
    examples:[["ידע → יידע","knew → will know"],["יתב → תיב!","sat → sit!"],["יליף = derives/learns","very common participle"],["אותיב = raised an objection","Af'el of יתב — key term"],["אודע = made known","Af'el of ידע"],["יהב → ליתיב","gave → should give (irregular)"]],
    quiz:[{q:"In פ״י verbs, initial י:",a:"drops in imperfect/imperative",ch:["drops in imperfect/imperative","always stays","becomes ו","doubles"]},{q:"אותיב means:",a:"raised an objection",ch:["raised an objection","sat down","answered","agreed"]},{q:"יליף means:",a:"derives / learns (a law)",ch:["derives / learns","teaches","forgets","reads"]}]},
  { id:"wk-6",section:"weak",title:"Geminate Verbs (ע״ע)",sub:"Doubled Root Letters",
    body:"Geminate verbs have the same 2nd and 3rd root letter: ע-ל-ל, ס-ל-ל. They contract to look like two-letter roots. עאל/על = entered (from ע-ל-ל). סלק = ascended. Common geminates: עאל (entered), סלק (ascended — used for 'it follows from the text'), חלל (profaned). Participle: עייל (enters), סליק (ascends/'it follows'). Af'el: אעייל (brought in). If a verb looks like only 2 root letters, it might be geminate.",
    examples:[["עאל = entered","geminate ע-ל-ל"],["עייל = enters","participle"],["סלק = ascended","common"],["סליק = ascends / it follows","participle"],["Af'el: אעייל","brought in"],["חלל = profaned","geminate"]],
    quiz:[{q:"Geminate verb has:",a:"same 2nd and 3rd root letter",ch:["same 2nd and 3rd root letter","no vowels","three different letters","a prefix"]},{q:"עאל means:",a:"entered",ch:["entered","ascended","left","stood"]},{q:"סליק in Talmud:",a:"ascended / it follows",ch:["ascended / follows","descended","stayed","forgot"]}]},
  { id:"wk-7",section:"weak",title:"Doubly Weak Verbs",sub:"When Two Letters Are Weak",
    body:"Some verbs have two weak letters — the hardest to recognize. אתא (came): initial-א + final-א. הוה (was): initial-ה + final-ה. Strategy: memorize them as whole units. Key doubly-weak verbs: אתא (came), הוה (was), חזא (saw), בעא (asked), מטא (arrived), צבא (wanted), רמא/רמי (threw/raised a contradiction). These appear so frequently you'll learn them from exposure.",
    examples:[["אתא → אתי","came → comes"],["הוה (was)","no present"],["מטא → מטי","arrived → arrives"],["צבא/צבי","wanted"],["חזא → חזי","saw → sees"],["רמי = raised a contradiction","Talmudic use"]],
    quiz:[{q:"Best strategy for doubly weak verbs:",a:"memorize as whole units",ch:["memorize as whole units","derive from rules","skip them","only learn Pe'al"]},{q:"מטא means:",a:"arrived",ch:["arrived","left","found","gave"]},{q:"רמי in Talmud:",a:"raised a contradiction",ch:["raised contradiction","threw down","lifted","built"]}]},
  { id:"wk-8",section:"weak",title:"Root-Finding in Practice",sub:"How to Parse Unfamiliar Verb Forms",
    body:"Practical method for unvocalized text: (1) Strip prefixes: מ/א/ד/ל/ק. (2) Strip suffixes: ין/א/ו/ה/נא. (3) If left with 2 letters: hollow or geminate? (4) If אית-/אישת-: Itpe'el — strip and find root. (5) If starts with א: might be Af'el or prosthetic. (6) If starts with מ: might be participle. Examples: מוקים → strip מ → root קום. אשתכח → strip אשת → root שכח. מיבעיא → strip מ + suffix → root בעי. Practice this on every page.",
    examples:[["מוקים → מ + קום","establishes"],["אשתכח → אשת + שכח","was found"],["מיבעיא → מ + בעי + א","is asked"],["אפיק → א + נפק","brought out"],["ייפוק → י + נפק","will go out"],["אוקימנא → Af'el קום + נא","we established"]],
    quiz:[{q:"First step in finding a root:",a:"strip prefixes and suffixes",ch:["strip prefixes and suffixes","add letters","context only","guess"]},{q:"מוקים is from root:",a:"קום",ch:["קום","מקם","קמק","וקם"]},{q:"2 letters remaining → verb might be:",a:"hollow or geminate",ch:["hollow or geminate","broken","non-existent","foreign"]}]},

  // ═══════════════ 7. PARTICLES & CONNECTORS (8 lessons) ═══════════════
  { id:"pt-1",section:"particles",title:"Negation",sub:"לא, לאו, לית, דלא",
    body:"לא = basic 'not.' לאו = emphatic 'no!' or formal negation: לאו הכי = not so! לית = there is not (negation of אית): לית ליה = he doesn't have. דלא = that not / who does not. לא...אלא = not X but rather Y. לא מיבעיא X אלא אפילו Y = not only X but even Y. לא שנא = there is no difference (legal formula). Double negative: לא...לא = neither...nor.",
    examples:[["לא = not","basic"],["לאו הכי = not so!","emphatic"],["לית ליה = he doesn't have","negated existence"],["לא...אלא = not...but rather","contrast"],["דלא = who/that does not","ד + לא"],["לא שנא = no difference","legal formula"]],
    quiz:[{q:"לית negates:",a:"אית (there is)",ch:["אית","לא","הוא","כל"]},{q:"לא מיבעיא X אלא אפילו Y:",a:"not only X but even Y",ch:["not only X but even Y","neither X nor Y","X but not Y","only X"]},{q:"לא שנא means:",a:"there is no difference",ch:["no difference","it is different","don't change","he didn't learn"]}]},
  { id:"pt-2",section:"particles",title:"Conditional Particles",sub:"אי, אילו, הואיל, כיון ד",
    body:"אי = if (standard conditional). אי הכי = if so. אילו = if (counterfactual). הואיל = since/inasmuch as. כיון ד = since/once (temporal-causal). Key patterns: אי אמרת = if you say (assuming position X). אי הכי...אלא = if so...then rather. אי נמי = alternatively. אי לאו = if not / were it not for. These structures organize the Gemara's logical flow.",
    examples:[["אי = if","standard conditional"],["אי הכי = if so","consequence"],["אילו = if (hypothetical)","counterfactual"],["הואיל = since","causal"],["כיון ד = since/once","temporal-causal"],["אי נמי = alternatively","another possibility"]],
    quiz:[{q:"אי means:",a:"if",ch:["if","not","when","therefore"]},{q:"אי הכי means:",a:"if so",ch:["if so","if not","not so","how so?"]},{q:"אי נמי introduces:",a:"an alternative",ch:["an alternative","refutation","proof","quotation"]}]},
  { id:"pt-3",section:"particles",title:"Discourse Markers",sub:"Signposts of Talmudic Argument",
    body:"These signal what's happening: תא שמע = come and hear (proof). מיתיבי = they objected (formal objection). איתמר = it was stated (dispute). תנן/תניא/תנו רבנן = quoting Mishnah/Baraita. לימא = shall we say? (testing hypothesis). שמע מינה = conclude from this. ומאי שנא = what's different? (challenging distinction). היינו = this is the same as. הא = but/behold (counter-point). Learn these as traffic signals.",
    examples:[["תא שמע → proof follows","come and hear"],["מיתיבי → objection follows","they objected"],["איתמר → dispute follows","it was stated"],["לימא → hypothesis tested","shall we say"],["שמע מינה → conclusion","conclude from this"],["היינו → equation","this = that"]],
    quiz:[{q:"תא שמע introduces:",a:"proof or evidence",ch:["proof","question","refutation","story"]},{q:"מיתיבי signals:",a:"formal objection from a source",ch:["formal objection","agreement","new topic","conclusion"]},{q:"היינו means:",a:"this is the same as",ch:["this = that","different","we learned","therefore"]}]},
  { id:"pt-4",section:"particles",title:"Argumentative Particles",sub:"Objection, Difficulty, Resolution",
    body:"These track the argument's temperature. קשיא = difficulty/contradiction. פשיטא = obvious! (then explains why it's not). מנא הני מילי = from where derived? תיובתא = refutation (decisive). לא קשיא = no difficulty (reconciling). שאני = it's different (distinguishing cases). הניחא...אלא = granted...but (partial acceptance). מודה/מודי = admits/agrees. These words tell you whether the argument is attacking, defending, or resolving.",
    examples:[["קשיא = difficulty","problem found"],["פשיטא = obvious!","then: why say it?"],["תיובתא = decisive refutation","argument lost"],["לא קשיא = no difficulty","reconciliation"],["שאני = it's different","distinguishing"],["הניחא...אלא = granted...but","partial accept"]],
    quiz:[{q:"קשיא signals:",a:"a contradiction or problem",ch:["contradiction","agreement","proof","story"]},{q:"תיובתא means:",a:"decisive refutation",ch:["decisive refutation","question","support","maybe"]},{q:"שאני means:",a:"it's different (this case is special)",ch:["it's different","it's the same","it's difficult","it's obvious"]}]},
  { id:"pt-5",section:"particles",title:"Logical Connectors",sub:"Therefore, However, Moreover, Because",
    body:"הלכך / הילכך = therefore (drawing conclusion). מיהו = however / nevertheless. ועוד = moreover / furthermore. משום ד = because (of the fact that). מאי טעמא = what is the reason? נפקא מינה = the practical difference is. טעמא ד = the reason is that. תרי/תרתי = two (in enumerations). חדא ד...ועוד ד = firstly...moreover (listing reasons). These connectors let you follow the logical structure.",
    examples:[["הלכך = therefore","conclusion"],["מיהו = however","but nevertheless"],["ועוד = moreover","adding point"],["משום ד = because","causal"],["נפקא מינה = practical difference","consequence"],["חדא...ועוד = firstly...moreover","enumeration"]],
    quiz:[{q:"הלכך means:",a:"therefore",ch:["therefore","however","because","moreover"]},{q:"נפקא מינה means:",a:"the practical difference",ch:["practical difference","from here","it went out","he derived"]},{q:"חדא...ועוד lists:",a:"reasons (firstly...moreover)",ch:["reasons","people","sources","cases"]}]},
  { id:"pt-6",section:"particles",title:"Temporal Particles",sub:"When, Before, After, While",
    body:"כי/כד = when. בעוד ד = while. קודם ד = before. בתר ד = after. עד ד = until. מכי = from when. מאימת/מאימתי = from when? (opening question of Berakhot!). כל זמן ד = as long as. These are critical for halakhic timing: מאימתי קורין את שמע = from when do we recite the Shema? The timing question is often the first question about any mitzvah.",
    examples:[["כי/כד = when","temporal"],["בתר ד = after","after + clause"],["קודם ד = before","before + clause"],["עד ד = until","temporal limit"],["מאימתי = from when?","classic opening question"],["כל זמן ד = as long as","duration"]],
    quiz:[{q:"כד means:",a:"when",ch:["when","because","if","not"]},{q:"מאימתי means:",a:"from when?",ch:["from when?","to where?","how much?","who?"]},{q:"בתר ד means:",a:"after",ch:["after","before","during","until"]}]},
  { id:"pt-7",section:"particles",title:"Evidential & Epistemic Particles",sub:"Apparently, Certainly, Perhaps",
    body:"These express degrees of certainty. ודאי = certainly. שמא / דילמא = perhaps/maybe. מסתברא = it is reasonable. כמאן/כמאן דאמר = according to whom? / like the one who says. ופליגא = and they disagree. תנאי היא = it is a Tannaitic dispute. לאו מילתא היא = it is not a valid position. These particles position claims on a spectrum from certain to doubtful — essential for following the Gemara's epistemology.",
    examples:[["ודאי = certainly","high certainty"],["דילמא = perhaps","doubt"],["מסתברא = it is reasonable","logical inference"],["כמאן דאמר = like the one who says","attribution"],["ופליגא = and it disagrees","noting conflict"],["תנאי היא = it's a Tannaitic dispute","categorizing"]],
    quiz:[{q:"דילמא means:",a:"perhaps / maybe",ch:["perhaps","certainly","no","therefore"]},{q:"מסתברא means:",a:"it is reasonable",ch:["it is reasonable","it is difficult","it was said","it was found"]},{q:"תנאי היא means:",a:"it is a Tannaitic dispute",ch:["Tannaitic dispute","it was taught","he is a Tanna","the teaching is"]}]},
  { id:"pt-8",section:"particles",title:"Emphasis & Focus",sub:"Even, Only, Specifically, Already",
    body:"אפילו = even (extending a rule to an unexpected case). דווקא = specifically/precisely. רק/בלבד = only. כבר = already. הא = introduces a counter-case or clarification. מיהת = at least / in any case. אגב = incidentally / while at it. הכי נמי = so too / likewise. כל שכן = all the more so (a fortiori). These particles sharpen the argument's focus: does the rule apply specifically here, or even in extreme cases?",
    examples:[["אפילו = even","extending rule"],["דווקא = specifically","limiting rule"],["כל שכן = all the more so","a fortiori"],["מיהת = at least / in any case","minimum"],["הכי נמי = so too","parallel"],["אגב = incidentally","parenthetical"]],
    quiz:[{q:"אפילו means:",a:"even (extending a rule)",ch:["even","only","specifically","already"]},{q:"כל שכן means:",a:"all the more so (a fortiori)",ch:["all the more so","less so","perhaps","certainly not"]},{q:"דווקא means:",a:"specifically / precisely",ch:["specifically","generally","perhaps","even"]}]},

  // ═══════════════ 8. SYNTAX & CLAUSES (9 lessons) ═══════════════
  { id:"sy-1",section:"syntax",title:"Word Order",sub:"Verb-Subject vs Subject-Verb",
    body:"Aramaic default word order: Verb-Subject-Object (VSO), like Hebrew. אמר רב = said Rav (Rav said). But Subject-Verb signals emphasis: רב אמר = RAV said (specifically Rav). In reported speech: אמר ליה רב X לרב Y = Rav X said to Rav Y. Questions often front the question word: מאי טעמא = what (is) the reason? Existential sentences: אית ליה = there-is to-him = he has. The predicate can come first: חייב (is) the man = the man is liable.",
    examples:[["אמר רב = Rav said","normal VSO"],["רב אמר = RAV said","emphasis on subject"],["אמר ליה רב X לרב Y","X said to Y"],["מאי טעמא","question word fronted"],["אית ליה","existential: there-is to-him"],["חייב = he is liable","predicate first"]],
    quiz:[{q:"Default Aramaic word order:",a:"Verb-Subject-Object",ch:["VSO","SVO","SOV","OVS"]},{q:"Subject-Verb order signals:",a:"emphasis on subject",ch:["emphasis on subject","a question","negation","past tense"]},{q:"אית ליה literally:",a:"there is to him (= he has)",ch:["there is to him","he is there","he exists","it belongs"]}]},
  { id:"sy-2",section:"syntax",title:"Relative Clauses",sub:"Building Complex Sentences with ד",
    body:"ד- introduces relative clauses of all types. Subject relative: גברא דאזל = the man who went. Object relative: מילתא דאמרן = the thing that we said. Locative: אתרא דיתבי = the place where they sit. Temporal: שעתא דאמר = the hour when he said. Free relative: כל דאמר = whoever says, מאי דאמר = whatever he said. Relative clauses can be stacked: גברא דאמר מילתא דלא שמיע ליה = a man who said a thing that he hadn't heard. These get complex fast.",
    examples:[["גברא דאזל","man who went"],["מילתא דאמרן","thing we said"],["אתרא דיתבי","place where they sit"],["כל דאמר","whoever says"],["מאי דאמר","whatever he said"],["שעתא דאמר","hour when he said"]],
    quiz:[{q:"ד- in a relative clause =",a:"who / which / that / where / when",ch:["who/which/that/where/when","only 'of'","only 'that'","not"]},{q:"כל דאמר means:",a:"whoever says",ch:["whoever says","all speech","don't say","everything"]},{q:"Relative clauses can be:",a:"stacked (one inside another)",ch:["stacked","only one per sentence","only for people","only present tense"]}]},
  { id:"sy-3",section:"syntax",title:"Existential Sentences",sub:"אית / לית and 'Having'",
    body:"Aramaic has no verb 'to have.' Instead: אית ליה = there is to him = he has. לית ליה = there is not to him = he doesn't have. אית דאמרי = there are those who say (variant opinion). לית מאן דפליג = there is no one who disagrees. איכא = there is (variant of אית, very common). ליכא = there is not (variant of לית). These existential constructions are fundamental: every legal question about obligation is framed as 'does he have (the obligation) or not?'",
    examples:[["אית ליה = he has","existence + ל"],["לית ליה = he doesn't have","negated"],["איכא = there is","variant of אית"],["ליכא = there is not","variant of לית"],["אית דאמרי = some say","variant opinion"],["לית מאן דפליג = no one disagrees","unanimous"]],
    quiz:[{q:"Aramaic 'he has':",a:"אית ליה",ch:["אית ליה","יש לו","הוא יש","ליה אית"]},{q:"איכא is a variant of:",a:"אית",ch:["אית","לית","הוה","אמר"]},{q:"אית דאמרי means:",a:"some say / there are those who say",ch:["some say","he says","all say","don't say"]}]},
  { id:"sy-4",section:"syntax",title:"Question Structures",sub:"How the Talmud Asks Questions",
    body:"The Talmud asks questions in specific patterns. Direct: מאי X = what is X? Rhetorical: פשיטא...מהו דתימא = 'it's obvious...you might have thought.' Challenging: ומאי שנא = and what's different? Legal: מהו = what is the law? Source-seeking: מנא הני מילי = from where derived? Hypothetical: היכי דמי = what is the case? = describe the exact scenario. These are not just questions — they're argumentative moves. מהו asks for a ruling. היכי דמי demands precision.",
    examples:[["מאי X = what is X?","direct question"],["מהו = what is the law?","requesting ruling"],["היכי דמי = what's the case?","demanding precision"],["ומאי שנא = what's different?","challenging distinction"],["מנא הני מילי = from where?","seeking source"],["פשיטא = obvious! (→ so why state it?)","rhetorical"]],
    quiz:[{q:"מהו asks for:",a:"a legal ruling",ch:["a legal ruling","a definition","a source","a name"]},{q:"היכי דמי means:",a:"what is the exact case?",ch:["what's the exact case?","how is he?","who is similar?","where is it?"]},{q:"מנא הני מילי means:",a:"from where is this derived?",ch:["from where derived?","what does it mean?","who said this?","what is the reason?"]}]},
  { id:"sy-5",section:"syntax",title:"Purpose & Result Clauses",sub:"So That, In Order To, Lest",
    body:"Purpose: כדי ש / כי היכי ד = in order that / so that. כדי שלא = in order that not / lest. דלא / דלמא = lest / so that not. Result: הלכך = therefore (as a result). משום הכי = for this reason. These often explain WHY a law exists: תקנו רבנן...כדי שלא = the Rabbis enacted...so that (people wouldn't)... Or WHY a distinction is made: משום הכי שאני = for this reason it's different. Understanding purpose clauses is key to understanding the reason (טעם) behind laws.",
    examples:[["כדי ש = in order that","purpose"],["כדי שלא = lest / so that not","negative purpose"],["כי היכי ד = so that","purpose (Aramaic)"],["הלכך = therefore","result"],["משום הכי = for this reason","causal result"],["דלמא = lest / perhaps","concern"]],
    quiz:[{q:"כדי ש means:",a:"in order that",ch:["in order that","because","after","before"]},{q:"משום הכי means:",a:"for this reason",ch:["for this reason","not so","it's obvious","who said?"]},{q:"דלמא introduces:",a:"a concern or possibility",ch:["a concern / possibility","certainty","proof","agreement"]}]},
  { id:"sy-6",section:"syntax",title:"Temporal Clauses",sub:"When, While, After, Before, Until",
    body:"כי/כד + verb = when. בעוד ד = while. לבתר ד / בתר ד = after. קודם ד = before. עד ד = until. כל כמה ד = as long as. מכי/מכד = from the moment that. These are critical for determining the timing of legal obligations: מאימתי = from when (does the obligation begin)? עד מתי = until when? כל זמן ש = as long as (the condition holds). The interplay of temporal clauses and legal status is a core Talmudic pattern.",
    examples:[["כד אמר = when he said","temporal"],["בתר דאמר = after he said","sequential"],["קודם דאזל = before he went","prior"],["עד דאתי = until he comes","limit"],["מכי = from when","onset"],["כל כמה ד = as long as","duration"]],
    quiz:[{q:"כד means:",a:"when",ch:["when","because","if","therefore"]},{q:"עד ד means:",a:"until",ch:["until","after","before","while"]},{q:"מכי means:",a:"from the moment that",ch:["from the moment that","who said","not that","because of"]}]},
  { id:"sy-7",section:"syntax",title:"Comparative & Superlative",sub:"More Than, Less Than, The Most",
    body:"Aramaic comparison: טפי מ = more than. עדיף = preferable/better. גרע = inferior/worse. כל שכן = all the more so (a fortiori / קל וחומר). מה X אף Y = just as X, so too Y (analogy / בנין אב). שוה / שוין = equal. The a fortiori argument (קל וחומר) is one of the 13 hermeneutical rules: if the lighter case has this law, all the more so the heavier case. This is expressed as: מה X ש... כל שכן Y ש...",
    examples:[["טפי מ = more than","comparison"],["עדיף = preferable","better option"],["כל שכן = all the more so","a fortiori"],["מה X אף Y = just as X, so too Y","analogy"],["שוין = they are equal","equivalence"],["גרע = inferior","worse"]],
    quiz:[{q:"כל שכן expresses:",a:"a fortiori (all the more so)",ch:["a fortiori","comparison","less so","equality"]},{q:"טפי מ means:",a:"more than",ch:["more than","less than","equal to","different from"]},{q:"מה X אף Y expresses:",a:"analogy (just as X, so too Y)",ch:["analogy","contrast","question","negation"]}]},
  { id:"sy-8",section:"syntax",title:"Oath & Quotative Formulas",sub:"How the Talmud Quotes and Swears",
    body:"Quotative frames: אמר רב X אמר רב Y = Rav X said in the name of Rav Y (chain of tradition). כדאמר רב X = as Rav X said (citing authority). תנא דבי רבי X = a teaching from the school of Rabbi X. Oath formulas: אמר רב X: הריני כבן... = Rav X said: I am like the son of... (oath by analogy). חי ראשי = by my head (informal oath). שבועה = formal oath. Understanding the chain of transmission (אמר...אמר...אמר) is key to identifying the source and authority of any statement.",
    examples:[["אמר רב X אמר רב Y","chain of transmission"],["כדאמר רב X","as Rav X said"],["תנא דבי רבי X","school of Rabbi X"],["משמיה דרב X","in the name of Rav X"],["הכי אמר רב X","this is what Rav X said"],["אמרי לה = some say it as","variant tradition"]],
    quiz:[{q:"אמר רב X אמר רב Y means:",a:"X said in the name of Y",ch:["X said in the name of Y","X and Y said together","X argued with Y","Y quoted X"]},{q:"משמיה ד means:",a:"in the name of",ch:["in the name of","he himself","not from","before"]},{q:"אמרי לה introduces:",a:"a variant tradition",ch:["variant tradition","objection","proof","conclusion"]}]},
  { id:"sy-9",section:"syntax",title:"Talmudic Sentence Templates",sub:"The Recurring Patterns of Gemara",
    body:"The Gemara uses recurring templates. DISPUTE: אמר רב X...ורב Y אמר = X says A, Y says B. QUESTION+ANSWER: מאי טעמא?...משום ד = Why? Because... OBJECTION+RESOLUTION: מיתיבי...לא קשיא = Objection! No difficulty, case A ≠ case B. PROOF: תא שמע...שמע מינה = Come hear...conclude from this. ESTABLISHMENT: במאי עסקינן?...ב... = What's the case? It's about... Once you recognize these templates, you can follow any sugya even before understanding every word. The structure carries meaning.",
    examples:[["X אמר...Y אמר","dispute template"],["מאי טעמא? משום ד...","question + answer"],["מיתיבי...לא קשיא","objection + resolution"],["תא שמע...שמע מינה","proof + conclusion"],["במאי עסקינן? ב...","establishing the case"],["הניחא ל...אלא ל...","granted for X, but for Y?"]],
    quiz:[{q:"במאי עסקינן asks:",a:"what is the specific case?",ch:["what's the case?","who said it?","what's the reason?","when?"]},{q:"הניחא...אלא means:",a:"granted for X, but what about Y?",ch:["granted...but what about?","here...there","not...but rather","if...then"]},{q:"Why learn templates?",a:"structure carries meaning even before every word is clear",ch:["structure carries meaning","they're easy","there are only 3","grammar doesn't matter"]}]},

  // ═══════════════ 9. TALMUDIC FORMS (6 lessons) ═══════════════
  { id:"tf-1",section:"discourse",title:"The Sugya Architecture",sub:"How a Talmudic Discussion is Built",
    body:"A typical sugya (discussion unit) follows a pattern: (1) MISHNAH: Hebrew text stating the law. (2) GEMARA QUESTION: What's the source? What's the case? Why this ruling? (3) ATTEMPTED ANSWERS with sources. (4) OBJECTIONS to those answers. (5) RESOLUTIONS: distinctions, reinterpretations. (6) CONCLUSION: ruling, or תיקו (unresolved). Not every sugya has all elements, but this is the template. Recognizing where you are in the pattern is more important than understanding every word. The discourse markers (תא שמע, מיתיבי, לא קשיא) tell you which stage you're in.",
    examples:[["מתני': [Mishnah text]","Stage 1: law stated"],["גמ': מנא הני מילי?","Stage 2: source sought"],["דכתיב... / תא שמע...","Stage 3: proof offered"],["מיתיבי... / והא תניא...","Stage 4: objection"],["לא קשיא: הא ב... הא ב...","Stage 5: resolution"],["שמע מינה / הלכתא","Stage 6: conclusion"]],
    quiz:[{q:"A sugya typically starts with:",a:"Mishnah (the law being discussed)",ch:["Mishnah","a question","a story","a refutation"]},{q:"מיתיבי belongs to which stage?",a:"objection",ch:["objection","question","conclusion","resolution"]},{q:"שמע מינה belongs to which stage?",a:"conclusion",ch:["conclusion","question","objection","source"]}]},
  { id:"tf-2",section:"discourse",title:"The Stam vs Named Statements",sub:"Anonymous Gemara vs Attributed Speech",
    body:"The Gemara has two voices: NAMED statements (אמר רב X) and ANONYMOUS stam (סתמא דגמרא). The stam asks questions, raises objections, frames discussions, and draws conclusions. Named Amoraim give rulings and legal opinions. The stam is like an invisible narrator/editor weaving the discussion together. Recognizing stam vs attribution matters: stam reasoning may be later editorial framing; named statements are historically attributed. The stam often introduces: פשיטא, מאי, מנא הני מילי, במאי עסקינן.",
    examples:[["אמר רב X = Rav X said","named attribution"],["(no attribution) מאי טעמא?","anonymous stam"],["אמר רב X אמר רב Y","named chain"],["(stam) פשיטא!","editorial voice"],["(stam) לימא כתנאי?","editorial hypothesis"],["(stam) לא, X... אלא Y","editorial resolution"]],
    quiz:[{q:"The 'stam' is:",a:"the anonymous editorial voice of the Gemara",ch:["anonymous editorial voice","a specific rabbi","the Mishnah","the audience"]},{q:"Who typically asks מאי טעמא?",a:"the stam (anonymous editor)",ch:["the stam","named Amoraim","the Mishnah","students"]},{q:"Why does stam vs named matter?",a:"stam may be later editorial framing",ch:["stam may be later framing","it doesn't matter","named is always wrong","stam is always right"]}]},
  { id:"tf-3",section:"discourse",title:"Types of Objection",sub:"קושיא, תיובתא, פירכא, and More",
    body:"Not all objections are equal. קושיא = general difficulty (can be resolved). פירכא = logical refutation of a kal va'ḥomer. תיובתא = decisive refutation from a source (often fatal: תיובתא דרב X — Rav X is refuted). רמי = 'he raised a contradiction' (between two sources). The response grades: לא קשיא = no problem (distinguishing cases). שאני = it's different. הכא במאי עסקינן = here we're dealing with... (narrowing). תיובתא is the strongest — when you see it, that position is essentially defeated.",
    examples:[["קשיא = difficulty","resolvable"],["תיובתא = decisive refutation","fatal"],["פירכא = logical refutation","of a kal va'ḥomer"],["רמי = raised a contradiction","between sources"],["לא קשיא = resolved","distinguishing"],["שאני = it's different","this case is special"]],
    quiz:[{q:"The strongest objection is:",a:"תיובתא (decisive refutation)",ch:["תיובתא","קשיא","פירכא","שאני"]},{q:"לא קשיא resolves by:",a:"distinguishing cases (A ≠ B)",ch:["distinguishing cases","ignoring","conceding","quoting"]},{q:"רמי means:",a:"raised a contradiction between sources",ch:["raised contradiction","threw away","agreed","concluded"]}]},
  { id:"tf-4",section:"discourse",title:"Legal Reasoning Patterns",sub:"Kal Va'ḥomer, Gezera Shava, Hekesh",
    body:"The Talmud uses formal hermeneutical rules. קל וחומר = a fortiori (if A which is lenient has X, certainly B which is strict has X). גזרה שוה = analogy from identical words in two verses. היקש = juxtaposition (two laws in one verse are connected). בנין אב = building a general rule from one case. These aren't just logical tools — they're the authorized methods for deriving law from Scripture. When the Gemara says מנא הני מילי (from where derived?), the answer usually involves one of these methods.",
    examples:[["קל וחומר = if lenient A, certainly strict B","a fortiori"],["גזרה שוה = same word in two verses","verbal analogy"],["היקש = juxtaposition","proximity in text"],["בנין אב = general principle from one case","paradigm case"],["מה מצינו = just as we find","analogical reasoning"],["ריבוי ומיעוט = inclusion and exclusion","expansion/limitation"]],
    quiz:[{q:"קל וחומר means:",a:"a fortiori (light to heavy)",ch:["a fortiori","verbal analogy","juxtaposition","exclusion"]},{q:"גזרה שוה connects:",a:"two verses sharing the same word",ch:["verses sharing a word","adjacent verses","contradicting verses","narrative and law"]},{q:"These rules are used to:",a:"derive law from Scripture",ch:["derive law from Scripture","tell stories","resolve disputes","explain grammar"]}]},
  { id:"tf-5",section:"discourse",title:"Amoraic Dispute Resolution",sub:"How the Gemara Decides Between Opinions",
    body:"When Amoraim disagree, the Gemara uses several resolution strategies: (1) הלכתא כ = the law follows X. (2) הלכתא כ...בר מ = the law follows X EXCEPT in cases Y,Z. (3) General rules: הלכה כרב באיסורי וכשמואל בדיני = follow Rav on ritual, Shmuel on monetary. (4) Later authority prevails: הלכה כבתראי = law follows the later ones. (5) Unresolved: תיקו. (6) The stam may simply adopt one position implicitly. Understanding how disputes are resolved helps you know what the 'bottom line' (מסקנא) of any discussion is.",
    examples:[["הלכתא כרב = law follows Rav","direct ruling"],["הלכתא כ...בר מ = follows X except","exception"],["הלכה כבתראי = follows later authority","chronological rule"],["תיקו = unresolved","no decision"],["הלכה כרב באיסורי","general principle"],["סתמא כ... = the anonymous view follows","implicit adoption"]],
    quiz:[{q:"הלכתא כבתראי means:",a:"law follows the later authority",ch:["follows later authority","follows earlier","follows majority","follows strictest"]},{q:"תיקו means:",a:"the question remains unresolved",ch:["unresolved","resolved","forbidden","permitted"]},{q:"Rav vs Shmuel: in monetary matters:",a:"follow Shmuel",ch:["follow Shmuel","follow Rav","follow both","follow neither"]}]},
  { id:"tf-6",section:"discourse",title:"Reading a Sugya End to End",sub:"Putting It All Together",
    body:"Here's how to read a sugya: (1) Read the Mishnah first — understand the basic law. (2) When the Gemara opens, identify the QUESTION being asked (source? case? reason?). (3) Track each attempt to answer — who says it, what evidence they bring. (4) When an objection appears (מיתיבי, רמי), note what's being challenged. (5) Watch for resolutions (לא קשיא, שאני, הכא במאי עסקינן). (6) Find the conclusion: ruling, principle, or תיקו. Don't try to understand every word on first read. First map the STRUCTURE, then fill in vocabulary. Structure comes before semantics. The interlinear reader in this app is designed exactly for this — label each segment's role, then go word by word.",
    examples:[["Step 1: מתני' — what law is stated?","identify the rule"],["Step 2: מנא ה״מ / מ״ט — what's asked?","identify the question"],["Step 3: תא שמע / דכתיב — what proof?","follow the evidence"],["Step 4: מיתיבי — what's challenged?","track objections"],["Step 5: לא קשיא — how resolved?","note resolutions"],["Step 6: ש״מ / הלכתא — what's concluded?","find the bottom line"]],
    quiz:[{q:"What should you map FIRST in a sugya?",a:"the structure (what role each piece plays)",ch:["structure","vocabulary","grammar","names"]},{q:"The Mishnah provides:",a:"the basic law being discussed",ch:["the basic law","the final ruling","objections","proofs"]},{q:"Structure before semantics means:",a:"know the argument shape before every word",ch:["know shape before words","skip grammar","only read Hebrew","ignore Aramaic"]}]},
];

// ─── SEFARIA API ────────────────────────────────────────────
const API = "https://www.sefaria.org/api";
async function fetchText(tractate, pg) {
  try {
    const r = await fetch(`${API}/texts/${tractate}.${pg}?context=0`);
    if (!r.ok) return null;
    const d = await r.json();
    return { he: d.he || [], en: d.text || [], ref: d.ref, heRef: d.heRef || "" };
  } catch { return null; }
}
async function dictLookup(w) {
  try {
    const c = w.replace(/<[^>]*>/g, "").trim();
    const r = await fetch(`${API}/words/${encodeURIComponent(c)}`);
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}
function stripHtml(h) { return h ? h.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() : ""; }

// ═══════════════════════════════════════════════════════════════
// UI COMPONENTS
// ═══════════════════════════════════════════════════════════════

function XPBar({ xp, level }) {
  const needed = xpForLevel(level);
  const prev = level > 1 ? xpForLevel(level - 1) : 0;
  const pct = Math.min(((xp - prev) / (needed - prev)) * 100, 100);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{
        width: 38, height: 38, borderRadius: "50%",
        background: "linear-gradient(135deg,#f59e0b,#d97706)", display: "flex",
        alignItems: "center", justifyContent: "center", fontWeight: 800,
        fontSize: "1rem", color: "#fff", border: "2px solid #fbbf24",
        boxShadow: "0 2px 8px rgba(245,158,11,0.35)", flexShrink: 0
      }}>{level}</div>
      <div style={{ flex: 1, minWidth: 80 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", marginBottom: 2 }}>
          <span style={{ fontFamily: "var(--heb)", fontWeight: 700 }}>{getTitle(level)}</span>
          <span style={{ opacity: 0.6 }}>{xp}/{needed} XP</span>
        </div>
        <div style={{ height: 8, background: "rgba(0,0,0,0.2)", borderRadius: 4, overflow: "hidden" }}>
          <div style={{
            height: "100%", borderRadius: 4, background: "linear-gradient(90deg,#f59e0b,#fbbf24)",
            width: `${pct}%`, transition: "width 0.5s cubic-bezier(.34,1.56,.64,1)"
          }} />
        </div>
      </div>
    </div>
  );
}

function Toast({ text, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 2500); return () => clearTimeout(t); }, []);
  return (
    <div style={{
      position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)",
      zIndex: 9999, background: "linear-gradient(135deg,#1e1b4b,#312e81)",
      color: "#fff", padding: "0.8rem 1.3rem", borderRadius: 10,
      boxShadow: "0 6px 24px rgba(0,0,0,0.4)", animation: "toast 2.5s ease forwards",
      fontSize: "0.9rem", fontWeight: 600, maxWidth: "90vw", textAlign: "center"
    }}>{text}</div>
  );
}

// ═══════════════════════════════════════════════════════════════
// SRS REVIEW SCREEN
// ═══════════════════════════════════════════════════════════════
function SRSReview({ state, setState, addXP }) {
  const due = useMemo(() => getDueCards(state.srs), [state.srs]);
  const newCards = useMemo(() => getNewCards(state.srs, SEED_VOCAB, 5), [state.srs]);
  const [mode, setMode] = useState("menu"); // menu | review | learn
  const [queue, setQueue] = useState([]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [sessionTotal, setSessionTotal] = useState(0);

  const startReview = () => {
    if (due.length === 0) return;
    setQueue(due.slice(0, 20).map(([word, card]) => ({ word, ...card })));
    setIdx(0); setRevealed(false); setSessionCorrect(0); setSessionTotal(0);
    setMode("review");
  };

  const startLearn = () => {
    if (newCards.length === 0) return;
    // Add new cards to SRS deck
    const newSrs = { ...state.srs };
    newCards.forEach(v => {
      if (!newSrs[v.word]) {
        newSrs[v.word] = { meaning: v.m, transliteration: v.t, interval: 0, ease: 2.5, reps: 0, lapses: 0, nextReview: Date.now(), source: "seed", tip: v.tip, pos: v.pos, cat: v.cat };
      }
    });
    setState(prev => ({ ...prev, srs: newSrs }));
    setQueue(newCards.map(v => ({ word: v.word, meaning: v.m, transliteration: v.t, tip: v.tip, pos: v.pos, cat: v.cat, isNew: true })));
    setIdx(0); setRevealed(false); setSessionCorrect(0); setSessionTotal(0);
    setMode("learn");
  };

  const grade = (quality) => {
    const current = queue[idx];
    const card = state.srs[current.word] || current;
    const updated = srsUpdate(card, quality);
    const correct = quality >= 2;
    setState(prev => ({
      ...prev,
      srs: { ...prev.srs, [current.word]: updated },
      totalReviews: prev.totalReviews + 1,
      totalCorrect: prev.totalCorrect + (correct ? 1 : 0),
    }));
    addXP(correct ? 8 : 2);
    setSessionCorrect(c => c + (correct ? 1 : 0));
    setSessionTotal(t => t + 1);
    if (idx + 1 < queue.length) {
      setIdx(idx + 1); setRevealed(false);
    } else {
      setMode("done");
    }
  };

  const learnNext = () => {
    const current = queue[idx];
    // Mark as reviewed
    const card = state.srs[current.word];
    if (card) {
      const updated = srsUpdate(card, 2);
      setState(prev => ({
        ...prev,
        srs: { ...prev.srs, [current.word]: updated },
        totalReviews: prev.totalReviews + 1,
        totalCorrect: prev.totalCorrect + 1,
      }));
    }
    addXP(12);
    if (idx + 1 < queue.length) {
      setIdx(idx + 1); setRevealed(false);
    } else {
      setMode("done");
    }
  };

  // ─── MENU ─────────────────────────────────────────────────
  if (mode === "menu") {
    const deckSize = Object.keys(state.srs).length;
    const accuracy = state.totalReviews > 0 ? Math.round((state.totalCorrect / state.totalReviews) * 100) : 0;
    return (
      <div>
        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8, marginBottom: "1.5rem" }}>
          {[
            { label: "Words in Deck", val: deckSize, color: "#3b82f6" },
            { label: "Due Now", val: due.length, color: due.length > 0 ? "#f59e0b" : "#22c55e" },
            { label: "New Available", val: newCards.length, color: "#8b5cf6" },
            { label: "Accuracy", val: `${accuracy}%`, color: accuracy >= 80 ? "#22c55e" : "#f59e0b" },
            { label: "Total Reviews", val: state.totalReviews, color: "#6b7280" },
          ].map((s, i) => (
            <div key={i} style={{
              padding: "0.8rem", borderRadius: 10, textAlign: "center",
              background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)"
            }}>
              <div style={{ fontSize: "1.5rem", fontWeight: 800, color: s.color }}>{s.val}</div>
              <div style={{ fontSize: "0.7rem", opacity: 0.5, marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* Action buttons */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 400, margin: "0 auto" }}>
          <button onClick={startReview} disabled={due.length === 0}
            style={{
              padding: "1rem", borderRadius: 12, border: "none", cursor: due.length > 0 ? "pointer" : "default",
              background: due.length > 0 ? "linear-gradient(135deg,#f59e0b,#d97706)" : "rgba(255,255,255,0.05)",
              color: due.length > 0 ? "#000" : "rgba(255,255,255,0.3)",
              fontWeight: 700, fontSize: "1.1rem"
            }}>
            {due.length > 0 ? `⚡ Review ${Math.min(due.length, 20)} Due Cards` : "✓ All caught up!"}
          </button>
          <button onClick={startLearn} disabled={newCards.length === 0}
            style={{
              padding: "1rem", borderRadius: 12, border: "2px solid",
              borderColor: newCards.length > 0 ? "#8b5cf6" : "rgba(255,255,255,0.08)",
              background: newCards.length > 0 ? "rgba(139,92,246,0.1)" : "transparent",
              color: newCards.length > 0 ? "#a78bfa" : "rgba(255,255,255,0.3)",
              fontWeight: 700, fontSize: "1rem", cursor: newCards.length > 0 ? "pointer" : "default"
            }}>
            {newCards.length > 0 ? `🌱 Learn ${newCards.length} New Words` : "All seed words learned!"}
          </button>
        </div>

        {/* Deck preview */}
        {deckSize > 0 && (
          <div style={{ marginTop: "2rem" }}>
            <div style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: 1, opacity: 0.4, marginBottom: 8 }}>
              Your Deck ({deckSize} words)
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {Object.entries(state.srs).map(([word, card]) => {
                const overdue = isDue(card);
                return (
                  <span key={word} style={{
                    padding: "3px 8px", borderRadius: 6, fontSize: "0.85rem",
                    fontFamily: "var(--heb)", direction: "rtl",
                    background: overdue ? "rgba(245,158,11,0.15)" : "rgba(34,197,94,0.1)",
                    border: `1px solid ${overdue ? "rgba(245,158,11,0.3)" : "rgba(34,197,94,0.2)"}`,
                    color: overdue ? "#fbbf24" : "#4ade80"
                  }}>{word}</span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── REVIEW MODE ──────────────────────────────────────────
  if (mode === "review" && queue[idx]) {
    const c = queue[idx];
    return (
      <div style={{ maxWidth: 440, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12, fontSize: "0.8rem", opacity: 0.6 }}>
          <span>{idx + 1}/{queue.length}</span>
          <span>{sessionCorrect}/{sessionTotal} correct</span>
        </div>
        <div onClick={() => !revealed && setRevealed(true)}
          style={{
            minHeight: 200, padding: "2rem", borderRadius: 14, cursor: !revealed ? "pointer" : "default",
            background: "linear-gradient(145deg,rgba(255,255,255,0.07),rgba(255,255,255,0.02))",
            border: "2px solid rgba(255,255,255,0.1)", textAlign: "center",
            display: "flex", flexDirection: "column", justifyContent: "center"
          }}>
          <div style={{ fontSize: "2.8rem", fontFamily: "var(--heb)", direction: "rtl", marginBottom: 8 }}>
            {c.word}
          </div>
          {!revealed ? (
            <div style={{ opacity: 0.4, fontSize: "0.85rem" }}>tap to reveal meaning</div>
          ) : (
            <div style={{ animation: "fadeIn 0.3s" }}>
              <div style={{ fontSize: "0.9rem", opacity: 0.6, fontStyle: "italic" }}>{c.transliteration}</div>
              <div style={{ fontSize: "1.4rem", fontWeight: 700, margin: "8px 0" }}>{c.meaning}</div>
              {c.tip && <div style={{ fontSize: "0.8rem", opacity: 0.6, padding: "0.4rem 0.6rem", background: "rgba(245,158,11,0.08)", borderRadius: 6, marginTop: 8 }}>💡 {c.tip}</div>}
            </div>
          )}
        </div>
        {revealed && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: "0.8rem", opacity: 0.5, marginBottom: 8, textAlign: "center" }}>How well did you know it?</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 6 }}>
              {[
                { q: 0, label: "Forgot", color: "#ef4444" },
                { q: 1, label: "Hard", color: "#f59e0b" },
                { q: 2, label: "Good", color: "#22c55e" },
                { q: 3, label: "Easy", color: "#3b82f6" },
              ].map(g => (
                <button key={g.q} onClick={() => grade(g.q)}
                  style={{
                    padding: "0.6rem 0.3rem", borderRadius: 8, border: `2px solid ${g.color}`,
                    background: "transparent", color: g.color, fontWeight: 700,
                    cursor: "pointer", fontSize: "0.85rem"
                  }}>{g.label}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ─── LEARN NEW WORDS ──────────────────────────────────────
  if (mode === "learn" && queue[idx]) {
    const c = queue[idx];
    return (
      <div style={{ maxWidth: 440, margin: "0 auto" }}>
        <div style={{ fontSize: "0.8rem", opacity: 0.5, marginBottom: 12, textAlign: "center" }}>
          New word {idx + 1} of {queue.length}
        </div>
        <div style={{
          padding: "2rem", borderRadius: 14, textAlign: "center",
          background: "linear-gradient(145deg,rgba(139,92,246,0.1),rgba(139,92,246,0.03))",
          border: "2px solid rgba(139,92,246,0.2)"
        }}>
          <div style={{ fontSize: "0.65rem", textTransform: "uppercase", letterSpacing: 1, opacity: 0.5, marginBottom: 4 }}>
            🌱 NEW WORD
          </div>
          <div style={{ fontSize: "3rem", fontFamily: "var(--heb)", direction: "rtl", marginBottom: 8 }}>
            {c.word}
          </div>
          <div style={{ fontSize: "1rem", opacity: 0.7, fontStyle: "italic", marginBottom: 4 }}>{c.transliteration}</div>
          <div style={{ fontSize: "1.5rem", fontWeight: 700, marginBottom: 12 }}>{c.meaning}</div>
          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 12 }}>
            {c.pos && <span style={{ padding: "2px 8px", borderRadius: 6, fontSize: "0.7rem", background: "rgba(255,255,255,0.08)" }}>{c.pos}</span>}
            {c.cat && <span style={{ padding: "2px 8px", borderRadius: 6, fontSize: "0.7rem", background: "rgba(255,255,255,0.08)" }}>{c.cat}</span>}
          </div>
          {c.tip && (
            <div style={{
              padding: "0.6rem", background: "rgba(245,158,11,0.08)",
              borderRadius: 8, fontSize: "0.85rem", lineHeight: 1.6, textAlign: "left"
            }}>💡 {c.tip}</div>
          )}
        </div>
        <button onClick={learnNext}
          style={{
            marginTop: 12, padding: "0.7rem", width: "100%", borderRadius: 10,
            background: "linear-gradient(90deg,#8b5cf6,#7c3aed)", border: "none",
            color: "#fff", fontWeight: 700, fontSize: "1rem", cursor: "pointer"
          }}>Got it — Next →</button>
      </div>
    );
  }

  // ─── SESSION COMPLETE ─────────────────────────────────────
  if (mode === "done") {
    const pct = sessionTotal > 0 ? Math.round((sessionCorrect / sessionTotal) * 100) : 100;
    return (
      <div style={{ maxWidth: 400, margin: "0 auto", textAlign: "center", padding: "2rem 0" }}>
        <div style={{ fontSize: "3rem", marginBottom: 8 }}>{pct >= 80 ? "🏆" : pct >= 50 ? "💪" : "📚"}</div>
        <div style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: 4 }}>Session Complete!</div>
        {sessionTotal > 0 && <div style={{ fontSize: "1.1rem", opacity: 0.7 }}>{sessionCorrect}/{sessionTotal} correct ({pct}%)</div>}
        <div style={{ fontSize: "0.85rem", opacity: 0.5, marginTop: 8 }}>
          {getDueCards(state.srs).length} cards still due · {getNewCards(state.srs, SEED_VOCAB).length} new words available
        </div>
        <button onClick={() => setMode("menu")}
          style={{
            marginTop: 20, padding: "0.6rem 2rem", borderRadius: 10,
            background: "linear-gradient(90deg,#f59e0b,#d97706)", border: "none",
            color: "#000", fontWeight: 700, fontSize: "1rem", cursor: "pointer"
          }}>Back to Dashboard</button>
      </div>
    );
  }

  return null;
}

// ═══════════════════════════════════════════════════════════════
// GRAMMAR WORKSHOP
// ═══════════════════════════════════════════════════════════════
function GrammarScreen({ state, setState, addXP }) {
  const [sectionId, setSectionId] = useState("phonology");
  const [lessonIdx, setLessonIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [checked, setChecked] = useState({});

  const sectionLessons = GRAMMAR.filter(g => g.section === sectionId);
  const g = sectionLessons[lessonIdx] || sectionLessons[0];
  const done = g ? state.grammarDone.includes(g.id) : false;

  const check = (qi, ans) => {
    setAnswers(p => ({ ...p, [qi]: ans }));
  };
  const reveal = (qi) => {
    setChecked(p => ({ ...p, [qi]: true }));
    if (g && answers[qi] === g.quiz[qi].a) addXP(10);
  };

  const allChecked = g ? g.quiz.every((_, i) => checked[i]) : false;
  useEffect(() => {
    if (allChecked && g && !done) {
      setState(p => ({ ...p, grammarDone: [...p.grammarDone, g.id] }));
      addXP(25);
    }
  }, [allChecked]);

  const totalLessons = GRAMMAR.length;
  const completedLessons = state.grammarDone.length;

  return (
    <div>
      {/* Progress bar */}
      <div style={{ marginBottom: "1rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.7rem", opacity: 0.5, marginBottom: 3 }}>
          <span>Grammar Progress</span>
          <span>{completedLessons}/{totalLessons} lessons</span>
        </div>
        <div style={{ height: 6, background: "rgba(0,0,0,0.2)", borderRadius: 3, overflow: "hidden" }}>
          <div style={{ height: "100%", background: "linear-gradient(90deg,#22c55e,#4ade80)", borderRadius: 3, width: `${(completedLessons / totalLessons) * 100}%`, transition: "width 0.5s" }} />
        </div>
      </div>

      {/* Section tabs */}
      <div style={{ display: "flex", gap: 3, marginBottom: "1rem", flexWrap: "wrap" }}>
        {GRAMMAR_SECTIONS.map(s => {
          const sLessons = GRAMMAR.filter(g => g.section === s.id);
          const sDone = sLessons.filter(g => state.grammarDone.includes(g.id)).length;
          return (
            <button key={s.id} onClick={() => { setSectionId(s.id); setLessonIdx(0); setAnswers({}); setChecked({}); }}
              style={{
                padding: "0.35rem 0.65rem", borderRadius: 6, fontSize: "0.75rem", fontWeight: 600,
                border: `2px solid ${sectionId === s.id ? "#fbbf24" : sDone === sLessons.length && sLessons.length > 0 ? "#22c55e" : "rgba(255,255,255,0.08)"}`,
                background: sectionId === s.id ? "rgba(245,158,11,0.12)" : "transparent",
                color: sDone === sLessons.length && sLessons.length > 0 ? "#4ade80" : sectionId === s.id ? "#fbbf24" : "rgba(255,255,255,0.5)",
                cursor: "pointer"
              }}>{s.emoji} {s.title} <span style={{ opacity: 0.5 }}>({sDone}/{sLessons.length})</span></button>
          );
        })}
      </div>

      {/* Lesson nav within section */}
      <div style={{ display: "flex", gap: 3, marginBottom: "1.25rem", flexWrap: "wrap" }}>
        {sectionLessons.map((l, i) => {
          const d = state.grammarDone.includes(l.id);
          return (
            <button key={l.id} onClick={() => { setLessonIdx(i); setAnswers({}); setChecked({}); }}
              style={{
                padding: "0.25rem 0.55rem", borderRadius: 5, fontSize: "0.72rem",
                border: `1.5px solid ${lessonIdx === i ? "#fbbf24" : d ? "#22c55e" : "rgba(255,255,255,0.06)"}`,
                background: lessonIdx === i ? "rgba(245,158,11,0.1)" : "transparent",
                color: d ? "#4ade80" : lessonIdx === i ? "#fbbf24" : "rgba(255,255,255,0.4)",
                cursor: "pointer"
              }}>{d ? "✓ " : ""}{l.title}</button>
          );
        })}
      </div>

      {g && <>
        {/* Lesson content */}
        <div style={{
          padding: "1.25rem", borderRadius: 12, marginBottom: "1.5rem",
          background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.15)"
        }}>
          <h3 style={{ fontSize: "1.3rem", fontWeight: 700, marginBottom: 2 }}>{g.title}</h3>
          <div style={{ fontSize: "0.85rem", opacity: 0.5, marginBottom: 12 }}>{g.sub}</div>
          <p style={{ lineHeight: 1.85, fontSize: "0.95rem" }}>{g.body}</p>
        </div>

        {/* Examples */}
        <div style={{ marginBottom: "1.5rem" }}>
          <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: 1, opacity: 0.4, marginBottom: 6 }}>Examples</div>
          {g.examples.map(([main, gloss], i) => (
            <div key={i} style={{
              display: "flex", justifyContent: "space-between", padding: "0.45rem 0.7rem",
              borderRadius: 6, marginBottom: 2, flexWrap: "wrap", gap: 6,
              background: i % 2 === 0 ? "rgba(255,255,255,0.03)" : "transparent"
            }}>
              <span style={{ fontFamily: "var(--heb)", fontSize: "1.1rem" }}>{main}</span>
              <span style={{ fontSize: "0.82rem", opacity: 0.6 }}>{gloss}</span>
            </div>
          ))}
        </div>

        {/* Quiz */}
        <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: 1, opacity: 0.4, marginBottom: 10 }}>
          Practice {done && " — ✓ Completed!"}
        </div>
        {g.quiz.map((q, qi) => (
          <div key={qi} style={{
            padding: "0.8rem", borderRadius: 8, marginBottom: 8,
            background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)"
          }}>
            <div style={{ marginBottom: 8, fontWeight: 600, fontSize: "0.95rem" }}>{q.q}</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
              {q.ch.map((c, ci) => {
                let bg = "rgba(255,255,255,0.04)";
                let bdr = "rgba(255,255,255,0.08)";
                if (checked[qi]) {
                  if (c === q.a) { bg = "rgba(34,197,94,0.15)"; bdr = "#22c55e"; }
                  else if (c === answers[qi]) { bg = "rgba(239,68,68,0.15)"; bdr = "#ef4444"; }
                } else if (answers[qi] === c) { bg = "rgba(245,158,11,0.12)"; bdr = "#f59e0b"; }
                return (
                  <button key={ci} disabled={checked[qi]} onClick={() => check(qi, c)}
                    style={{
                      padding: "0.45rem", borderRadius: 6, border: `1.5px solid ${bdr}`,
                      background: bg, color: "#fff", cursor: checked[qi] ? "default" : "pointer",
                      fontSize: "0.85rem", textAlign: "left",
                      fontFamily: c.match?.(/[\u0590-\u05FF]/) ? "var(--heb)" : "inherit",
                      direction: c.match?.(/[\u0590-\u05FF]/) ? "rtl" : "ltr"
                    }}>{c}</button>
                );
              })}
            </div>
            {answers[qi] && !checked[qi] && (
              <button onClick={() => reveal(qi)} style={{
                marginTop: 6, padding: "0.35rem 0.8rem", borderRadius: 6,
                background: "#f59e0b", border: "none", color: "#000", fontWeight: 700,
                cursor: "pointer", fontSize: "0.8rem"
              }}>Check</button>
            )}
            {checked[qi] && (
              <div style={{
                marginTop: 6, fontSize: "0.8rem", padding: "0.3rem 0.5rem", borderRadius: 4,
                background: answers[qi] === q.a ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)"
              }}>{answers[qi] === q.a ? "✓ Correct!" : `Answer: ${q.a}`}</div>
            )}
          </div>
        ))}

        {/* Next/Prev navigation */}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "1.5rem" }}>
          <button disabled={lessonIdx === 0}
            onClick={() => { setLessonIdx(lessonIdx - 1); setAnswers({}); setChecked({}); }}
            style={{
              padding: "0.4rem 1rem", borderRadius: 6, background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)", color: lessonIdx === 0 ? "rgba(255,255,255,0.2)" : "#fff",
              cursor: lessonIdx === 0 ? "default" : "pointer", fontSize: "0.85rem"
            }}>← Previous</button>
          <button disabled={lessonIdx >= sectionLessons.length - 1}
            onClick={() => { setLessonIdx(lessonIdx + 1); setAnswers({}); setChecked({}); }}
            style={{
              padding: "0.4rem 1rem", borderRadius: 6,
              background: lessonIdx < sectionLessons.length - 1 ? "linear-gradient(90deg,#f59e0b,#d97706)" : "rgba(255,255,255,0.05)",
              border: "none", color: lessonIdx >= sectionLessons.length - 1 ? "rgba(255,255,255,0.2)" : "#000",
              cursor: lessonIdx >= sectionLessons.length - 1 ? "default" : "pointer",
              fontSize: "0.85rem", fontWeight: 700
            }}>Next Lesson →</button>
        </div>
      </>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// INTERLINEAR SUGYA READER
// ═══════════════════════════════════════════════════════════════
function SugyaReader({ state, setState, addXP }) {
  const [tractate, setTractate] = useState(null);
  const [sederOpen, setSederOpen] = useState(null);
  const [page, setPage] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(null);
  const [lookup, setLookup] = useState(null);
  const [lookLoading, setLookLoading] = useState(false);
  const [wordStates, setWordStates] = useState({}); // { segIdx-wordIdx: "hidden"|"shown" }
  const [labels, setLabels] = useState({});
  const [viewMode, setViewMode] = useState("interlinear"); // interlinear | hebrew | side

  const knownSet = useMemo(() => new Set(state.knownWords), [state.knownWords]);
  const srsWords = useMemo(() => new Set(Object.keys(state.srs)), [state.srs]);

  const STRUCT = [
    { l: "משנה", c: "#3b82f6", e: "📜", d: "Mishnah" },
    { l: "גמרא", c: "#8b5cf6", e: "💭", d: "Gemara" },
    { l: "קושיא", c: "#ef4444", e: "❓", d: "Question" },
    { l: "תירוץ", c: "#22c55e", e: "💡", d: "Answer" },
    { l: "ראיה", c: "#f59e0b", e: "🔎", d: "Proof" },
    { l: "ברייתא", c: "#06b6d4", e: "📋", d: "Baraita" },
    { l: "מימרא", c: "#ec4899", e: "🗣️", d: "Statement" },
  ];

  const loadPage = async (p) => {
    setPage(p); setLoading(true); setErr(null); setData(null);
    setWordStates({}); setLabels({}); setLookup(null);
    const d = await fetchText(tractate, p);
    if (d && d.he.length > 0) {
      setData(d);
      const ref = `${tractate}.${p}`;
      if (!state.explored.includes(ref)) {
        setState(prev => ({ ...prev, explored: [...prev.explored, ref] }));
        addXP(20);
      }
    } else {
      setErr("Page not found. Try a different daf — not every tractate has the same number of pages.");
    }
    setLoading(false);
  };

  // Word click: look up in dictionary & add to SRS
  const handleWord = async (word, segIdx, wordIdx) => {
    const clean = word.replace(/[^\u0590-\u05FF]/g, "").trim();
    if (!clean || clean.length < 2) return;

    // Toggle visibility
    const key = `${segIdx}-${wordIdx}`;
    setWordStates(prev => ({
      ...prev,
      [key]: prev[key] === "shown" ? "hidden" : "shown"
    }));

    setLookLoading(true); setLookup(null);
    const r = await dictLookup(clean);
    setLookup({ word: clean, entries: r });
    setLookLoading(false);

    // Add to SRS if not already there
    if (!state.srs[clean] && r && Array.isArray(r) && r.length > 0) {
      const entry = r[0];
      const def = entry.content?.senses?.[0]?.definition?.replace(/<[^>]*>/g, "").substring(0, 80) || "";
      if (def) {
        setState(prev => ({
          ...prev,
          srs: {
            ...prev.srs,
            [clean]: {
              meaning: def, transliteration: "", interval: 0, ease: 2.5,
              reps: 0, lapses: 0, nextReview: Date.now(),
              source: `${tractate} ${page}`, headword: entry.headword
            }
          }
        }));
        addXP(5);
      }
    }
  };

  // Mark word as known (always hidden in interlinear)
  const markKnown = (word) => {
    const clean = word.replace(/[^\u0590-\u05FF]/g, "").trim();
    if (clean && !knownSet.has(clean)) {
      setState(prev => ({ ...prev, knownWords: [...prev.knownWords, clean] }));
    }
  };

  // Should a word's translation be hidden?
  const isWordHidden = (word, segIdx, wordIdx) => {
    const key = `${segIdx}-${wordIdx}`;
    const clean = word.replace(/[^\u0590-\u05FF]/g, "").trim();

    // Explicit user toggle overrides
    if (wordStates[key] === "shown") return false;
    if (wordStates[key] === "hidden") return true;

    // Known words always hidden
    if (knownSet.has(clean)) return true;

    // Words in SRS with high enough reps: hidden
    const card = state.srs[clean];
    if (card && card.reps >= 3) return true;

    // Level-based hiding for common words
    if (state.level >= 3 && QUICK_GLOSS[clean] && srsWords.has(clean)) return true;

    return false;
  };

  // Get gloss for a word
  const getGloss = (word) => {
    const clean = word.replace(/[^\u0590-\u05FF]/g, "").trim();
    if (QUICK_GLOSS[clean]) return QUICK_GLOSS[clean];
    if (state.srs[clean]) return state.srs[clean].meaning;
    return null;
  };

  const handleLabel = (idx, label) => {
    setLabels(prev => ({ ...prev, [idx]: label }));
    setState(prev => ({ ...prev, totalSegmentsLabeled: (prev.totalSegmentsLabeled || 0) + 1 }));
    addXP(5);
  };

  // ─── TRACTATE PICKER ──────────────────────────────────────
  if (!tractate) {
    return (
      <div>
        <div style={{
          padding: "1rem", marginBottom: "1.25rem", borderRadius: 10,
          background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.12)",
          fontSize: "0.9rem", lineHeight: 1.7
        }}>
          📜 <strong>Interlinear Reader:</strong> Each Aramaic word shows its meaning underneath.
          Tap a word to look it up in the Jastrow Dictionary — it automatically gets added to your SRS review deck.
          Words you know well become hidden, challenging you to read more independently as you level up.
        </div>
        {Object.entries(BAVLI).map(([seder, { emoji, t: tracts }]) => (
          <div key={seder} style={{ marginBottom: 6 }}>
            <div onClick={() => setSederOpen(sederOpen === seder ? null : seder)}
              style={{
                padding: "0.65rem 0.9rem", borderRadius: 8, cursor: "pointer",
                background: sederOpen === seder ? "rgba(245,158,11,0.1)" : "rgba(255,255,255,0.03)",
                border: `1px solid ${sederOpen === seder ? "rgba(245,158,11,0.2)" : "rgba(255,255,255,0.06)"}`,
                display: "flex", justifyContent: "space-between", transition: "all 0.2s"
              }}>
              <span>{emoji} {seder}</span>
              <span style={{ opacity: 0.4, fontSize: "0.8rem" }}>{tracts.length}</span>
            </div>
            {sederOpen === seder && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(120px,1fr))", gap: 5, padding: "6px 0 6px 6px" }}>
                {tracts.map(t => {
                  const exp = state.explored.some(r => r.startsWith(t));
                  return (
                    <button key={t} onClick={() => { setTractate(t); setPage(null); setData(null); }}
                      style={{
                        padding: "0.5rem", borderRadius: 6, cursor: "pointer",
                        background: exp ? "rgba(34,197,94,0.08)" : "rgba(255,255,255,0.03)",
                        border: `1px solid ${exp ? "rgba(34,197,94,0.2)" : "rgba(255,255,255,0.06)"}`,
                        color: "#fff"
                      }}>
                      <div style={{ fontFamily: "var(--heb)", fontSize: "1rem" }}>{HEB[t]}</div>
                      <div style={{ fontSize: "0.7rem", opacity: 0.4 }}>{t}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }

  // ─── PAGE PICKER ──────────────────────────────────────────
  if (!page || !data) {
    const pages = [];
    for (let i = 2; i <= 185; i++) { pages.push(`${i}a`, `${i}b`); }
    return (
      <div>
        <button onClick={() => { setTractate(null); setSederOpen(null); }}
          style={{ padding: "0.3rem 0.7rem", borderRadius: 6, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", cursor: "pointer", marginBottom: "1rem", fontSize: "0.8rem" }}>
          ← Back</button>
        <h3 style={{ fontSize: "1.2rem", marginBottom: 8 }}>
          <span style={{ fontFamily: "var(--heb)" }}>{HEB[tractate]}</span>
          <span style={{ opacity: 0.4, fontSize: "0.9rem", marginLeft: 8 }}>{tractate}</span>
        </h3>
        {loading && <div style={{ padding: "2rem", textAlign: "center", opacity: 0.4 }}>Loading...</div>}
        {err && <div style={{ padding: "0.8rem", background: "rgba(239,68,68,0.1)", borderRadius: 8, marginBottom: 10, fontSize: "0.85rem" }}>{err}</div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(42px,1fr))", gap: 3 }}>
          {pages.map(p => {
            const exp = state.explored.includes(`${tractate}.${p}`);
            return (
              <button key={p} onClick={() => loadPage(p)}
                style={{
                  padding: "0.3rem", borderRadius: 4, fontSize: "0.75rem", cursor: "pointer",
                  background: exp ? "rgba(34,197,94,0.12)" : "rgba(255,255,255,0.03)",
                  border: `1px solid ${exp ? "rgba(34,197,94,0.2)" : "rgba(255,255,255,0.06)"}`,
                  color: exp ? "#4ade80" : "rgba(255,255,255,0.6)"
                }}>{p}</button>
            );
          })}
        </div>
      </div>
    );
  }

  // ─── INTERLINEAR READER ───────────────────────────────────
  return (
    <div>
      <div style={{ display: "flex", gap: 5, marginBottom: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button onClick={() => { setData(null); setPage(null); }}
          style={{ padding: "0.25rem 0.6rem", borderRadius: 5, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", cursor: "pointer", fontSize: "0.75rem" }}>← Pages</button>
        <button onClick={() => { setTractate(null); setData(null); setPage(null); }}
          style={{ padding: "0.25rem 0.6rem", borderRadius: 5, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", cursor: "pointer", fontSize: "0.75rem" }}>← Tractates</button>

        {/* View mode toggle */}
        <div style={{ marginLeft: "auto", display: "flex", gap: 3 }}>
          {[{id:"interlinear",l:"Interlinear"},{id:"hebrew",l:"Hebrew Only"},{id:"side",l:"Side by Side"}].map(v => (
            <button key={v.id} onClick={() => setViewMode(v.id)}
              style={{
                padding: "0.2rem 0.5rem", borderRadius: 4, fontSize: "0.7rem",
                border: `1px solid ${viewMode === v.id ? "#fbbf24" : "rgba(255,255,255,0.1)"}`,
                background: viewMode === v.id ? "rgba(245,158,11,0.1)" : "transparent",
                color: viewMode === v.id ? "#fbbf24" : "rgba(255,255,255,0.5)", cursor: "pointer"
              }}>{v.l}</button>
          ))}
        </div>
      </div>

      <div style={{ fontFamily: "var(--heb)", fontSize: "1.1rem", textAlign: "center", marginBottom: 10, opacity: 0.8 }}>
        {data.heRef}
      </div>

      {/* Structure legend */}
      <div style={{ display: "flex", gap: 4, marginBottom: 10, flexWrap: "wrap" }}>
        {STRUCT.map(s => (
          <span key={s.l} style={{ padding: "1px 6px", borderRadius: 4, fontSize: "0.65rem", border: `1px solid ${s.c}`, color: s.c }}>{s.e} {s.d}</span>
        ))}
      </div>

      {/* Content */}
      <div style={{ display: "grid", gridTemplateColumns: lookup || lookLoading ? "1fr 260px" : "1fr", gap: 10 }}>
        <div>
          {data.he.map((seg, si) => {
            const he = stripHtml(seg);
            const en = data.en[si] ? stripHtml(data.en[si]) : "";
            if (!he) return null;
            const lbl = labels[si];
            const lblInfo = STRUCT.find(s => s.l === lbl);
            const words = he.split(/\s+/).filter(Boolean);

            // Build parallel English words (rough alignment)
            const enWords = en ? en.split(/\s+/) : [];

            return (
              <div key={si} style={{
                padding: "0.6rem", marginBottom: 5, borderRadius: 6,
                borderLeft: lblInfo ? `3px solid ${lblInfo.c}` : "3px solid transparent",
                background: "rgba(255,255,255,0.02)"
              }}>
                {/* Segment header */}
                <div style={{ display: "flex", gap: 4, marginBottom: 6, alignItems: "center" }}>
                  <span style={{ fontSize: "0.6rem", padding: "1px 4px", borderRadius: 3, background: "rgba(255,255,255,0.08)", opacity: 0.5 }}>{si + 1}</span>
                  <select value={labels[si] || ""} onChange={e => handleLabel(si, e.target.value)}
                    style={{
                      fontSize: "0.65rem", padding: "1px 3px", borderRadius: 3,
                      background: "rgba(0,0,0,0.3)", border: `1px solid ${lblInfo ? lblInfo.c : "rgba(255,255,255,0.1)"}`,
                      color: lblInfo ? lblInfo.c : "rgba(255,255,255,0.4)", cursor: "pointer"
                    }}>
                    <option value="">🏷️ Label</option>
                    {STRUCT.map(s => <option key={s.l} value={s.l}>{s.e} {s.d}</option>)}
                  </select>
                </div>

                {/* INTERLINEAR VIEW */}
                {viewMode === "interlinear" && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", direction: "rtl", justifyContent: "flex-start" }}>
                    {words.map((w, wi) => {
                      const clean = w.replace(/[^\u0590-\u05FF]/g, "").trim();
                      const gloss = getGloss(clean);
                      const hidden = isWordHidden(w, si, wi);
                      const isKnown = knownSet.has(clean);

                      return (
                        <div key={wi}
                          onClick={() => handleWord(w, si, wi)}
                          onDoubleClick={() => markKnown(w)}
                          style={{
                            display: "flex", flexDirection: "column", alignItems: "center",
                            cursor: "pointer", padding: "2px 4px", borderRadius: 4,
                            transition: "background 0.15s", minWidth: 30,
                            background: isKnown ? "rgba(34,197,94,0.05)" : "transparent"
                          }}
                          onMouseOver={e => e.currentTarget.style.background = "rgba(245,158,11,0.12)"}
                          onMouseOut={e => e.currentTarget.style.background = isKnown ? "rgba(34,197,94,0.05)" : "transparent"}
                          title={isKnown ? "Known word (double-click to unmark)" : "Click to look up, double-click to mark as known"}
                        >
                          <span style={{ fontFamily: "var(--heb)", fontSize: "1.2rem", lineHeight: 1.3 }}>{w}</span>
                          {gloss && (
                            <span style={{
                              fontSize: "0.6rem", color: hidden ? "transparent" : "rgba(255,255,255,0.45)",
                              background: hidden ? "rgba(255,255,255,0.08)" : "transparent",
                              borderRadius: 2, padding: hidden ? "1px 8px" : 0,
                              lineHeight: 1.3, textAlign: "center", direction: "ltr",
                              maxWidth: 80, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis",
                              transition: "all 0.2s", cursor: "pointer"
                            }}>{gloss}</span>
                          )}
                          {!gloss && (
                            <span style={{ fontSize: "0.6rem", opacity: 0.2, lineHeight: 1.3 }}>·</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* HEBREW ONLY VIEW */}
                {viewMode === "hebrew" && (
                  <div style={{ fontFamily: "var(--heb)", fontSize: "1.2rem", lineHeight: 2.1, direction: "rtl", textAlign: "right" }}>
                    {words.map((w, wi) => (
                      <span key={wi} onClick={() => handleWord(w, si, wi)}
                        style={{ cursor: "pointer", padding: "1px 2px", borderRadius: 3, display: "inline-block" }}
                        onMouseOver={e => e.target.style.background = "rgba(245,158,11,0.15)"}
                        onMouseOut={e => e.target.style.background = "transparent"}
                      >{w} </span>
                    ))}
                  </div>
                )}

                {/* SIDE BY SIDE VIEW */}
                {viewMode === "side" && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div style={{ fontFamily: "var(--heb)", fontSize: "1.15rem", lineHeight: 2, direction: "rtl", textAlign: "right" }}>
                      {words.map((w, wi) => (
                        <span key={wi} onClick={() => handleWord(w, si, wi)}
                          style={{ cursor: "pointer", padding: "1px 2px", borderRadius: 3, display: "inline-block" }}
                          onMouseOver={e => e.target.style.background = "rgba(245,158,11,0.15)"}
                          onMouseOut={e => e.target.style.background = "transparent"}
                        >{w} </span>
                      ))}
                    </div>
                    <div style={{ fontSize: "0.85rem", lineHeight: 1.7, opacity: 0.7, alignSelf: "start" }}>
                      {en || <span style={{ fontStyle: "italic", opacity: 0.4 }}>No translation available</span>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Dictionary sidebar */}
        {(lookup || lookLoading) && (
          <div style={{
            position: "sticky", top: 10, alignSelf: "start", padding: "0.8rem",
            borderRadius: 8, background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.08)", maxHeight: "80vh", overflowY: "auto"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: "0.65rem", textTransform: "uppercase", letterSpacing: 1, opacity: 0.4 }}>📖 Jastrow</span>
              <span onClick={() => setLookup(null)} style={{ cursor: "pointer", opacity: 0.4 }}>✕</span>
            </div>
            {lookLoading && <div style={{ padding: "1rem", textAlign: "center", opacity: 0.4 }}>Looking up...</div>}
            {lookup && (
              <div>
                <div style={{
                  fontSize: "1.8rem", fontFamily: "var(--heb)", textAlign: "center",
                  direction: "rtl", marginBottom: 6, padding: "0.3rem",
                  background: "rgba(255,255,255,0.04)", borderRadius: 6
                }}>{lookup.word}</div>
                {state.srs[lookup.word] && (
                  <div style={{ fontSize: "0.7rem", textAlign: "center", color: "#4ade80", marginBottom: 6 }}>
                    ✓ In your review deck
                  </div>
                )}
                <button onClick={() => markKnown(lookup.word)}
                  style={{
                    width: "100%", padding: "0.3rem", borderRadius: 5, border: "1px solid rgba(34,197,94,0.3)",
                    background: knownSet.has(lookup.word) ? "rgba(34,197,94,0.15)" : "transparent",
                    color: "#4ade80", fontSize: "0.75rem", cursor: "pointer", marginBottom: 8
                  }}>{knownSet.has(lookup.word) ? "✓ Marked as Known" : "Mark as Known (hide translation)"}</button>
                {lookup.entries && Array.isArray(lookup.entries) && lookup.entries.length > 0 ? (
                  lookup.entries.map((e, i) => (
                    <div key={i} style={{ marginBottom: 6 }}>
                      <div style={{ fontFamily: "var(--heb)", fontSize: "1rem", direction: "rtl" }}>{e.headword}</div>
                      <div style={{ fontSize: "0.6rem", opacity: 0.3 }}>{e.parent_lexicon}</div>
                      {e.content?.senses?.map((s, j) => (
                        <div key={j} style={{ fontSize: "0.78rem", lineHeight: 1.5, marginTop: 3 }}
                          dangerouslySetInnerHTML={{ __html: s.definition }} />
                      ))}
                    </div>
                  ))
                ) : (
                  <div style={{ opacity: 0.4, fontStyle: "italic", fontSize: "0.8rem" }}>No entry found. Try the root form.</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// ACHIEVEMENTS
// ═══════════════════════════════════════════════════════════════
function Trophies({ state }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))", gap: 8 }}>
      {ACHIEVEMENTS.map(a => {
        const ok = state.achievements.includes(a.id);
        return (
          <div key={a.id} style={{
            padding: "0.7rem", borderRadius: 8,
            background: ok ? "rgba(245,158,11,0.08)" : "rgba(255,255,255,0.02)",
            border: `1px solid ${ok ? "rgba(245,158,11,0.2)" : "rgba(255,255,255,0.04)"}`,
            opacity: ok ? 1 : 0.35
          }}>
            <span style={{ fontSize: "1.3rem" }}>{ok ? a.icon : "🔒"}</span>
            <div style={{ fontWeight: 700, fontSize: "0.85rem", marginTop: 3 }}>{a.title}</div>
            <div style={{ fontSize: "0.75rem", opacity: 0.6 }}>{a.desc}</div>
          </div>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [state, _setState] = useState(() => load() || { ...DEFAULT_STATE });
  const [section, setSection] = useState("srs");
  const [toast, setToast] = useState(null);

  const setState = (updater) => {
    _setState(prev => {
      const next = typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
      save(next);
      return next;
    });
  };

  // Streak
  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    if (state.lastPlayDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
      setState(prev => ({
        ...prev,
        streak: prev.lastPlayDate === yesterday ? prev.streak + 1 : 1,
        lastPlayDate: today
      }));
    }
  }, []);

  // Achievements
  useEffect(() => {
    for (const a of ACHIEVEMENTS) {
      if (!state.achievements.includes(a.id) && a.req(state)) {
        setState(prev => ({ ...prev, achievements: [...prev.achievements, a.id] }));
        setToast(`${a.icon} Achievement: ${a.title}`);
      }
    }
  }, [state.totalReviews, state.srs, state.explored, state.streak, state.level, state.grammarDone]);

  const addXP = useCallback((amt) => {
    setState(prev => {
      let xp = prev.xp + amt;
      let level = prev.level;
      while (xp >= xpForLevel(level)) level++;
      if (level > prev.level) setToast(`🎉 Level ${level}: ${getTitle(level)}`);
      return { ...prev, xp, level };
    });
  }, []);

  const due = getDueCards(state.srs).length;

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(180deg,#0c0c18 0%,#151528 50%,#1a1a30 100%)",
      color: "#ddd8d0", fontFamily: "'Segoe UI',system-ui,sans-serif",
      "--heb": "'Noto Sans Hebrew','SBL Hebrew',sans-serif"
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Hebrew:wght@400;600;700;800&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        @keyframes toast{0%{opacity:0;transform:translate(-50%,-20px)}10%{opacity:1;transform:translate(-50%,0)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-10px)}}
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        button{font-family:inherit}
        button:hover{filter:brightness(1.1)}
        input:focus,select:focus{outline:2px solid #f59e0b;outline-offset:-1px}
        ::selection{background:rgba(245,158,11,0.3)}
        ::-webkit-scrollbar{width:4px}
        ::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.12);border-radius:2px}
      `}</style>

      {toast && <Toast text={toast} onDone={() => setToast(null)} />}

      {/* Header */}
      <header style={{ padding: "0.8rem 1.2rem", borderBottom: "1px solid rgba(255,255,255,0.06)", background: "rgba(0,0,0,0.2)" }}>
        <div style={{ maxWidth: 900, margin: "0 auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
            <span style={{ fontSize: "1.3rem", fontWeight: 800 }}>
              <span style={{ fontFamily: "var(--heb)" }}>בית מדרש</span>
              <span style={{ background: "linear-gradient(90deg,#f59e0b,#fbbf24)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", marginLeft: 5, fontSize: "0.9rem" }}>QUEST</span>
            </span>
            {state.streak >= 1 && (
              <span style={{ padding: "2px 8px", borderRadius: 10, fontSize: "0.7rem", fontWeight: 700, background: state.streak >= 7 ? "#7c3aed" : state.streak >= 3 ? "#ea580c" : "#555", color: "#fff" }}>
                🔥 {state.streak}d
              </span>
            )}
          </div>
          <XPBar xp={state.xp} level={state.level} />
          <nav style={{ display: "flex", gap: 3, marginTop: 10, flexWrap: "wrap" }}>
            {[
              { id: "srs", l: "Review", i: "⚡", badge: due > 0 ? due : null },
              { id: "grammar", l: "Grammar", i: "📐" },
              { id: "reader", l: "Read Talmud", i: "📜" },
              { id: "trophies", l: "Trophies", i: "🏆" },
            ].map(s => (
              <button key={s.id} onClick={() => setSection(s.id)}
                style={{
                  padding: "0.4rem 0.75rem", borderRadius: 6, fontSize: "0.8rem", fontWeight: 600,
                  background: section === s.id ? "rgba(245,158,11,0.15)" : "rgba(255,255,255,0.03)",
                  border: `1.5px solid ${section === s.id ? "#f59e0b" : "rgba(255,255,255,0.06)"}`,
                  color: section === s.id ? "#fbbf24" : "rgba(255,255,255,0.5)",
                  cursor: "pointer", position: "relative"
                }}>
                {s.i} {s.l}
                {s.badge && (
                  <span style={{
                    position: "absolute", top: -4, right: -4,
                    background: "#ef4444", color: "#fff", fontSize: "0.6rem",
                    fontWeight: 800, padding: "1px 5px", borderRadius: 8, minWidth: 16, textAlign: "center"
                  }}>{s.badge}</span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main style={{ maxWidth: 900, margin: "0 auto", padding: "1.2rem" }}>
        {section === "srs" && <SRSReview state={state} setState={setState} addXP={addXP} />}
        {section === "grammar" && <GrammarScreen state={state} setState={setState} addXP={addXP} />}
        {section === "reader" && <SugyaReader state={state} setState={setState} addXP={addXP} />}
        {section === "trophies" && <Trophies state={state} />}
      </main>

      <footer style={{ textAlign: "center", padding: "1.2rem", fontSize: "0.7rem", opacity: 0.3, borderTop: "1px solid rgba(255,255,255,0.04)", marginTop: "1.5rem" }}>
        Texts: <a href="https://www.sefaria.org" target="_blank" rel="noreferrer" style={{ color: "#fbbf24" }}>Sefaria</a> · Dictionary: Jastrow · Full Bavli
      </footer>
    </div>
  );
}
