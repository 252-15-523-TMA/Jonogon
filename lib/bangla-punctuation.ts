const BN_START = "(?<![\\u0980-\\u09FF\\w])";
const BN_END = "(?![\\u0980-\\u09FF\\w])";

const BANGLA_QUESTION_PATTERNS = [
  new RegExp(`^${BN_START}(?:কীভাবে|কিভাবে|কেন|কোথায়|কোথায়|কখন|কত|কে|কার|কাকে|কোন|কী|কি)${BN_END}`, "u"),
  new RegExp(
    `${BN_START}(?:কীভাবে|কিভাবে|কোথায়|কোথায়|কখন|কেন|কত\\s?টাকা|কত\\s?দিন|কত\\s?সময়|কি\\s?কি|কী\\s?কী|কী\\s?ভাবে|পারব\\s?কি|যাবে\\s?কি|লাগবে\\s?কি|আছে\\s?কি|হবে\\s?কি|করব\\s?কি|জানা\\s?যাবে|বলেন\\s?তো|বলুন\\s?তো|কি\\s?না|কিনা)${BN_END}`,
    "u"
  ),
  /(?:করব|করবো|পাব|পাবো|যাব|যাবো|হবে|লাগে|লাগবে|দিতে\s?হয়|করতে\s?হয়)\s*$/u,
];

const ENGLISH_QUESTION_PATTERNS = [
  /^(?:how|what|where|when|why|who|whom|whose|which|can|could|would|should|is|are|do|does|did|will|have|has)\b/i,
];

const ASR_NORMALIZATIONS: [RegExp, string][] = [
  [new RegExp(`${BN_START}এন\\s*আই\\s*ডি${BN_END}`, "gu"), "NID"],
  [new RegExp(`${BN_START}বি\\s*আর\\s*টি\\s*এ${BN_END}`, "gu"), "BRTA"],
  [new RegExp(`${BN_START}বি\\s*ডি\\s*আর\\s*আই\\s*এস${BN_END}`, "gu"), "BDRIS"],
  [new RegExp(`${BN_START}টি\\s*সি\\s*বি${BN_END}`, "gu"), "TCB"],
  [new RegExp(`${BN_START}জি\\s*আর\\s*এস${BN_END}`, "gu"), "GRS"],
  [new RegExp(`${BN_START}ও\\s*টি\\s*পি${BN_END}`, "gu"), "OTP"],
  [new RegExp(`${BN_START}ই\\s+পাসপোর্ট${BN_END}`, "gu"), "ই-পাসপোর্ট"],
  [new RegExp(`${BN_START}ই\\s+নামজারি${BN_END}`, "gu"), "ই-নামজারি"],
  [new RegExp(`${BN_START}ই\\s+পর্চা${BN_END}`, "gu"), "ই-পর্চা"],
  [new RegExp(`${BN_START}ই\\s+টিআইএন${BN_END}`, "gu"), "ই-টিআইএন"],
  [new RegExp(`${BN_START}কি\\s+ভাবে${BN_END}`, "gu"), "কীভাবে"],
  [new RegExp(`${BN_START}কিভাবে${BN_END}`, "gu"), "কীভাবে"],
  [/\b(?:nid|n\.i\.d)\b/gi, "NID"],
  [/\b(?:brta)\b/gi, "BRTA"],
  [/\b(?:bdris)\b/gi, "BDRIS"],
  [/\b(?:e\s+passport|e-passport)\b/gi, "e-Passport"],
  [/\b(?:e\s+tin|e-tin)\b/gi, "e-TIN"],
  [/\bi\b/g, "I"],
];

function containsBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

/**
 * Restores natural Bangla (।, ?, ,) and English (., ?) punctuation and cleans common
 * speech-recognition spacing/acronym splits in Bangla & English citizen queries.
 */
export function punctuateBilingualTranscript(rawText: string, langHint?: "bn" | "en"): string {
  let text = rawText.replace(/\s+/g, " ").trim();
  if (!text) return "";

  for (const [pattern, replacement] of ASR_NORMALIZATIONS) {
    text = text.replace(pattern, replacement);
  }

  // Add subtle clause commas before common Bangla conjunctions when unpunctuated
  text = text.replace(
    /([^\s।,?!;])\s+(কিন্তু|তাই|তবে|অথবা|এছাড়া|তাহলে)\s+/gu,
    "$1, $2 "
  );

  const isBangla = containsBangla(text) || langHint === "bn";

  // Capitalize first letter if English sentence
  if (!isBangla && /^[a-z]/.test(text)) {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  if (/[।?!.]$/.test(text)) {
    return text;
  }

  if (isBangla) {
    const isQuestion =
      BANGLA_QUESTION_PATTERNS.some((re) => re.test(text)) ||
      ENGLISH_QUESTION_PATTERNS.some((re) => re.test(text));
    return `${text}${isQuestion ? "?" : "।"}`;
  }

  const isEnQuestion = ENGLISH_QUESTION_PATTERNS.some((re) => re.test(text));
  return `${text}${isEnQuestion ? "?" : "."}`;
}
