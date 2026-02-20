import { useState, useCallback, useMemo } from "react";

// ═══════════════════════════════════════════════════════
//  PARASHAT TERUMAH — Torah Study App
//  Interlinear Reader · Vocab Trainer · Quizzes
// ═══════════════════════════════════════════════════════

const F = {
  h: "'Crimson Pro', 'Georgia', serif",
  b: "'DM Sans', 'Segoe UI', sans-serif",
  heb: "'Frank Ruhl Libre', 'David', 'Times New Roman', serif"
};

const FONT_LINKS = [
  "https://fonts.googleapis.com/css2?family=Crimson+Pro:wght@400;500;600;700&family=DM+Sans:wght@400;500;600;700&family=Frank+Ruhl+Libre:wght@400;500;700&display=swap"
];

// ═══ COLOR PALETTE — Inspired by Mishkan materials ═══
const PAL = {
  gold: "#C5973E",
  blue: "#3D6B8E",
  crimson: "#A04050",
  cedar: "#7A5C3E",
  linen: "#FAF6F0",
  parchment: "#F0EBE0",
  ink: "#2A2118",
  muted: "#8B7D6B",
  border: "#D8D0C4",
  success: "#4A8B6A",
  error: "#B85450",
};

// ═══ DIFFICULTY LEVELS ═══
const LEVELS = {
  1: { label: "Beginner", emoji: "🕯️", color: PAL.gold, desc: "Basic Mishkan vocabulary" },
  2: { label: "Intermediate", emoji: "⚒️", color: PAL.blue, desc: "Construction & grammar" },
  3: { label: "Advanced", emoji: "🏛️", color: PAL.crimson, desc: "Architectural terms & binyanim" },
};

// ═══ ONBOARDING QUIZ — 10 questions ═══
const QUIZ = [
  { id:"q1", cat:"Vocabulary", dif:1, q:"What does תְּרוּמָה (terumah) mean?", o:["Blessing","Offering / Contribution","Commandment","Judgment"], a:1, ex:"תְּרוּמָה = 'offering/contribution' — from root ר.ו.מ meaning 'to raise up.' The parashah opens with God asking Israel to raise up gifts for the Mishkan." },
  { id:"q2", cat:"Vocabulary", dif:1, q:"What does מִקְדָּשׁ (mikdash) mean?", o:["Palace","Sanctuary","Altar","Tent"], a:1, ex:"מִקְדָּשׁ = 'sanctuary' — from root ק.ד.שׁ (holy). God says: 'Make Me a sanctuary that I may dwell among them.'" },
  { id:"q3", cat:"Grammar", dif:1, q:"The prefix וְ (ve-) at the start of וְעָשׂוּ means:", o:["From","The","And","To"], a:2, ex:"Vav conjunction = 'and.' וְעָשׂוּ = 'and they shall make.' This vav is everywhere in Terumah, linking each building instruction." },
  { id:"q4", cat:"Vocabulary", dif:1, q:"What does זָהָב (zahav) mean?", o:["Silver","Copper","Gold","Wood"], a:2, ex:"זָהָב = 'gold' — the most precious material donated for the Mishkan. Appears over 25 times in Terumah!" },
  { id:"q5", cat:"Grammar", dif:2, q:"In תַּעֲשׂוּ ('you shall make'), what does the תּ prefix indicate?", o:["Past tense","2nd person ('you')","Passive","Noun form"], a:1, ex:"The tav prefix marks 2nd person — 'you shall make.' Terumah is full of these direct divine commands to Israel." },
  { id:"q6", cat:"Vocabulary", dif:2, q:"What does the root ש.כ.נ (sh-kh-n) mean?", o:["To build","To dwell","To offer","To measure"], a:1, ex:"ש.כ.נ = 'to dwell' — this is the root of מִשְׁכָּן (Mishkan/Tabernacle) and שְׁכִינָה (God's dwelling presence)." },
  { id:"q7", cat:"Grammar", dif:2, q:"The suffix ־ִים (im) on כְּרוּבִים indicates:", o:["Feminine plural","Construct state","Masculine plural","Possessive"], a:2, ex:"The ־ִים ending marks masculine plural. כְּרוּבִים = 'cherubim' (two of them atop the Ark cover)." },
  { id:"q8", cat:"Vocabulary", dif:2, q:"What does אָרוֹן (aron) mean?", o:["Table","Altar","Ark / Chest","Curtain"], a:2, ex:"אָרוֹן = 'ark/chest' — the Aron HaKodesh holds the stone tablets. It's the first vessel God commands to build." },
  { id:"q9", cat:"Grammar", dif:3, q:"In וְצִפִּיתָ ('and you shall overlay'), what binyan (verb pattern) is this?", o:["Qal (simple)","Piel (intensive)","Hifil (causative)","Nifal (passive)"], a:1, ex:"וְצִפִּיתָ is Piel — the intensive form of צ.פ.ה. Piel intensifies the action: not just 'cover' but 'overlay thoroughly.' Terumah uses many Piel verbs for precise construction." },
  { id:"q10", cat:"Grammar", dif:3, q:"The word מְנוֹרָה comes from root נ.ו.ר. What type of noun pattern (mishkal) is this?", o:["A feminine tool/instrument noun","An abstract quality","A place noun","An agent noun"], a:0, ex:"מְנוֹרָה follows the מְקַטְלָה pattern — a feminine instrument noun. Root נ.ו.ר = 'light,' so מְנוֹרָה = 'the thing that gives light' — the lampstand." },
];

// ═══ 10 KEY VERSES WITH INTERLINEAR DATA ═══
const VERSES = [
  {
    ref: "שמות כה:ב", refEn: "Shemot 25:2",
    fullText: "דַּבֵּר אֶל־בְּנֵי יִשְׂרָאֵל וְיִקְחוּ־לִי תְּרוּמָה",
    translation: "Speak to the children of Israel and let them take for Me an offering",
    words: [
      { hebrew:"דַּבֵּר", translit:"daber", english:"Speak", shoresh:"ד.ב.ר", pos:"verb", grammar:"Piel imperative, masc. sg. Root ד.ב.ר = 'to speak.' Piel intensifies: not casual speech but formal declaration.", color:"#C5973E" },
      { hebrew:"אֶל", translit:"el", english:"to", shoresh:"—", pos:"preposition", grammar:"Preposition 'to/toward.' Directs the speech to its recipients.", color:"#B8AFA0" },
      { hebrew:"בְּנֵי", translit:"bnei", english:"children of", shoresh:"ב.נ.ה", pos:"noun", grammar:"Construct plural of בֵּן (son). בְּנֵי יִשְׂרָאֵל = 'children of Israel' — classic smichut (construct).", color:"#3D6B8E" },
      { hebrew:"יִשְׂרָאֵל", translit:"Yisrael", english:"Israel", shoresh:"—", pos:"proper noun", grammar:"The name Israel — here the entire nation, not just the patriarch.", color:"#3D6B8E" },
      { hebrew:"וְיִקְחוּ", translit:"veyikchu", english:"and let them take", shoresh:"ל.ק.ח", pos:"verb", grammar:"Vav + Qal imperfect 3mp. Root ל.ק.ח = 'to take.' Note: God says 'take' not 'give' — the offering elevates the giver.", color:"#C5973E" },
      { hebrew:"לִי", translit:"li", english:"for Me", shoresh:"—", pos:"preposition", grammar:"Preposition לְ (for) + first person suffix. 'For Me' — God Himself is the recipient.", color:"#A04050" },
      { hebrew:"תְּרוּמָה", translit:"terumah", english:"an offering", shoresh:"ר.ו.מ", pos:"noun", grammar:"Feminine noun from ר.ו.מ = 'to raise up.' An offering is literally something 'raised up' and set apart.", color:"#C5973E" },
    ]
  },
  {
    ref: "שמות כה:ח", refEn: "Shemot 25:8",
    fullText: "וְעָשׂוּ לִי מִקְדָּשׁ וְשָׁכַנְתִּי בְּתוֹכָם",
    translation: "And let them make Me a sanctuary, that I may dwell among them",
    words: [
      { hebrew:"וְעָשׂוּ", translit:"ve'asu", english:"And let them make", shoresh:"ע.שׂ.ה", pos:"verb", grammar:"Vav + Qal perfect 3mp (with vav-hahipuch → future). Root ע.שׂ.ה = 'to make/do.' THE key verb of Terumah — building the Mishkan.", color:"#C5973E" },
      { hebrew:"לִי", translit:"li", english:"for Me", shoresh:"—", pos:"preposition", grammar:"'For Me' — the Mishkan is God's dwelling, built at His request.", color:"#A04050" },
      { hebrew:"מִקְדָּשׁ", translit:"mikdash", english:"a sanctuary", shoresh:"ק.ד.שׁ", pos:"noun", grammar:"Noun from root ק.ד.שׁ = 'holy.' Pattern מִקְטָל = place noun. A מִקְדָּשׁ is 'a place of holiness.'", color:"#3D6B8E" },
      { hebrew:"וְשָׁכַנְתִּי", translit:"veshakhanti", english:"and I will dwell", shoresh:"ש.כ.נ", pos:"verb", grammar:"Vav + Qal perfect 1cs. Root ש.כ.נ = 'to dwell.' Same root as מִשְׁכָּן (Tabernacle) and שְׁכִינָה (Divine Presence).", color:"#A04050" },
      { hebrew:"בְּתוֹכָם", translit:"betokham", english:"among them", shoresh:"ת.ו.כ", pos:"preposition", grammar:"בְּתוֹךְ (in the midst of) + הֶם (them). Rashi: 'among them' — not 'in it.' God dwells among the people, not in a building.", color:"#7A5C3E" },
    ]
  },
  {
    ref: "שמות כה:י", refEn: "Shemot 25:10",
    fullText: "וְעָשׂוּ אֲרוֹן עֲצֵי שִׁטִּים",
    translation: "And they shall make an ark of acacia wood",
    words: [
      { hebrew:"וְעָשׂוּ", translit:"ve'asu", english:"And they shall make", shoresh:"ע.שׂ.ה", pos:"verb", grammar:"Vav + Qal perfect 3mp. ע.שׂ.ה again — 'make.' The Ark is the first vessel commanded.", color:"#C5973E" },
      { hebrew:"אֲרוֹן", translit:"aron", english:"an ark", shoresh:"א.ר.נ", pos:"noun", grammar:"Masculine noun = 'chest/ark.' The אֲרוֹן holds the luchot (tablets). The holiest object in the Mishkan.", color:"#3D6B8E" },
      { hebrew:"עֲצֵי", translit:"atzei", english:"wood of", shoresh:"ע.צ.ה", pos:"noun", grammar:"Construct plural of עֵץ = 'tree/wood.' עֲצֵי שִׁטִּים = 'wood of acacias' — smichut (construct chain).", color:"#7A5C3E" },
      { hebrew:"שִׁטִּים", translit:"shittim", english:"acacia", shoresh:"שׁ.ט.ה", pos:"noun", grammar:"Plural of שִׁטָּה = 'acacia tree.' The desert wood used for the Mishkan's frame — light yet durable.", color:"#7A5C3E" },
    ]
  },
  {
    ref: "שמות כה:יא", refEn: "Shemot 25:11",
    fullText: "וְצִפִּיתָ אֹתוֹ זָהָב טָהוֹר מִבַּיִת וּמִחוּץ תְּצַפֶּנּוּ",
    translation: "And you shall overlay it with pure gold, inside and outside you shall overlay it",
    words: [
      { hebrew:"וְצִפִּיתָ", translit:"vetzipita", english:"And you shall overlay", shoresh:"צ.פ.ה", pos:"verb", grammar:"Piel perfect 2ms + vav. Root צ.פ.ה = 'to cover/overlay.' Piel intensifies — 'overlay thoroughly.'", color:"#C5973E" },
      { hebrew:"אֹתוֹ", translit:"oto", english:"it", shoresh:"—", pos:"particle", grammar:"Direct object marker אֵת + 3ms suffix = 'it' (the Ark).", color:"#B8AFA0" },
      { hebrew:"זָהָב", translit:"zahav", english:"gold", shoresh:"ז.ה.ב", pos:"noun", grammar:"'Gold' — the most common material word in Terumah. Appears 25+ times.", color:"#C5973E" },
      { hebrew:"טָהוֹר", translit:"tahor", english:"pure", shoresh:"ט.ה.ר", pos:"adjective", grammar:"Adjective = 'pure/clean.' זָהָב טָהוֹר = 'pure gold' — adjective follows its noun in Hebrew.", color:"#C5973E" },
      { hebrew:"מִבַּיִת", translit:"mibayit", english:"inside", shoresh:"ב.י.ת", pos:"preposition", grammar:"מִן (from) + בַּיִת (house/inside). 'From within' — the Ark is gold inside too.", color:"#7A5C3E" },
      { hebrew:"וּמִחוּץ", translit:"umichutz", english:"and outside", shoresh:"ח.ו.צ", pos:"preposition", grammar:"And + from + outside. The Ark has three layers: gold, wood, gold.", color:"#7A5C3E" },
      { hebrew:"תְּצַפֶּנּוּ", translit:"tetzapenu", english:"you shall overlay it", shoresh:"צ.פ.ה", pos:"verb", grammar:"Piel imperfect 2ms + 3ms suffix. Same root צ.פ.ה repeated — emphasizing the thorough double covering.", color:"#C5973E" },
    ]
  },
  {
    ref: "שמות כה:יח", refEn: "Shemot 25:18",
    fullText: "וְעָשִׂיתָ שְׁנַיִם כְּרוּבִים זָהָב",
    translation: "And you shall make two cherubim of gold",
    words: [
      { hebrew:"וְעָשִׂיתָ", translit:"ve'asita", english:"And you shall make", shoresh:"ע.שׂ.ה", pos:"verb", grammar:"Qal perfect 2ms + vav. ע.שׂ.ה shifts to singular 'you' — Betzalel personally crafts the cherubim.", color:"#C5973E" },
      { hebrew:"שְׁנַיִם", translit:"shnayim", english:"two", shoresh:"שׁ.נ.י", pos:"number", grammar:"Cardinal number = 'two.' Always two cherubim — they face each other, representing relationship.", color:"#3D6B8E" },
      { hebrew:"כְּרוּבִים", translit:"keruvim", english:"cherubim", shoresh:"כ.ר.ב", pos:"noun", grammar:"Masculine plural. Angelic winged figures atop the kapporet. The ־ִים ending marks masc. plural.", color:"#A04050" },
      { hebrew:"זָהָב", translit:"zahav", english:"of gold", shoresh:"ז.ה.ב", pos:"noun", grammar:"'Gold' — the cherubim are hammered from a single piece of pure gold (מִקְשָׁה).", color:"#C5973E" },
    ]
  },
  {
    ref: "שמות כה:כג", refEn: "Shemot 25:23",
    fullText: "וְעָשִׂיתָ שֻׁלְחָן עֲצֵי שִׁטִּים",
    translation: "And you shall make a table of acacia wood",
    words: [
      { hebrew:"וְעָשִׂיתָ", translit:"ve'asita", english:"And you shall make", shoresh:"ע.שׂ.ה", pos:"verb", grammar:"Qal perfect 2ms + vav. Same construction — each vessel begins with וְעָשִׂיתָ, a divine architectural command.", color:"#C5973E" },
      { hebrew:"שֻׁלְחָן", translit:"shulchan", english:"a table", shoresh:"שׁ.ל.ח", pos:"noun", grammar:"Masculine noun = 'table.' Related to root שׁ.ל.ח (to send) — the table 'sends forth' sustenance. Held the lechem hapanim.", color:"#3D6B8E" },
      { hebrew:"עֲצֵי", translit:"atzei", english:"wood of", shoresh:"ע.צ.ה", pos:"noun", grammar:"Construct plural of עֵץ. Same smichut pattern as the Ark verse — עֲצֵי שִׁטִּים.", color:"#7A5C3E" },
      { hebrew:"שִׁטִּים", translit:"shittim", english:"acacia", shoresh:"שׁ.ט.ה", pos:"noun", grammar:"Acacia wood again — the structural backbone of every Mishkan vessel.", color:"#7A5C3E" },
    ]
  },
  {
    ref: "שמות כה:לא", refEn: "Shemot 25:31",
    fullText: "וְעָשִׂיתָ מְנֹרַת זָהָב טָהוֹר מִקְשָׁה תֵּעָשֶׂה הַמְּנוֹרָה",
    translation: "And you shall make a menorah of pure gold; of hammered work shall the menorah be made",
    words: [
      { hebrew:"וְעָשִׂיתָ", translit:"ve'asita", english:"And you shall make", shoresh:"ע.שׂ.ה", pos:"verb", grammar:"The familiar opening — every vessel begins with this divine 'and you shall make.'", color:"#C5973E" },
      { hebrew:"מְנֹרַת", translit:"menorat", english:"a menorah of", shoresh:"נ.ו.ר", pos:"noun", grammar:"Construct form of מְנוֹרָה. When a feminine noun enters smichut, the ־ָה ending becomes ־ַת. Root נ.ו.ר = 'light.'", color:"#3D6B8E" },
      { hebrew:"זָהָב", translit:"zahav", english:"gold", shoresh:"ז.ה.ב", pos:"noun", grammar:"Gold — the menorah is entirely gold, unlike the Ark which is wood overlaid.", color:"#C5973E" },
      { hebrew:"טָהוֹר", translit:"tahor", english:"pure", shoresh:"ט.ה.ר", pos:"adjective", grammar:"'Pure' — modifies זָהָב. Same phrase זָהָב טָהוֹר as the Ark verse.", color:"#C5973E" },
      { hebrew:"מִקְשָׁה", translit:"mikshah", english:"of hammered work", shoresh:"ק.שׁ.ה", pos:"noun", grammar:"Noun = 'hammered piece.' From root ק.שׁ.ה (hard/difficult). The menorah is beaten from one solid block — the hardest craft in the Mishkan.", color:"#A04050" },
      { hebrew:"תֵּעָשֶׂה", translit:"te'aseh", english:"shall be made", shoresh:"ע.שׂ.ה", pos:"verb", grammar:"Nifal imperfect 3fs — PASSIVE! 'It shall be made.' Midrash: the menorah was so hard to make that God made it Himself.", color:"#A04050" },
      { hebrew:"הַמְּנוֹרָה", translit:"hamenorah", english:"the menorah", shoresh:"נ.ו.ר", pos:"noun", grammar:"Definite form with הַ. Now we see the full form מְנוֹרָה (not construct). Article הַ + instrument noun.", color:"#3D6B8E" },
    ]
  },
  {
    ref: "שמות כו:א", refEn: "Shemot 26:1",
    fullText: "וְאֶת־הַמִּשְׁכָּן תַּעֲשֶׂה עֶשֶׂר יְרִיעֹת",
    translation: "And the Tabernacle you shall make of ten curtains",
    words: [
      { hebrew:"וְאֶת", translit:"ve'et", english:"And [obj.]", shoresh:"—", pos:"particle", grammar:"Vav + direct object marker אֶת. Marks הַמִּשְׁכָּן as what's being made.", color:"#B8AFA0" },
      { hebrew:"הַמִּשְׁכָּן", translit:"hamishkan", english:"the Tabernacle", shoresh:"ש.כ.נ", pos:"noun", grammar:"הַ + מִשְׁכָּן. Root ש.כ.נ = 'to dwell.' The Mishkan = 'dwelling place.' Place-noun pattern מִקְטָל.", color:"#3D6B8E" },
      { hebrew:"תַּעֲשֶׂה", translit:"ta'aseh", english:"you shall make", shoresh:"ע.שׂ.ה", pos:"verb", grammar:"Qal imperfect 2ms. ע.שׂ.ה yet again — but now imperfect tense (vs. perfect + vav in earlier verses). Same meaning here.", color:"#C5973E" },
      { hebrew:"עֶשֶׂר", translit:"eser", english:"ten", shoresh:"ע.שׂ.ר", pos:"number", grammar:"Cardinal number 'ten.' The Mishkan's curtains come in sets of ten — precise divine measurements.", color:"#7A5C3E" },
      { hebrew:"יְרִיעֹת", translit:"yeri'ot", english:"curtains", shoresh:"י.ר.ע", pos:"noun", grammar:"Feminine plural of יְרִיעָה = 'curtain/sheet.' The ־וֹת ending marks feminine plural.", color:"#3D6B8E" },
    ]
  },
  {
    ref: "שמות כו:טו", refEn: "Shemot 26:15",
    fullText: "וְעָשִׂיתָ אֶת־הַקְּרָשִׁים לַמִּשְׁכָּן עֲצֵי שִׁטִּים עֹמְדִים",
    translation: "And you shall make the planks for the Tabernacle of acacia wood, standing upright",
    words: [
      { hebrew:"וְעָשִׂיתָ", translit:"ve'asita", english:"And you shall make", shoresh:"ע.שׂ.ה", pos:"verb", grammar:"Our recurring command. Count how many times ע.שׂ.ה appears across these verses — it's the heartbeat of Terumah.", color:"#C5973E" },
      { hebrew:"אֶת", translit:"et", english:"[obj.]", shoresh:"—", pos:"particle", grammar:"Direct object marker — signals that הַקְּרָשִׁים is what's being made.", color:"#B8AFA0" },
      { hebrew:"הַקְּרָשִׁים", translit:"hakerashim", english:"the planks", shoresh:"ק.ר.שׁ", pos:"noun", grammar:"Masc. plural with הַ. קֶרֶשׁ = 'plank/beam.' The structural walls of the Mishkan.", color:"#3D6B8E" },
      { hebrew:"לַמִּשְׁכָּן", translit:"lamishkan", english:"for the Tabernacle", shoresh:"ש.כ.נ", pos:"noun", grammar:"לְ (for) + הַ (the) → לַ + מִשְׁכָּן. Preposition + definite noun.", color:"#3D6B8E" },
      { hebrew:"עֲצֵי", translit:"atzei", english:"wood of", shoresh:"ע.צ.ה", pos:"noun", grammar:"Construct plural — we've seen this pattern three times now: עֲצֵי שִׁטִּים.", color:"#7A5C3E" },
      { hebrew:"שִׁטִּים", translit:"shittim", english:"acacia", shoresh:"שׁ.ט.ה", pos:"noun", grammar:"Acacia — the recurring building material.", color:"#7A5C3E" },
      { hebrew:"עֹמְדִים", translit:"omedim", english:"standing upright", shoresh:"ע.מ.ד", pos:"verb", grammar:"Qal active participle masc. plural. Root ע.מ.ד = 'to stand.' Participles describe ongoing state — the planks 'stand' permanently.", color:"#A04050" },
    ]
  },
  {
    ref: "שמות כו:לג", refEn: "Shemot 26:33",
    fullText: "וְהִבְדִּילָה הַפָּרֹכֶת לָכֶם בֵּין הַקֹּדֶשׁ וּבֵין קֹדֶשׁ הַקֳּדָשִׁים",
    translation: "And the curtain shall separate for you between the Holy and the Holy of Holies",
    words: [
      { hebrew:"וְהִבְדִּילָה", translit:"vehivdilah", english:"And it shall separate", shoresh:"ב.ד.ל", pos:"verb", grammar:"Hifil perfect 3fs + vav. Root ב.ד.ל = 'to separate/distinguish.' Hifil = causative: 'causes separation.' Same root as הַבְדָּלָה.", color:"#A04050" },
      { hebrew:"הַפָּרֹכֶת", translit:"haparokhet", english:"the curtain", shoresh:"פ.ר.כ", pos:"noun", grammar:"Feminine noun with הַ. The פָּרֹכֶת = the veil dividing Holy from Holy of Holies. The most sacred boundary.", color:"#3D6B8E" },
      { hebrew:"לָכֶם", translit:"lakhem", english:"for you", shoresh:"—", pos:"preposition", grammar:"לְ (for) + כֶם (you, plural). The separation serves the people — protecting them from unmediated divine presence.", color:"#B8AFA0" },
      { hebrew:"בֵּין", translit:"bein", english:"between", shoresh:"ב.י.נ", pos:"preposition", grammar:"Preposition = 'between.' Used in pairs: בֵּין...וּבֵין = 'between X and Y.'", color:"#7A5C3E" },
      { hebrew:"הַקֹּדֶשׁ", translit:"hakodesh", english:"the Holy", shoresh:"ק.ד.שׁ", pos:"noun", grammar:"הַ + קֹדֶשׁ = 'the Holy [place].' Same root as מִקְדָּשׁ — ק.ד.שׁ is the root of holiness itself.", color:"#3D6B8E" },
      { hebrew:"וּבֵין", translit:"uvein", english:"and between", shoresh:"ב.י.נ", pos:"preposition", grammar:"Second half of the בֵּין...וּבֵין pair.", color:"#7A5C3E" },
      { hebrew:"קֹדֶשׁ", translit:"kodesh", english:"Holy of", shoresh:"ק.ד.שׁ", pos:"noun", grammar:"First word of the construct chain קֹדֶשׁ הַקֳּדָשִׁים — 'Holy of Holies.' Smichut intensifies: 'the holiest of holy places.'", color:"#A04050" },
      { hebrew:"הַקֳּדָשִׁים", translit:"hakodashim", english:"Holies", shoresh:"ק.ד.שׁ", pos:"noun", grammar:"Plural of קֹדֶשׁ with הַ. The superlative construction: X of the X's = 'the ultimate X.' שִׁיר הַשִּׁירִים works the same way.", color:"#A04050" },
    ]
  },
];

// ═══ 54-WORD VOCABULARY DECK ═══
const VOCAB = [
  // Level 1 — Basic Mishkan vocabulary
  { w:"תְּרוּמָה", t:"terumah", m:"offering / contribution", r:"ר.ו.מ", v:"25:2", d:1, note:"From 'to raise up' — an offering is literally elevated and set apart for God." },
  { w:"זָהָב", t:"zahav", m:"gold", r:"ז.ה.ב", v:"25:3", d:1, note:"The most mentioned material — pure gold for the holiest vessels." },
  { w:"כֶּסֶף", t:"kesef", m:"silver", r:"כ.ס.פ", v:"25:3", d:1, note:"Silver for the socket-bases (אֲדָנִים) that hold up the Mishkan's walls." },
  { w:"נְחֹשֶׁת", t:"nechoshet", m:"copper / bronze", r:"נ.ח.שׁ", v:"25:3", d:1, note:"Used for the outer altar and laver — the vessels closest to the people." },
  { w:"מִקְדָּשׁ", t:"mikdash", m:"sanctuary", r:"ק.ד.שׁ", v:"25:8", d:1, note:"'Place of holiness' — from root ק.ד.שׁ. The noun pattern מִקְטָל = place noun." },
  { w:"מִשְׁכָּן", t:"mishkan", m:"Tabernacle / dwelling", r:"ש.כ.נ", v:"25:9", d:1, note:"'Dwelling place' — from root ש.כ.נ (to dwell). Same root as שְׁכִינָה." },
  { w:"אֲרוֹן", t:"aron", m:"ark / chest", r:"א.ר.נ", v:"25:10", d:1, note:"The Ark of the Covenant — holiest object, holds the tablets." },
  { w:"שֻׁלְחָן", t:"shulchan", m:"table", r:"שׁ.ל.ח", v:"25:23", d:1, note:"The table for the showbread (lechem hapanim). Root שׁ.ל.ח may relate to 'sending forth.'" },
  { w:"מְנוֹרָה", t:"menorah", m:"lampstand", r:"נ.ו.ר", v:"25:31", d:1, note:"Instrument noun from root נ.ו.ר (light). Seven branches — pure gold." },
  { w:"כְּרוּבִים", t:"keruvim", m:"cherubim", r:"כ.ר.ב", v:"25:18", d:1, note:"Winged figures atop the Ark cover, facing each other. God speaks from between them." },
  { w:"עֵץ", t:"etz", m:"tree / wood", r:"ע.צ.ה", v:"25:10", d:1, note:"The basic material — acacia wood forms the skeleton of every major vessel." },
  { w:"אֹהֶל", t:"ohel", m:"tent", r:"א.ה.ל", v:"26:7", d:1, note:"The Ohel Moed (Tent of Meeting) — the outer structure over the Mishkan." },

  // Level 2 — Construction terms & grammar
  { w:"תַּבְנִית", t:"tavnit", m:"pattern / blueprint", r:"ב.נ.ה", v:"25:9", d:2, note:"From root ב.נ.ה (to build). God shows Moshe the heavenly pattern to copy." },
  { w:"טָהוֹר", t:"tahor", m:"pure", r:"ט.ה.ר", v:"25:11", d:2, note:"Describes the gold — זָהָב טָהוֹר = 'pure gold.' Also a key purity concept." },
  { w:"כַּפֹּרֶת", t:"kapporet", m:"cover / atonement-lid", r:"כ.פ.ר", v:"25:17", d:2, note:"From root כ.פ.ר = 'to atone.' The Ark's golden cover, where God's voice emerges." },
  { w:"פָּרֹכֶת", t:"parokhet", m:"curtain / veil", r:"פ.ר.כ", v:"26:31", d:2, note:"The sacred curtain dividing Holy from Holy of Holies." },
  { w:"יְרִיעָה", t:"yeri'ah", m:"curtain / sheet", r:"י.ר.ע", v:"26:1", d:2, note:"The fabric panels of the Mishkan — ten curtains sewn into two sets of five." },
  { w:"קֶרֶשׁ", t:"keresh", m:"plank / board", r:"ק.ר.שׁ", v:"26:15", d:2, note:"The structural wall-planks — acacia wood overlaid with gold, standing upright." },
  { w:"אַמָּה", t:"ammah", m:"cubit", r:"א.מ.מ", v:"25:10", d:2, note:"Unit of measurement (≈18 inches). Every Mishkan dimension is given in ammot." },
  { w:"טַבַּעַת", t:"taba'at", m:"ring", r:"ט.ב.ע", v:"25:12", d:2, note:"Gold rings attached to the Ark and table — the carrying-poles slide through them." },
  { w:"בַּד", t:"bad", m:"pole / stave", r:"ב.ד.ד", v:"25:13", d:2, note:"The carrying-poles, always inserted in the Ark's rings. Never removed." },
  { w:"נֵר", t:"ner", m:"lamp / light", r:"נ.ו.ר", v:"25:37", d:2, note:"Same root as מְנוֹרָה. The seven lamps sit atop the menorah's branches." },
  { w:"כָּנָף", t:"kanaf", m:"wing", r:"כ.נ.פ", v:"25:20", d:2, note:"The cherubim spread their wings (כְּנָפַיִם) over the Ark cover." },
  { w:"שֵׁשׁ", t:"shesh", m:"fine linen", r:"—", v:"25:4", d:2, note:"Egyptian loanword for fine white linen — the base fabric for Mishkan textiles." },
  { w:"תְּכֵלֶת", t:"tekhelet", m:"blue/violet dye", r:"—", v:"25:4", d:2, note:"Precious blue-purple dye from a sea snail. Used for Mishkan curtains and priestly garments." },
  { w:"אַרְגָּמָן", t:"argaman", m:"purple", r:"—", v:"25:4", d:2, note:"Royal purple dye — one of the three colored threads woven into Mishkan fabrics." },
  { w:"תּוֹלַעַת שָׁנִי", t:"tola'at shani", m:"crimson yarn", r:"—", v:"25:4", d:2, note:"Literally 'crimson worm' — scarlet dye from the kermes insect." },
  { w:"עִזִּים", t:"izzim", m:"goats", r:"ע.ז.ז", v:"25:4", d:2, note:"Goat hair — spun into the tent covering over the linen curtains." },
  { w:"שֶׁמֶן", t:"shemen", m:"oil", r:"שׁ.מ.נ", v:"25:6", d:2, note:"Olive oil for the menorah's lamps and the anointing oil." },

  // Level 3 — Advanced terms & binyanim
  { w:"מִקְשָׁה", t:"mikshah", m:"hammered work", r:"ק.שׁ.ה", v:"25:31", d:3, note:"From root ק.שׁ.ה (hard). The menorah beaten from one solid gold piece — the hardest craft." },
  { w:"זֵר", t:"zer", m:"crown / molding", r:"ז.ר.ר", v:"25:11", d:3, note:"A decorative gold rim around the Ark, table, and incense altar. Three crowns = Torah, priesthood, kingship." },
  { w:"סֶלַע", t:"sela", m:"rock / coin", r:"ס.ל.ע", v:"—", d:3, note:"Weight measurement. Related to the shekel weights used for the half-shekel contribution." },
  { w:"מִסְגֶּרֶת", t:"misgeret", m:"frame / border", r:"ס.ג.ר", v:"25:25", d:3, note:"From root ס.ג.ר (to close/enclose). A bordering frame around the table." },
  { w:"קָנֶה", t:"kaneh", m:"branch / reed", r:"ק.נ.ה", v:"25:32", d:3, note:"The menorah's branches — six קָנִים extend from the central shaft." },
  { w:"כַּפְתּוֹר", t:"kaftor", m:"knob / ornament", r:"כ.פ.ת.ר", v:"25:33", d:3, note:"Decorative bulbs on the menorah's branches — part of the beaten-gold design." },
  { w:"פֶּרַח", t:"perach", m:"flower / blossom", r:"פ.ר.ח", v:"25:33", d:3, note:"Flower-shaped ornaments alternating with the knobs on the menorah." },
  { w:"גָּבִיעַ", t:"gavi'a", m:"cup / calyx", r:"ג.ב.ע", v:"25:33", d:3, note:"Almond-blossom cups on the menorah — shaped like the calyx of a flower." },
  { w:"מְשֻׁקָּד", t:"meshukad", m:"almond-shaped", r:"שׁ.ק.ד", v:"25:33", d:3, note:"Pual participle — 'made almond-like.' Root שׁ.ק.ד also means 'to watch/be diligent.'" },
  { w:"לֶחֶם הַפָּנִים", t:"lechem hapanim", m:"showbread / bread of presence", r:"ל.ח.מ / פ.נ.ה", v:"25:30", d:3, note:"Literally 'bread of the face' — 12 loaves on the golden table, renewed each Shabbat." },
  { w:"אֶדֶן", t:"eden", m:"socket-base", r:"א.ד.נ", v:"26:19", d:3, note:"Silver sockets supporting the planks. Each plank sits in two אֲדָנִים." },
  { w:"בְּרִיחַ", t:"beri'ach", m:"crossbar / bolt", r:"ב.ר.ח", v:"26:26", d:3, note:"Horizontal bars running through the planks' rings — holding the walls together." },
  { w:"יָתֵד", t:"yated", m:"peg / stake", r:"י.ת.ד", v:"27:19", d:3, note:"Tent pegs anchoring the Mishkan to the ground — copper pegs and cords." },
  { w:"מֵיתָר", t:"meitar", m:"cord / rope", r:"י.ת.ר", v:"—", d:3, note:"The ropes tying the tent covering to the ground pegs." },
  { w:"חֹבֶרֶת", t:"choveret", m:"joined piece", r:"ח.ב.ר", v:"26:4", d:3, note:"From root ח.ב.ר (to join). The curtains are 'joined' — same root as חָבֵר (friend)." },
  { w:"לוּלָאֹת", t:"lula'ot", m:"loops", r:"—", v:"26:4", d:3, note:"Loops along curtain edges — paired with golden clasps to connect curtain sets." },
  { w:"קְרָסִים", t:"kerasim", m:"clasps / hooks", r:"ק.ר.ס", v:"26:6", d:3, note:"Gold clasps that fasten through the loops — joining the two sets of curtains into one." },
  { w:"תַּחַשׁ", t:"tachash", m:"fine leather (animal)", r:"—", v:"25:5", d:3, note:"Mysterious word — possibly dugong, dolphin, or a now-extinct animal. The outermost Mishkan covering." },
  { w:"עֹלָם", t:"olam", m:"world / eternity", r:"ע.ל.מ", v:"—", d:3, note:"The Mishkan is a microcosm of creation — olam and mikdash mirror each other." },
  { w:"קֹדֶשׁ הַקֳּדָשִׁים", t:"kodesh hakodashim", m:"Holy of Holies", r:"ק.ד.שׁ", v:"26:33", d:3, note:"The superlative: 'holy of holies' = the holiest place. Only entered on Yom Kippur." },
  { w:"מִזְבֵּחַ", t:"mizbe'ach", m:"altar", r:"ז.ב.ח", v:"27:1", d:3, note:"Place noun from ז.ב.ח (to sacrifice). The copper altar stands in the courtyard." },
  { w:"חָצֵר", t:"chatzer", m:"courtyard", r:"ח.צ.ר", v:"27:9", d:3, note:"The outer enclosure of the Mishkan — white linen walls, 100×50 cubits." },
  { w:"עַמּוּד", t:"ammud", m:"pillar / column", r:"ע.מ.ד", v:"27:10", d:3, note:"From root ע.מ.ד (to stand). The courtyard's pillars hold up the linen walls." },
  { w:"נָדִיב", t:"nadiv", m:"generous / willing-hearted", r:"נ.ד.ב", v:"25:2", d:2, note:"Describes who gives: only the willing-hearted. The Mishkan is built from generosity, not taxation." },
];

// ═══════════════════════════════════════════════════════
//  UI COMPONENTS
// ═══════════════════════════════════════════════════════

const btn = (bg, fg, rad=10) => ({
  background: bg, color: fg, border: "none", borderRadius: rad,
  fontFamily: F.b, fontWeight: 600, cursor: "pointer", transition: "all 0.2s",
});

// ═══ ONBOARDING QUIZ SCREEN ═══
function OnboardingScreen({ onComplete }) {
  const [idx, setIdx] = useState(0);
  const [sel, setSel] = useState(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const q = QUIZ[idx];

  const pick = (i) => {
    if (sel !== null) return;
    setSel(i);
    if (i === q.a) setScore(s => s + 1);
  };

  const next = () => {
    if (idx < QUIZ.length - 1) { setIdx(i => i + 1); setSel(null); }
    else setDone(true);
  };

  const getLevel = () => score >= 8 ? 3 : score >= 5 ? 2 : 1;

  if (done) {
    const lv = getLevel();
    const L = LEVELS[lv];
    return (
      <div style={{ minHeight: "100vh", background: PAL.linen, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ maxWidth: 440, textAlign: "center", padding: 32 }}>
          <div style={{ fontSize: 64, marginBottom: 16 }}>{L.emoji}</div>
          <h2 style={{ fontFamily: F.h, fontSize: 28, color: PAL.ink, marginBottom: 8 }}>{score}/{QUIZ.length} Correct!</h2>
          <p style={{ fontFamily: F.b, fontSize: 16, color: PAL.muted, marginBottom: 8 }}>
            Your level: <span style={{ color: L.color, fontWeight: 700 }}>{L.label}</span>
          </p>
          <p style={{ fontFamily: F.b, fontSize: 14, color: PAL.muted, marginBottom: 32 }}>{L.desc}</p>
          <button onClick={() => onComplete(lv)} style={{ ...btn(PAL.ink, PAL.linen), padding: "14px 36px", fontSize: 16, borderRadius: 12 }}>
            Enter the Mishkan →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: PAL.linen }}>
      <div style={{ background: PAL.ink, padding: "14px 24px" }}>
        <div style={{ maxWidth: 600, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontFamily: F.h, fontSize: 18, color: PAL.linen }}>פָּרָשַׁת תְּרוּמָה</span>
          <span style={{ fontFamily: F.b, fontSize: 13, color: PAL.border }}>{idx + 1}/{QUIZ.length}</span>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ background: PAL.parchment, height: 4 }}>
        <div style={{ background: PAL.gold, height: 4, width: `${((idx + 1) / QUIZ.length) * 100}%`, transition: "width 0.4s ease" }} />
      </div>

      <div style={{ maxWidth: 540, margin: "0 auto", padding: "32px 24px" }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <span style={{ fontFamily: F.b, fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 20, background: q.cat === "Grammar" ? PAL.blue + "18" : PAL.gold + "18", color: q.cat === "Grammar" ? PAL.blue : PAL.gold }}>{q.cat}</span>
          <span style={{ fontFamily: F.b, fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 20, background: PAL.parchment, color: PAL.muted }}>{"⭐".repeat(q.dif)}</span>
        </div>

        <h3 style={{ fontFamily: F.h, fontSize: 22, color: PAL.ink, lineHeight: 1.4, marginBottom: 24 }}>{q.q}</h3>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {q.o.map((opt, i) => {
            const chosen = sel === i;
            const correct = i === q.a;
            const revealed = sel !== null;
            let bg = "#fff", bdr = PAL.border, fg = PAL.ink;
            if (revealed && correct) { bg = PAL.success + "12"; bdr = PAL.success; fg = PAL.success; }
            else if (chosen && !correct) { bg = PAL.error + "12"; bdr = PAL.error; fg = PAL.error; }
            return (
              <button key={i} onClick={() => pick(i)} style={{
                ...btn(bg, fg, 12), padding: "14px 18px", fontSize: 15, textAlign: "left",
                border: `2px solid ${bdr}`, fontWeight: chosen || (revealed && correct) ? 700 : 500,
                opacity: revealed && !chosen && !correct ? 0.5 : 1,
              }}>
                {opt}
              </button>
            );
          })}
        </div>

        {sel !== null && (
          <div style={{ marginTop: 20, padding: 18, background: PAL.parchment, borderRadius: 12, borderLeft: `4px solid ${sel === q.a ? PAL.success : PAL.error}` }}>
            <p style={{ fontFamily: F.b, fontSize: 14, color: PAL.ink, lineHeight: 1.6, margin: 0 }}>
              {sel === q.a ? "✓ " : "✗ "}{q.ex}
            </p>
          </div>
        )}

        {sel !== null && (
          <button onClick={next} style={{ ...btn(PAL.ink, PAL.linen), marginTop: 20, padding: "12px 28px", fontSize: 14 }}>
            {idx < QUIZ.length - 1 ? "Next Question →" : "See Results →"}
          </button>
        )}
      </div>
    </div>
  );
}

// ═══ MAIN MENU ═══
function MenuScreen({ level, onNav }) {
  const L = LEVELS[level];
  return (
    <div style={{ minHeight: "100vh", background: PAL.linen }}>
      <div style={{ background: PAL.ink, padding: "20px 24px" }}>
        <div style={{ maxWidth: 600, margin: "0 auto", textAlign: "center" }}>
          <h1 style={{ fontFamily: F.heb, fontSize: 32, color: PAL.gold, margin: "0 0 4px", direction: "rtl" }}>פָּרָשַׁת תְּרוּמָה</h1>
          <p style={{ fontFamily: F.h, fontSize: 14, color: PAL.border, margin: 0 }}>Exodus 25:1 – 27:19 · Building the Mishkan</p>
          <div style={{ marginTop: 10, display: "inline-block", background: L.color + "22", padding: "4px 14px", borderRadius: 20 }}>
            <span style={{ fontFamily: F.b, fontSize: 12, fontWeight: 600, color: L.color }}>{L.emoji} {L.label}</span>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "36px 24px" }}>
        {/* Interlinear Reader */}
        <button onClick={() => onNav("reader")} style={{
          display: "block", width: "100%", padding: "28px 24px", marginBottom: 16, textAlign: "left",
          background: "#fff", border: `1.5px solid ${PAL.border}`, borderRadius: 16, cursor: "pointer",
          transition: "all 0.2s", boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ fontSize: 32 }}>📖</span>
            <div>
              <h3 style={{ fontFamily: F.h, fontSize: 20, color: PAL.ink, margin: "0 0 4px" }}>Interlinear Reader</h3>
              <p style={{ fontFamily: F.b, fontSize: 13, color: PAL.muted, margin: 0 }}>10 key verses · Tap words for grammar & roots</p>
            </div>
          </div>
        </button>

        {/* Vocab Trainer */}
        <button onClick={() => onNav("vocab")} style={{
          display: "block", width: "100%", padding: "28px 24px", marginBottom: 16, textAlign: "left",
          background: "#fff", border: `1.5px solid ${PAL.border}`, borderRadius: 16, cursor: "pointer",
          transition: "all 0.2s", boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ fontSize: 32 }}>🃏</span>
            <div>
              <h3 style={{ fontFamily: F.h, fontSize: 20, color: PAL.ink, margin: "0 0 4px" }}>Vocab Trainer</h3>
              <p style={{ fontFamily: F.b, fontSize: 13, color: PAL.muted, margin: 0 }}>{VOCAB.length} words · Flashcards & quiz mode</p>
            </div>
          </div>
        </button>

        {/* Retake quiz */}
        <button onClick={() => onNav("quiz")} style={{
          display: "block", width: "100%", padding: "16px 24px", textAlign: "center",
          background: "transparent", border: `1.5px solid ${PAL.border}`, borderRadius: 12, cursor: "pointer",
          fontFamily: F.b, fontSize: 13, color: PAL.muted, fontWeight: 600,
        }}>
          🔄 Retake Placement Quiz
        </button>
      </div>
    </div>
  );
}

// ═══ INTERLINEAR READER ═══
function ReaderScreen({ level, onNav }) {
  const [cur, setCur] = useState(0);
  const [expanded, setExpanded] = useState({});
  const [known, setKnown] = useState({});
  const v = VERSES[cur];

  const toggleWord = (i) => setExpanded(e => ({ ...e, [`${cur}-${i}`]: !e[`${cur}-${i}`] }));
  const toggleKnown = (i) => setKnown(k => ({ ...k, [`${cur}-${i}`]: !k[`${cur}-${i}`] }));
  const knownCount = Object.values(known).filter(Boolean).length;
  const totalWords = VERSES.reduce((a, v) => a + v.words.length, 0);

  return (
    <div style={{ minHeight: "100vh", background: PAL.linen }}>
      {/* Header */}
      <div style={{ background: PAL.ink, padding: "12px 24px", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ maxWidth: 680, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button onClick={() => onNav("menu")} style={{ background: "none", border: "1px solid rgba(255,255,255,0.2)", borderRadius: 20, padding: "5px 14px", fontFamily: F.b, fontSize: 12, color: PAL.border, cursor: "pointer" }}>← Menu</button>
          <span style={{ fontFamily: F.h, fontSize: 17, color: PAL.linen }}>📖 Interlinear Reader</span>
          <span style={{ fontFamily: F.b, fontSize: 11, fontWeight: 600, color: PAL.gold, background: PAL.gold + "22", padding: "4px 10px", borderRadius: 20 }}>{knownCount}/{totalWords}</span>
        </div>
      </div>

      <div style={{ maxWidth: 640, margin: "0 auto", padding: "24px 20px 80px" }}>
        {/* Verse reference */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
          <span style={{ fontFamily: F.heb, fontSize: 18, fontWeight: 600, color: PAL.gold, direction: "rtl" }}>{v.ref}</span>
          <span style={{ fontFamily: F.b, fontSize: 13, color: PAL.muted }}>{v.refEn}</span>
        </div>

        {/* Full pasuk */}
        <div style={{ background: "#fff", border: `1.5px solid ${PAL.border}`, borderRadius: 14, padding: "20px 24px", marginBottom: 8, textAlign: "right", direction: "rtl" }}>
          <p style={{ fontFamily: F.heb, fontSize: 24, lineHeight: 1.8, color: PAL.ink, margin: 0 }}>{v.fullText}</p>
        </div>

        {/* Translation */}
        <p style={{ fontFamily: F.h, fontSize: 14, fontStyle: "italic", color: PAL.muted, marginBottom: 20, textAlign: "center" }}>"{v.translation}"</p>

        {/* Word cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {v.words.map((w, i) => {
            const isExpanded = expanded[`${cur}-${i}`];
            const isKnown = known[`${cur}-${i}`];
            return (
              <div key={i} style={{ background: "#fff", border: `1.5px solid ${isExpanded ? w.color : PAL.border}`, borderRadius: 12, overflow: "hidden", transition: "all 0.2s" }}>
                <button onClick={() => toggleWord(i)} style={{
                  width: "100%", padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center",
                  background: isKnown ? PAL.success + "08" : "transparent", border: "none", cursor: "pointer",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <span style={{ fontFamily: F.heb, fontSize: 22, fontWeight: 600, color: w.color, direction: "rtl", minWidth: 80, textAlign: "right" }}>{w.hebrew}</span>
                    <span style={{ fontFamily: F.b, fontSize: 14, color: PAL.ink }}>{w.english}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontFamily: F.b, fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 10, background: w.color + "18", color: w.color }}>{w.pos}</span>
                    <span style={{ fontSize: 12, color: PAL.muted, transition: "transform 0.2s", transform: isExpanded ? "rotate(180deg)" : "rotate(0)" }}>▾</span>
                  </div>
                </button>

                {isExpanded && (
                  <div style={{ padding: "0 16px 14px", borderTop: `1px solid ${PAL.parchment}` }}>
                    <div style={{ display: "flex", gap: 16, paddingTop: 12, marginBottom: 10, flexWrap: "wrap" }}>
                      <div>
                        <span style={{ fontFamily: F.b, fontSize: 10, fontWeight: 700, color: PAL.muted, textTransform: "uppercase", letterSpacing: 1 }}>Transliteration</span>
                        <p style={{ fontFamily: F.b, fontSize: 14, color: PAL.ink, margin: "2px 0 0" }}>{w.translit}</p>
                      </div>
                      {w.shoresh !== "—" && (
                        <div>
                          <span style={{ fontFamily: F.b, fontSize: 10, fontWeight: 700, color: PAL.muted, textTransform: "uppercase", letterSpacing: 1 }}>Shoresh</span>
                          <p style={{ fontFamily: F.heb, fontSize: 18, color: w.color, margin: "2px 0 0", direction: "rtl" }}>{w.shoresh}</p>
                        </div>
                      )}
                    </div>
                    <p style={{ fontFamily: F.b, fontSize: 13, lineHeight: 1.6, color: PAL.ink, margin: "0 0 10px", background: PAL.parchment, padding: "10px 12px", borderRadius: 8 }}>
                      {w.grammar}
                    </p>
                    <button onClick={(e) => { e.stopPropagation(); toggleKnown(i); }} style={{
                      ...btn(isKnown ? PAL.success : PAL.parchment, isKnown ? "#fff" : PAL.muted, 20),
                      padding: "5px 14px", fontSize: 11,
                    }}>
                      {isKnown ? "✓ Known" : "Mark as known"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom nav */}
      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "#fff", borderTop: `1px solid ${PAL.border}`, padding: "12px 24px" }}>
        <div style={{ maxWidth: 640, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button onClick={() => setCur(c => Math.max(0, c - 1))} disabled={cur === 0} style={{ ...btn(cur === 0 ? PAL.parchment : PAL.ink, cur === 0 ? PAL.muted : PAL.linen, 10), padding: "10px 20px", fontSize: 13, opacity: cur === 0 ? 0.5 : 1 }}>← Prev</button>
          <div style={{ display: "flex", gap: 5 }}>
            {VERSES.map((_, i) => (
              <button key={i} onClick={() => setCur(i)} style={{ width: cur === i ? 20 : 8, height: 8, borderRadius: 4, border: "none", padding: 0, cursor: "pointer", background: cur === i ? PAL.gold : PAL.border, transition: "all 0.3s" }} />
            ))}
          </div>
          <button onClick={() => setCur(c => Math.min(VERSES.length - 1, c + 1))} disabled={cur === VERSES.length - 1} style={{ ...btn(cur === VERSES.length - 1 ? PAL.parchment : PAL.ink, cur === VERSES.length - 1 ? PAL.muted : PAL.linen, 10), padding: "10px 20px", fontSize: 13, opacity: cur === VERSES.length - 1 ? 0.5 : 1 }}>Next →</button>
        </div>
      </div>
    </div>
  );
}

// ═══ VOCAB TRAINER ═══
function VocabScreen({ level, onNav }) {
  const L = LEVELS[level];
  const [mode, setMode] = useState("cards");
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState({});
  const [filter, setFilter] = useState("all");
  const [qIdx, setQIdx] = useState(0);
  const [qSel, setQSel] = useState(null);
  const [qDone, setQDone] = useState(false);
  const [qScore, setQScore] = useState(0);
  const [qRound, setQRound] = useState([]);

  const filtered = useMemo(() => {
    let list = VOCAB.map((v, i) => ({ ...v, _i: i }));
    if (filter === "unknown") list = list.filter(v => !mastered[v._i]);
    else if (filter !== "all") list = list.filter(v => v.d === Number(filter));
    return list;
  }, [filter, mastered]);

  const masteredCt = Object.keys(mastered).length;

  const startQuiz = useCallback(() => {
    const pool = filtered.length > 0 ? filtered : VOCAB.map((v, i) => ({ ...v, _i: i }));
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 10);
    setQRound(shuffled);
    setQIdx(0); setQSel(null); setQDone(false); setQScore(0); setMode("quiz");
  }, [filtered]);

  const getOptions = useCallback((word) => {
    const others = VOCAB.filter(v => v.m !== word.m).sort(() => Math.random() - 0.5).slice(0, 3).map(v => v.m);
    const all = [word.m, ...others].sort(() => Math.random() - 0.5);
    return { options: all, correct: all.indexOf(word.m) };
  }, []);

  const quizData = useMemo(() => qRound.map(w => ({ word: w, ...getOptions(w) })), [qRound, getOptions]);

  // ── QUIZ MODE ──
  if (mode === "quiz") {
    if (qRound.length === 0) return null;

    if (qDone) {
      const pct = Math.round((qScore / qRound.length) * 100);
      return (
        <div style={{ minHeight: "100vh", background: PAL.linen, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ textAlign: "center", padding: 32 }}>
            <div style={{ fontSize: 56, marginBottom: 12 }}>{pct >= 80 ? "🏆" : pct >= 50 ? "⭐" : "📚"}</div>
            <h2 style={{ fontFamily: F.h, fontSize: 28, color: PAL.ink }}>{qScore}/{qRound.length}</h2>
            <p style={{ fontFamily: F.b, fontSize: 15, color: PAL.muted, marginBottom: 24 }}>
              {pct >= 80 ? "!יֹפִי — Excellent" : pct >= 50 ? "!כּל הַכָּבוֹד — Good work" : "Keep studying — you'll get there!"}
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button onClick={startQuiz} style={{ ...btn(PAL.ink, PAL.linen), padding: "12px 24px", fontSize: 14 }}>Play Again</button>
              <button onClick={() => setMode("cards")} style={{ ...btn(PAL.parchment, PAL.ink), padding: "12px 24px", fontSize: 14 }}>Back to Cards</button>
            </div>
          </div>
        </div>
      );
    }

    const qd = quizData[qIdx];
    if (!qd) return null;
    return (
      <div style={{ minHeight: "100vh", background: PAL.linen }}>
        <div style={{ background: PAL.ink, padding: "12px 24px" }}>
          <div style={{ maxWidth: 600, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <button onClick={() => setMode("cards")} style={{ background: "none", border: "1px solid rgba(255,255,255,0.2)", borderRadius: 20, padding: "5px 14px", fontFamily: F.b, fontSize: 12, color: PAL.border, cursor: "pointer" }}>← Cards</button>
            <span style={{ fontFamily: F.h, fontSize: 17, color: PAL.linen }}>Quiz Mode</span>
            <span style={{ fontFamily: F.b, fontSize: 13, color: PAL.gold }}>{qIdx + 1}/{qRound.length}</span>
          </div>
        </div>
        <div style={{ background: PAL.parchment, height: 4 }}>
          <div style={{ background: PAL.gold, height: 4, width: `${((qIdx + 1) / qRound.length) * 100}%`, transition: "width 0.3s" }} />
        </div>

        <div style={{ maxWidth: 500, margin: "0 auto", padding: "40px 24px", textAlign: "center" }}>
          <p style={{ fontFamily: F.heb, fontSize: 40, color: PAL.ink, marginBottom: 6, direction: "rtl" }}>{qd.word.w}</p>
          <p style={{ fontFamily: F.b, fontSize: 13, color: PAL.muted, marginBottom: 32 }}>{qd.word.t} · {qd.word.v}</p>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {qd.options.map((opt, i) => {
              const chosen = qSel === i;
              const correct = i === qd.correct;
              const revealed = qSel !== null;
              let bg = "#fff", bdr = PAL.border, fg = PAL.ink;
              if (revealed && correct) { bg = PAL.success + "12"; bdr = PAL.success; fg = PAL.success; }
              else if (chosen && !correct) { bg = PAL.error + "12"; bdr = PAL.error; fg = PAL.error; }
              return (
                <button key={i} onClick={() => {
                  if (qSel !== null) return;
                  setQSel(i);
                  if (i === qd.correct) setQScore(s => s + 1);
                }} style={{
                  ...btn(bg, fg, 12), padding: "14px 18px", fontSize: 15, textAlign: "left",
                  border: `2px solid ${bdr}`, fontWeight: chosen || (revealed && correct) ? 700 : 500,
                  opacity: revealed && !chosen && !correct ? 0.5 : 1,
                }}>
                  {opt}
                </button>
              );
            })}
          </div>

          {qSel !== null && (
            <div style={{ marginTop: 20 }}>
              {qd.word.note && (
                <p style={{ fontFamily: F.b, fontSize: 13, color: PAL.muted, background: PAL.parchment, padding: "10px 14px", borderRadius: 10, lineHeight: 1.5, textAlign: "left" }}>
                  💡 {qd.word.note}
                </p>
              )}
              <button onClick={() => {
                if (qIdx < qRound.length - 1) { setQIdx(i => i + 1); setQSel(null); }
                else setQDone(true);
              }} style={{ ...btn(PAL.ink, PAL.linen), padding: "12px 28px", fontSize: 14, marginTop: 14 }}>
                {qIdx < qRound.length - 1 ? "Next →" : "See Results →"}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── FLASHCARD MODE ──
  return (
    <div style={{ minHeight: "100vh", background: PAL.linen }}>
      {/* Header */}
      <div style={{ background: PAL.ink, padding: "12px 24px", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ maxWidth: 600, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button onClick={() => onNav("menu")} style={{ background: "none", border: "1px solid rgba(255,255,255,0.2)", borderRadius: 20, padding: "5px 14px", fontFamily: F.b, fontSize: 12, color: PAL.border, cursor: "pointer" }}>← Menu</button>
          <span style={{ fontFamily: F.h, fontSize: 17, color: PAL.linen }}>🃏 Vocab Trainer</span>
          <span style={{ fontFamily: F.b, fontSize: 11, fontWeight: 600, color: PAL.gold, background: PAL.gold + "22", padding: "4px 10px", borderRadius: 20 }}>{masteredCt}/{VOCAB.length}</span>
        </div>
      </div>

      <div style={{ maxWidth: 520, margin: "0 auto", padding: "24px 24px 80px" }}>
        {/* Filter tabs */}
        <div style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
          {[["all", "All"], ["1", "🕯️ Beginner"], ["2", "⚒️ Intermediate"], ["3", "🏛️ Advanced"], ["unknown", "Unknown"]].map(([k, label]) => (
            <button key={k} onClick={() => { setFilter(k); setIdx(0); setFlipped(false); }} style={{
              padding: "6px 14px", borderRadius: 20, border: filter === k ? `2px solid ${L.color}` : `1.5px solid ${PAL.border}`,
              background: filter === k ? L.color + "12" : "transparent", fontFamily: F.b, fontSize: 12, fontWeight: 600,
              color: filter === k ? L.color : PAL.muted, cursor: "pointer",
            }}>{label}</button>
          ))}
        </div>

        {/* Quiz button */}
        <button onClick={startQuiz} style={{
          ...btn(PAL.blue, "#fff", 10), width: "100%", padding: "12px", fontSize: 14, marginBottom: 20,
        }}>🧠 Quiz Me ({Math.min(10, filtered.length)} questions)</button>

        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 20px" }}>
            <span style={{ fontSize: 48 }}>🎉</span>
            <h3 style={{ fontFamily: F.h, fontSize: 24, color: PAL.ink, marginTop: 16 }}>!מַזָּל טוֹב — All words mastered</h3>
            <p style={{ fontFamily: F.b, fontSize: 14, color: PAL.muted, marginTop: 8 }}>Try the quiz or reset your progress.</p>
            <button onClick={() => setMastered({})} style={{ ...btn(PAL.parchment, PAL.ink), marginTop: 16, padding: "10px 24px", fontSize: 13 }}>Reset All</button>
          </div>
        ) : (
          <>
            <p style={{ fontFamily: F.b, fontSize: 13, color: PAL.muted, marginBottom: 14, textAlign: "center" }}>
              {idx + 1} of {filtered.length} · Tap card to flip
            </p>

            {/* Card */}
            <div onClick={() => setFlipped(!flipped)} style={{
              background: flipped ? PAL.parchment : "#fff", border: `1.5px solid ${PAL.border}`, borderRadius: 16,
              padding: "36px 24px", minHeight: 260, display: "flex", flexDirection: "column", alignItems: "center",
              justifyContent: "center", cursor: "pointer", transition: "all 0.3s", boxShadow: "0 4px 20px rgba(0,0,0,0.05)",
            }}>
              {!flipped ? (
                <>
                  <p style={{ fontFamily: F.heb, fontSize: 44, color: PAL.ink, margin: "0 0 8px", direction: "rtl" }}>{filtered[idx].w}</p>
                  <p style={{ fontFamily: F.b, fontSize: 14, color: PAL.muted }}>{filtered[idx].t}</p>
                  <p style={{ fontFamily: F.b, fontSize: 12, color: PAL.border, marginTop: 16 }}>tap to flip ↻</p>
                </>
              ) : (
                <>
                  <p style={{ fontFamily: F.b, fontSize: 22, fontWeight: 700, color: PAL.ink, margin: "0 0 12px" }}>{filtered[idx].m}</p>
                  {filtered[idx].r !== "—" && (
                    <p style={{ fontFamily: F.heb, fontSize: 20, color: PAL.gold, margin: "0 0 8px", direction: "rtl" }}>שורש: {filtered[idx].r}</p>
                  )}
                  <p style={{ fontFamily: F.b, fontSize: 12, color: PAL.muted, margin: "0 0 12px" }}>{filtered[idx].v && `Verse: ${filtered[idx].v}`}</p>
                  {filtered[idx].note && (
                    <p style={{ fontFamily: F.b, fontSize: 13, color: PAL.ink, lineHeight: 1.5, textAlign: "center", maxWidth: 380, background: "#fff", padding: "10px 14px", borderRadius: 8, margin: "0 0 4px" }}>
                      💡 {filtered[idx].note}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Card controls */}
            <div style={{ display: "flex", gap: 10, marginTop: 16, justifyContent: "center" }}>
              <button onClick={(e) => { e.stopPropagation(); setMastered(m => ({ ...m, [filtered[idx]._i]: true })); setFlipped(false); if (idx >= filtered.length - 1) setIdx(Math.max(0, idx - 1)); }} style={{
                ...btn(PAL.success + "15", PAL.success, 10), padding: "10px 20px", fontSize: 13, border: `1.5px solid ${PAL.success}`,
              }}>✓ I know this</button>
              <button onClick={() => { setFlipped(false); setIdx(i => (i + 1) % filtered.length); }} style={{
                ...btn(PAL.parchment, PAL.ink, 10), padding: "10px 20px", fontSize: 13, border: `1.5px solid ${PAL.border}`,
              }}>Next →</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ═══ APP ROOT ═══
export default function App() {
  const [screen, setScreen] = useState("quiz");
  const [level, setLevel] = useState(1);

  const handleNav = (target) => {
    if (target === "quiz") { setScreen("quiz"); }
    else setScreen(target);
  };

  return (
    <div>
      <style>{`
        @import url('${FONT_LINKS[0]}');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { -webkit-font-smoothing: antialiased; }
        button:hover { filter: brightness(0.95); }
        button:active { transform: scale(0.98); }
      `}</style>

      {screen === "quiz" && (
        <OnboardingScreen onComplete={(lv) => { setLevel(lv); setScreen("menu"); }} />
      )}
      {screen === "menu" && <MenuScreen level={level} onNav={handleNav} />}
      {screen === "reader" && <ReaderScreen level={level} onNav={handleNav} />}
      {screen === "vocab" && <VocabScreen level={level} onNav={handleNav} />}
    </div>
  );
}
