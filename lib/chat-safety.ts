// Keeps buyers and sellers from sharing personal contact details in chat.
//
// This runs in the browser so people get a clear message before sending.
// The same rules must ALSO run in the database (a trigger on `messages`)
// once chat is connected to Supabase, because browser checks can be skipped.

export type PersonalInfoKind = "phone" | "email" | "address" | "link" | "payment";

export type PersonalInfoFinding = { kind: PersonalInfoKind; match: string };

export const PERSONAL_INFO_LABELS: Record<PersonalInfoKind, string> = {
  phone: "a phone number",
  email: "an email address",
  address: "a home or delivery address",
  link: "a WhatsApp, social media or outside link",
  payment: "UPI or bank details",
};

// "nine eight seven…" → "987…" so spelled-out numbers are caught too.
const NUMBER_WORDS: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5",
  six: "6", seven: "7", eight: "8", nine: "9",
  shunya: "0", ek: "1", do: "2", teen: "3", char: "4", paanch: "5",
  chhe: "6", saat: "7", aath: "8", nau: "9",
};

function spellOutDigits(text: string) {
  const pattern = new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join("|")})\\b`, "gi");
  // Only treat words as digits when several appear close together.
  const words = text.match(pattern) ?? [];
  if (words.length < 6) return text;
  return text.replace(pattern, (word) => NUMBER_WORDS[word.toLowerCase()]);
}

const PATTERNS: { kind: PersonalInfoKind; regex: RegExp }[] = [
  // UPI IDs (name@okaxis, 98xxxxxx@ybl …) — checked before email.
  {
    kind: "payment",
    regex: /\b[\w.-]{2,}@(?:ok\w+|ybl|ibl|axl|upi|paytm|apl|yapl|icici|sbi|hdfcbank|axisbank|kotak|freecharge|airtel|jio)\b/gi,
  },
  { kind: "payment", regex: /\b(?:ifsc|a\/c|account\s*(?:no|number)|gpay|google\s*pay|phone\s*pe|phonepe|paytm)\b/gi },
  { kind: "email", regex: /\b[\w.+-]+@[\w-]+\.[a-z]{2,}(?:\.[a-z]{2,})?\b/gi },
  { kind: "email", regex: /\b[\w.+-]+\s*(?:\(at\)|\[at\]|\sat\s)\s*[\w-]+\s*(?:\(dot\)|\[dot\]|\sdot\s)\s*[a-z]{2,}\b/gi },
  // Links, messaging apps and social handles.
  { kind: "link", regex: /\b(?:https?:\/\/|www\.)\S+/gi },
  { kind: "link", regex: /\b(?:wa\.me|t\.me|instagram\.com|facebook\.com|fb\.com|snapchat\.com)\S*/gi },
  { kind: "link", regex: /\b(?:whats\s*app|watsapp|telegram|insta(?:gram)?|snap(?:chat)?|signal)\b(?:\s+(?:me|id|handle|number|no))?/gi },
  { kind: "link", regex: /(?:^|\s)@[a-z0-9._]{3,}/gi },
  // Address clues: PIN codes, house/flat numbers, street words with a number.
  { kind: "address", regex: /\b(?:pin\s*code|pincode|postal\s*code)\b[\s:#-]*\d*/gi },
  { kind: "address", regex: /\b[1-8]\d{2}\s?\d{3}\b/g },
  {
    kind: "address",
    regex: /\b(?:house|flat|plot|door|h|apt|apartment)\s*(?:no\.?|number|#)?\s*[:#-]?\s*\d+[a-z]?\b/gi,
  },
  {
    kind: "address",
    regex: /\b\d+[a-z]?[,\s]+[\w\s]{0,30}\b(?:street|road|lane|marg|nagar|colony|sector|society|apartments?|layout|vihar|enclave|chowk)\b/gi,
  },
  {
    kind: "address",
    regex: /\b(?:street|road|lane|marg|nagar|colony|sector|block|society|layout|vihar|enclave)\s*(?:no\.?)?\s*\d+\b/gi,
  },
  { kind: "address", regex: /\b(?:my|our|home|delivery)\s+address\b/gi },
];

// Ten or more digits, allowing spaces, dashes, dots or brackets in between.
const PHONE_REGEX = /(?:\+?\d[\s\-().]*){10,}/g;

export function findPersonalInfo(text: string): PersonalInfoFinding[] {
  const findings: PersonalInfoFinding[] = [];
  const normalized = spellOutDigits(text);

  for (const match of normalized.matchAll(PHONE_REGEX)) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length >= 10 && digits.length <= 13) {
      findings.push({ kind: "phone", match: match[0].trim() });
    }
  }

  for (const { kind, regex } of PATTERNS) {
    for (const match of normalized.matchAll(regex)) {
      const value = match[0].trim();
      // A 6-digit number that is part of a phone number was already reported.
      if (kind === "address" && /^\d{3}\s?\d{3}$/.test(value) &&
          findings.some((f) => f.kind === "phone" && f.match.replace(/\D/g, "").includes(value.replace(/\D/g, "")))) {
        continue;
      }
      // UPI IDs look like emails; keep only the payment finding.
      if (kind === "email" && findings.some((f) => f.kind === "payment" && f.match === value)) continue;
      findings.push({ kind, match: value });
    }
  }

  return findings;
}

export function describeFindings(findings: PersonalInfoFinding[]) {
  const kinds = Array.from(new Set(findings.map((f) => f.kind)));
  const labels = kinds.map((kind) => PERSONAL_INFO_LABELS[kind]);
  if (labels.length <= 1) return labels[0] ?? "";
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

// Re-draws a photo so hidden details are removed before upload: GPS location,
// camera model, date, owner name (EXIF data). Also shrinks very large photos.
export async function stripImageMetadata(file: File, maxSide = 2000): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!blob) return file;
    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg" });
  } catch {
    return file;
  }
}
