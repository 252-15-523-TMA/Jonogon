export type PiiDetectionType =
  | "nid_number"
  | "birth_registration"
  | "passport_number"
  | "bd_phone"
  | "email"
  | "otp_or_pin";

export type PiiSanitizationResult = {
  sanitizedText: string;
  redactionCount: number;
  detectedTypes: PiiDetectionType[];
};

const TYPE_LABELS: Record<PiiDetectionType, { bn: string; en: string }> = {
  nid_number: { bn: "জাতীয় পরিচয়পত্র (NID) নম্বর", en: "NID number" },
  birth_registration: { bn: "জন্মনিবন্ধন নম্বর", en: "Birth registration number" },
  passport_number: { bn: "পাসপোর্ট নম্বর", en: "Passport number" },
  bd_phone: { bn: "মোবাইল নম্বর", en: "Mobile number" },
  email: { bn: "ইমেইল ঠিকানা", en: "Email address" },
  otp_or_pin: { bn: "OTP / পিন কোড", en: "OTP / PIN code" },
};

export function getPiiTypeLabel(type: PiiDetectionType, lang: "bn" | "en"): string {
  return lang === "bn" ? TYPE_LABELS[type].bn : TYPE_LABELS[type].en;
}

/**
 * Redacts common Bangladesh citizen personal identifiers before sending text to external LLMs
 * or storing civic submissions. Purely deterministic and runs locally on the server or browser.
 */
export function sanitizePII(input: string): PiiSanitizationResult {
  let sanitizedText = input;
  let redactionCount = 0;
  const detected = new Set<PiiDetectionType>();

  const applyMask = (pattern: RegExp, replacement: string, type: PiiDetectionType) => {
    sanitizedText = sanitizedText.replace(pattern, (...args) => {
      redactionCount += 1;
      detected.add(type);
      const prefix = typeof args[1] === "string" && args.length > 3 ? args[1] : "";
      return prefix ? `${prefix}${replacement}` : replacement;
    });
  };

  // OTP / PIN patterns (e.g., "OTP: 482910", "pin is 1234")
  applyMask(
    /\b((?:otp|pin|verification\s*code|পিন|ওটিপি)\s*[:=\-#]?\s*)(\d{4,8})\b/gi,
    "[REDACTED-OTP]",
    "otp_or_pin"
  );

  // Email addresses
  applyMask(
    /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
    "[REDACTED-EMAIL]",
    "email"
  );

  // Bangladesh mobile numbers (+8801XXXXXXXXX, 8801XXXXXXXXX, 01XXXXXXXXX)
  applyMask(
    /(?<!\d)(?:\+?880|0)1[3-9]\d{2}[-\s]?\d{6}(?!\d)/g,
    "[REDACTED-PHONE]",
    "bd_phone"
  );

  // 17-digit Birth Registration (BDRIS) or 17-digit NID numbers
  applyMask(
    /(?<!\d)(?:19|20)\d{15}(?!\d)/g,
    "[REDACTED-17DIGIT-ID]",
    "birth_registration"
  );

  // Contextual passport numbers (Bangladesh e-Passport/MRP format: 1-2 letters + 7 digits)
  applyMask(
    /\b((?:passport|পাসপোর্ট|pp)\s*(?:no|number|নং|নম্বর)?\s*[:=\-#]?\s*)([A-Z]{1,2}\d{7})\b/gi,
    "[REDACTED-PASSPORT]",
    "passport_number"
  );
  // Standalone Bangladesh e-Passport pattern (A + 8 digits or 2 letters + 7 digits)
  applyMask(
    /\b(?:[A-Z]{2}\d{7}|A0\d{7})\b/g,
    "[REDACTED-PASSPORT]",
    "passport_number"
  );

  // Contextual NID numbers (10, 13, or 17 digits)
  applyMask(
    /\b((?:nid|smart\s*card|national\s*id|এনআইডি|জাতীয়\s*পরিচয়পত্র)\s*(?:no|number|নং|নম্বর)?\s*[:=\-#]?\s*)(\d{10}|\d{13}|\d{17})\b/gi,
    "[REDACTED-NID]",
    "nid_number"
  );

  // Standalone 10-digit or 13-digit numeric sequences likely to be NIDs
  applyMask(
    /(?<!\d)(?:\d{10}|\d{13})(?!\d)/g,
    "[REDACTED-NID]",
    "nid_number"
  );

  return {
    sanitizedText,
    redactionCount,
    detectedTypes: Array.from(detected),
  };
}
