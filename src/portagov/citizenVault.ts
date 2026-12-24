/* Citizen items 16 to 18: certificate vault, accessibility pack and
   offline draft mode. Pure helpers only, so the rules can be tested
   without a browser. Copy here is shown to citizens, so it carries
   no long dashes and no invented promises: where PortaGov records
   no expiry or revocation date, the wording says exactly that and
   points to the Verify page as the live check. */

export interface VaultCertificate {
  cert_number: string;
  holder_name: string;
  service_name: string;
  institution: string;
  reference: string;
  issued_at: string;
  expires_on?: string | null;
  revoked?: boolean | null;
}

export type CertState =
  | "none"
  | "real"
  | "not valid"
  | "expired"
  | "expiring soon"
  | "unchecked";

export function certificateState(
  cert: VaultCertificate | null | undefined,
  verifyValid: boolean | null,
  todayIso: string,
): { state: CertState; label: string; meaning: string } {
  if (!cert) {
    return {
      state: "none",
      label: "No certificate yet",
      meaning:
        "A digital certificate is issued when the institution completes your application.",
    };
  }
  if (cert.revoked) {
    return {
      state: "not valid",
      label: "This certificate is not valid",
      meaning:
        "PortaGov records show this certificate was withdrawn. Do not rely on it. Ask the institution that issued it what to do next.",
    };
  }
  const expires = (cert.expires_on ?? "").slice(0, 10);
  if (expires && expires < todayIso) {
    return {
      state: "expired",
      label: "This certificate has expired",
      meaning: `It expired on ${expires}. Apply again or ask the institution about renewal before you use it.`,
    };
  }
  if (verifyValid === false) {
    return {
      state: "not valid",
      label: "This certificate is not valid",
      meaning:
        "The live Verify check did not confirm this number. It may have been withdrawn. Ask the institution that issued it what to do next.",
    };
  }
  if (expires) {
    const days = Math.round(
      (Date.parse(`${expires}T12:00:00Z`) -
        Date.parse(`${todayIso}T12:00:00Z`)) /
        86400000,
    );
    if (Number.isFinite(days) && days <= 30) {
      return {
        state: "expiring soon",
        label: "This certificate expires soon",
        meaning: `It expires on ${expires}, in ${days} day${days === 1 ? "" : "s"}. Plan renewal now so you are not caught without it.`,
      };
    }
  }
  if (verifyValid === true) {
    return {
      state: "real",
      label: "This certificate is real",
      meaning: expires
        ? `The live Verify check confirmed this number. It expires on ${expires}.`
        : "The live Verify check confirmed this number. No expiry date is recorded for this certificate.",
    };
  }
  return {
    state: "unchecked",
    label: "Certificate in your vault",
    meaning: expires
      ? `It expires on ${expires}. Tap Check this certificate now for the live Verify result.`
      : "No expiry date is recorded for this certificate. Tap Check this certificate now for the live Verify result, which also shows if it was ever withdrawn.",
  };
}

/* Sharing needs the holder consent first. Without consent there is
   no share text at all, so a stray tap can never send the details. */
export function certificateShareText(
  cert: VaultCertificate,
  consent: boolean,
): string {
  if (!consent) return "";
  return [
    `PortaGov certificate ${cert.cert_number}.`,
    `Holder: ${cert.holder_name}.`,
    `Service: ${cert.service_name}, issued by ${cert.institution} through PortaGov.`,
    `Application tracking number ${cert.reference}.`,
    "Check this number on the PortaGov Verify page to confirm it is real.",
  ].join(" ");
}

export function certificateDownloadName(cert: VaultCertificate): string {
  const safe = cert.cert_number.replace(/[^A-Za-z0-9]+/g, "-");
  return `portagov-certificate-${safe}.txt`;
}

export function certificateDownloadText(cert: VaultCertificate): string {
  return [
    "PortaGov digital certificate",
    "Citizens. Services. Connected.",
    "",
    `Certificate number: ${cert.cert_number}`,
    `Holder: ${cert.holder_name}`,
    `Service: ${cert.service_name}`,
    `Issued by: ${cert.institution} through PortaGov`,
    `Application tracking number: ${cert.reference}`,
    `Issued: ${cert.issued_at.slice(0, 10)}`,
    cert.expires_on
      ? `Expires: ${cert.expires_on.slice(0, 10)}`
      : "Expiry: no expiry date is recorded for this certificate.",
    "",
    "Check this number on the PortaGov Verify page to confirm it is real and was not withdrawn.",
  ].join("\n");
}

/* Item 17 accessibility pack. One list drives the menu, so every
   option is named the same way in the menu, the tests and help. */
export const ACCESS_OPTIONS = [
  { key: "large", label: "Large text", meaning: "Bigger words on every page." },
  { key: "hc", label: "High contrast", meaning: "Stronger colours so words stand out." },
  { key: "low", label: "Low data", meaning: "No heavy pictures or video, for slow internet." },
  { key: "motion", label: "Reduce movement", meaning: "Calms moving pictures and animation." },
] as const;

export type AccessKey = (typeof ACCESS_OPTIONS)[number]["key"];

/* Item 18 offline draft mode. */
export function offlineDraftMessage(online: boolean, queued: boolean): string {
  if (!online) {
    return "You are offline. Keep filling the form. Your draft is saved on this device and nothing is lost.";
  }
  if (queued) {
    return "You are back online. Your saved draft is ready. Check it once, then submit. It will be sent one time only.";
  }
  return "Your draft is saved on this device as you type, even if the internet drops.";
}

/* A one way digest of exactly what would be submitted. The raw
   field values and notes are never stored: only this salted digest
   is kept on the device, so a shared phone cannot read back a
   submitted application from storage. The same digest submitted
   twice is a duplicate, whatever button or reconnect sent it. A
   changed form is a new digest. */
export async function submitDigest(
  parts: {
    serviceId: string;
    fieldValues: Record<string, string>;
    pickedDocs: number[];
    notes: string;
  },
  salt: string,
): Promise<string> {
  const fields = Object.keys(parts.fieldValues)
    .sort()
    .map((k) => `${k}=${(parts.fieldValues[k] ?? "").trim()}`)
    .join("&");
  const docs = [...parts.pickedDocs].sort((a, b) => a - b).join(",");
  const raw = `${salt}|${parts.serviceId}|${fields}|${docs}|${parts.notes.trim()}`;
  const bytes = new TextEncoder().encode(raw);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface StoredDigest {
  d: string;
  at: string;
}

/* Capped recent digest list, newest first, older than 90 days
   dropped, so an exact duplicate stays blocked even after other
   applications were submitted in between. */
export function pruneDigests(
  list: StoredDigest[],
  todayIso: string,
  cap = 20,
): StoredDigest[] {
  const cutoff = Date.parse(`${todayIso}T12:00:00Z`) - 90 * 86400000;
  return list
    .filter(
      (x) =>
        /^[0-9a-f]{64}$/.test(x.d) &&
        Number.isFinite(Date.parse(x.at)) &&
        Date.parse(x.at) >= cutoff,
    )
    .slice(0, cap);
}

export function parseDigests(raw: string | null): StoredDigest[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is StoredDigest =>
        typeof x === "object" &&
        x !== null &&
        typeof (x as StoredDigest).d === "string" &&
        typeof (x as StoredDigest).at === "string",
    );
  } catch {
    return [];
  }
}

export function duplicateSubmitMessage(
  digest: string,
  stored: StoredDigest[],
): string {
  if (!digest || !stored.some((x) => x.d === digest)) return "";
  return "This exact application was already submitted from this device. Open My applications to see it. Change something in the form only if this is truly a new application.";
}

export function offlineSubmitMessage(online: boolean): string {
  return online
    ? ""
    : "You are offline, so nothing was submitted. Your draft is saved on this device. When the internet returns, come back to this form and submit. It will be sent one time only.";
}
