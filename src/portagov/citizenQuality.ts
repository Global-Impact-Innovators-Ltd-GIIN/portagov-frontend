/* Pure helpers for citizen items 4 to 6. No storage, no network.
   Warnings from these helpers are advice, never proof on their own. */

export type ImageQuality = {
  sharpness: number | null;
  glareRatio: number | null;
  edgeTouchRatio: number | null;
  /* Share of pixels dark enough to be writing. Optional so older
     saved measurements still type check. */
  darkRatio?: number | null;
};

/* Glare means writing washed out, not merely a white page. A clean
   scan on white paper is mostly near white too, and warning on it
   teaches citizens to ignore warnings. So warn only when the picture
   is largely blown out AND almost no dark writing survives, or when
   nearly every pixel is saturated. Passport photographs have a white
   background on purpose, so they never get this warning. */
export function glareWarning(docType: string, q: ImageQuality): string | null {
  if (docType === "Passport photograph") return null;
  if (q.glareRatio === null) return null;
  const washedOut =
    q.glareRatio >= 0.97 ||
    (q.glareRatio >= 0.55 &&
      q.darkRatio !== null &&
      q.darkRatio !== undefined &&
      q.darkRatio < 0.01);
  if (!washedOut) return null;
  return "This photo may have glare. A large part of it is washed out white and the writing is hard to see. Take a new one away from direct light and check every word can be read.";
}

/* Share of the picture border covered by dark content. When writing
   or the document edge runs into the border, part of the document
   was probably cut off. */
export function cutEdgeWarning(q: ImageQuality): string | null {
  if (q.edgeTouchRatio === null || q.edgeTouchRatio < 0.25) return null;
  return "Part of this document may be cut off. Writing or the edge of the document reaches the edge of the photo. Take a new one with the whole document inside the frame and a small margin around it.";
}

export function expiryState(
  expiresOn: string,
  todayIso: string,
): "none" | "expired" | "soon" | "ok" {
  if (!expiresOn) return "none";
  if (expiresOn < todayIso) return "expired";
  const soon = new Date(`${todayIso}T12:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 90);
  return expiresOn <= soon.toISOString().slice(0, 10) ? "soon" : "ok";
}

/* ---------- application draft shape, validated field by field ---------- */

export type SanitizedDraft = {
  serviceId: string;
  fieldValues: Record<string, string>;
  notes: string;
  channel: "Self service" | "Agent assisted" | "Diaspora";
  priority: "Standard" | "Fast-track" | "Emergency";
  checkedReqs: number[];
  pickedDocs: number[];
  diasporaCountry: string;
  agentName: string;
  onBehalf: string;
  pickup: "Monrovia" | "Embassy";
  lane: "Parent or self" | "School" | "Hospital";
  embassy: string;
  businessId: number;
  paymentPlan: boolean;
  savedAt: string;
};

const MAX_FIELD_COUNT = 100;
const MAX_VALUE_LENGTH = 2000;
const MAX_LIST_LENGTH = 200;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function cleanString(v: unknown, max = MAX_VALUE_LENGTH): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

function cleanEnum<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v)
    ? (v as T)
    : fallback;
}

function cleanIndexList(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  const out: number[] = [];
  for (const item of v) {
    if (
      typeof item === "number" &&
      Number.isInteger(item) &&
      item >= 0 &&
      item <= 100000 &&
      !out.includes(item)
    ) {
      out.push(item);
      if (out.length >= MAX_LIST_LENGTH) break;
    }
  }
  return out;
}

function cleanFieldValues(v: unknown): Record<string, string> | null {
  if (!isPlainObject(v)) return null;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(v)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(key)) continue;
    if (typeof value !== "string") continue;
    out[key] = value.slice(0, MAX_VALUE_LENGTH);
    if (Object.keys(out).length >= MAX_FIELD_COUNT) break;
  }
  return out;
}

/* Validate and sanitise a draft from any untrusted source: a pasted
   transfer code or device storage that may hold an older or damaged
   shape. Every field is checked on its own. Wrong types become safe
   defaults, never values the form would crash on. Unknown extra
   fields are dropped. With stripIds, document and business ids are
   removed so a code carried to another device or account can never
   point at another person's documents or business. The citizen picks
   documents again on the new device. */
export function sanitizeDraft(
  input: unknown,
  options: { stripIds?: boolean } = {},
): SanitizedDraft | null {
  if (!isPlainObject(input)) return null;
  const serviceId = cleanString(input.serviceId, 80);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(serviceId)) return null;
  const fieldValues = cleanFieldValues(input.fieldValues);
  if (fieldValues === null) return null;
  const savedAtRaw = cleanString(input.savedAt, 40);
  const savedAt =
    savedAtRaw && !Number.isNaN(Date.parse(savedAtRaw)) ? savedAtRaw : "";
  const businessId =
    typeof input.businessId === "number" &&
    Number.isInteger(input.businessId) &&
    input.businessId > 0
      ? input.businessId
      : 0;
  return {
    serviceId,
    fieldValues,
    notes: cleanString(input.notes),
    channel: cleanEnum(
      input.channel,
      ["Self service", "Agent assisted", "Diaspora"] as const,
      "Self service",
    ),
    priority: cleanEnum(
      input.priority,
      ["Standard", "Fast-track", "Emergency"] as const,
      "Standard",
    ),
    checkedReqs: cleanIndexList(input.checkedReqs),
    pickedDocs: options.stripIds ? [] : cleanIndexList(input.pickedDocs),
    diasporaCountry: cleanString(input.diasporaCountry, 120),
    agentName: cleanString(input.agentName, 200),
    onBehalf: cleanString(input.onBehalf, 200),
    pickup: cleanEnum(input.pickup, ["Monrovia", "Embassy"] as const, "Monrovia"),
    lane: cleanEnum(
      input.lane,
      ["Parent or self", "School", "Hospital"] as const,
      "Parent or self",
    ),
    embassy: cleanString(input.embassy, 200),
    businessId: options.stripIds ? 0 : businessId,
    paymentPlan: input.paymentPlan === true,
    savedAt,
  };
}

/* Draft transfer code: lets a citizen finish on another device by
   carrying the draft themselves. The code holds their own typed
   answers, so the screen warns them to keep it private. It is not
   encryption and is never sent anywhere by PortaGov. Document and
   business ids are stripped before the code is made. */
const DRAFT_PREFIX = "PGDRAFT1.";

export function encodeDraftTransfer(draft: unknown): string {
  const clean = sanitizeDraft(draft, { stripIds: true });
  const json = JSON.stringify(clean ?? { serviceId: "", fieldValues: {} });
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return DRAFT_PREFIX + btoa(bin);
}

export function decodeDraftTransfer(code: string): SanitizedDraft | null {
  const clean = code.trim();
  if (!clean.startsWith(DRAFT_PREFIX)) return null;
  if (clean.length > 200000) return null;
  try {
    const bin = atob(clean.slice(DRAFT_PREFIX.length));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return sanitizeDraft(parsed, { stripIds: true });
  } catch {
    return null;
  }
}

/* ---------- profile change history response ---------- */

export type ProfileActivityEntry = { action: string; created_at: string };

/* Read the account activity response without guessing. Accepts a bare
   list or a list under a known key. Any other shape returns null so
   the caller can say the history could not load, instead of wrongly
   saying no changes were recorded. Rows without a real date are
   dropped. Only profile updates are kept, newest first. */
export function parseProfileActivity(
  payload: unknown,
): ProfileActivityEntry[] | null {
  let list: unknown = null;
  if (Array.isArray(payload)) {
    list = payload;
  } else if (isPlainObject(payload)) {
    for (const key of ["entries", "activity", "data", "results", "items"]) {
      if (Array.isArray(payload[key])) {
        list = payload[key];
        break;
      }
    }
  }
  if (!Array.isArray(list)) return null;
  const out: ProfileActivityEntry[] = [];
  for (const row of list) {
    if (!isPlainObject(row)) continue;
    if (row.action !== "profile_update") continue;
    const created = row.created_at;
    if (typeof created !== "string" || Number.isNaN(Date.parse(created))) continue;
    out.push({ action: "profile_update", created_at: created });
  }
  out.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return out;
}

/* WCAG contrast ratio between two hex colours, for proof that
   headings are never dark on dark. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const v = hex.replace("#", "");
    const parts = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
    const lin = parts.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * (lin[0] ?? 0) + 0.7152 * (lin[1] ?? 0) + 0.0722 * (lin[2] ?? 0);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}
