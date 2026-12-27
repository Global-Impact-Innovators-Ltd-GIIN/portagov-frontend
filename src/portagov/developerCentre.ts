/* PortaGov Developer, integration and staff security items 56 to 60.
   Pure helpers, tested without a browser. Fail closed: missing,
   malformed, expired, replayed or negated evidence is a blocker,
   never a pass. Nothing here invents a live gateway, identity
   endpoint, payment settlement, health feed, passkey or
   authenticator enrolment: where the backend has no endpoint, the
   screen must say so plainly. Secrets are refused, never stored,
   echoed or needed by any checker here. */

export const DEVELOPER_ITEMS = [
  { item: 56, title: "API gateway", wiring: "partial", note: "Keys are named by a public key id only, never by secret value. Rate limit, sandbox, version and signed webhooks are checked here. The live gateway, key issuing and rate counting still need backend work." },
  { item: 57, title: "Identity verification interface", wiring: "partial", note: "The answer confirms document status only. Name, date of birth, national identity number, photo and address are never returned. The live verification endpoint still needs backend work." },
  { item: 58, title: "Payment webhook standard", wiring: "partial", note: "Signed, fresh, idempotent payment events only, with replay and duplicate events refused. Real MoMo and Orange Money settlement is not live, and this checker settles nothing." },
  { item: 59, title: "Integration health board", wiring: "device draft", note: "Each ministry connection, last success, failures and retry queue are worked out on this device. A live health feed from the backend is still needed before this can show real connection state." },
  { item: 60, title: "Passkeys and authenticator app", wiring: "partial", note: "For staff and institution officers. Readiness needs a passkey or an authenticator app plus recovery codes, and secrets are refused. Enrolment and sign in checks still need backend work." },
] as const;

export const GATEWAY_SCOPES = [
  "application status",
  "document verification",
  "payment confirmation",
  "appointment notice",
  "certificate verification",
] as const;

export const GATEWAY_VERSIONS = ["v1"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const finite = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
/* Strict calendar check: Date.parse rolls 2027-02-31 forward into
   March, so an impossible date must be refused by comparing the
   year, month and day back after parsing. */
const time = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const s = v.trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      const probe = new Date(Date.UTC(y, mo - 1, d));
      if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
      if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] ?? 0) > 59)) return null;
    }
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : null;
  }
  return null;
};
/* Only an explicit good standing status passes. Pending, negated,
   empty or unknown wording blocks, however complete the rest is. */
const GOOD_STATUS = new Set([
  "active", "approved", "verified", "confirmed", "ready", "registered",
  "authorised", "authorized", "valid", "good standing", "in good standing",
]);
const goodStatus = (v: unknown): boolean =>
  GOOD_STATUS.has(text(v).toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " "));
/* Completed approval only, structural allowlist (FIX6, Relay
   7899): the only approval evidence this checker accepts is a
   canonical recorded form naming PortaGov or a named governing
   body from the fixed list below. Free text approver names never
   count, however person shaped they look, because a device
   checker cannot tell a person from a governance, organisation,
   place or process noun, and a reserved word list only ever
   chases the next noun. "Approved by Jane Doe", "Approved by
   Jane Party", "Party Doe approved" and every other free text
   capture block. A real named approver belongs in the backend
   approval record, not in a typed string here. Conditional,
   modal, provisional, draft, withdrawn, cancelled, future,
   split negation and placeholder wording never matches a
   canonical form, so it blocks however complete the rest is. */
const APPROVAL_BODIES = [
  "portagov", "the board", "the committee", "the council",
  "the panel", "the tribunal",
];
const RECORDED_APPROVALS = new Set(
  APPROVAL_BODIES.flatMap((body) => [
    body + " approval recorded",
    body + " approval confirmed",
    "approval recorded by " + body,
    "approval confirmed by " + body,
    "approved by " + body,
    "authorised by " + body,
    "authorized by " + body,
    "confirmed by " + body,
    "verified by " + body,
    body + " approved",
    body + " authorised",
    body + " authorized",
  ]));
const approvalRecorded = (v: unknown): boolean => {
  if (typeof v !== "string") return false;
  const raw = v.trim();
  if (!raw || raw !== raw.replace(/\s+/g, " ")) return false;
  return RECORDED_APPROVALS.has(raw.toLowerCase());
};
const negated = (v: unknown): boolean =>
  /\b(not|no|never|without|pending|awaiting|unknown|revoked|withdrawn|suspended|expired|refused|rejected|failed|cancelled|canceled)\b/i.test(text(v)) ||
  /^(un|non|dis)[a-z]/i.test(text(v)) ||
  /yet to|to be approved|to be verified|in review|under review/i.test(text(v));

/* Any secret shaped field with a value refuses the whole request.
   Field names are normalised first, so api-key, apiKey, API_KEY and
   api key are the same field, and nested records are checked too.
   Checkers work from public ids and yes or no evidence only. */
/* Unicode lookalikes fold to the letter they imitate, so a label
   spelled with Cyrillic, Greek, fullwidth or accented letters is
   the same label. Zero width and joining marks are removed. */
const CONFUSABLES: Record<string, string> = {
  "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p",
  "\u0441": "c", "\u0445": "x", "\u0443": "y", "\u043a": "k",
  "\u043c": "m", "\u0442": "t", "\u043d": "h", "\u0432": "b",
  "\u0456": "i", "\u0458": "j", "\u0455": "s", "\u04bb": "h",
  "\u0410": "A", "\u0412": "B", "\u0415": "E", "\u041a": "K",
  "\u041c": "M", "\u041d": "H", "\u041e": "O", "\u0420": "P",
  "\u0421": "C", "\u0422": "T", "\u0425": "X", "\u0406": "I",
  "\u0405": "S", "\u0391": "A", "\u0392": "B", "\u0395": "E",
  "\u0397": "H", "\u0399": "I", "\u039a": "K", "\u039c": "M",
  "\u039d": "N", "\u039f": "O", "\u03a1": "P", "\u03a4": "T",
  "\u03a7": "X", "\u03b1": "a", "\u03b5": "e", "\u03bf": "o",
  "\u03c1": "p", "\u03c4": "t", "\u03c7": "x", "\u03ba": "k",
  "\u03bd": "v", "\u03bc": "u", "\u0131": "i", "\u2113": "l",
};
const foldKey = (key: string): string =>
  key
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, "")
    .split("")
    .map((ch) => CONFUSABLES[ch] ?? ch)
    .join("");
const normaliseKey = (key: string): string =>
  foldKey(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
/* Structural field allowlist (FIX6, Relay 7899): only the recorded
   checker fields, exact public identifiers, exact public metadata
   codes and exact evidence labels below may carry a value, at the
   top or nested in a named container. Any other field carrying a
   value refuses, whatever its label: key containers of every
   shape, sign in links, assertions, tickets, pass credentials and
   labels nobody has thought of yet all refuse by structure, not
   by a list that chases the next label. Evidence labels pass only
   with a yes or no or count value, never with text that could be
   the secret. An absent, null or empty string value passes. */
const PUBLIC_KEY_LABELS = new Set([
  "key_id", "public_key_id", "public_key", "idempotency_key",
  "key_expires_at", "key_expiry", "key_created_at", "key_status",
  "passkey_status", "passkeys_status", "authenticator_status",
  "passphrase_status", "magic_link_status", "webauthn_status",
  "webauthn_credential_id", "webauthn_public_key",
  "signature_algorithm", "signature_status", "encryption_algorithm",
  "encryption_status", "signing_algorithm", "signing_status",
  "verification_status", "authentication_status",
  "authentication_method", "hashing_algorithm", "client_id",
  "payload_hash",
]);
const PUBLIC_CODE_LABELS = new Set([
  "country_code", "currency_code", "language_code", "status_code",
  "error_code", "response_code", "http_code", "postal_code",
  "zip_code", "area_code", "calling_code", "dialing_code",
  "dialling_code", "iso_code", "locale_code", "region_code",
  "county_code", "district_code", "service_code", "product_code",
  "category_code", "type_code", "reason_code", "result_code",
  "outcome_code", "method_code", "channel_code", "provider_code",
  "institution_code", "ministry_code", "department_code",
  "office_code", "branch_code", "reference_code", "ref_code",
  "tracking_code", "application_code", "case_code", "form_code",
  "document_code", "bank_code", "swift_code", "bic_code",
  "sort_code", "currency_codes", "country_codes", "language_codes",
  "status_codes", "error_codes", "service_codes",
]);
const PUBLIC_CODE_SQUASHED = new Set(
  [...PUBLIC_CODE_LABELS].map((label) => label.replace(/_/g, "")));
const RECORDED_FIELDS = new Set([
  /* Item 56 gateway. */
  "owner", "environment", "scopes", "version",
  "rate_limit_per_minute", "purpose", "approved_by",
  /* Item 57 identity request and document record. Citizen detail
     fields are recorded on the document only; the request checker
     refuses them by name and the answer never returns them. */
  "requester", "document_kind", "document_reference",
  "citizen_record_scope", "kind", "status", "expires_at",
  "full_name", "date_of_birth", "national_id",
  "national_identity_number", "passport_number", "photo", "address",
  /* Item 58 payment webhook. */
  "event_id", "sent_at", "billing_number", "amount",
  "expected_amount", "currency", "expected_currency", "provider",
  /* Item 60 staff strong sign in. */
  "role", "enrolled_at", "device_name",
]);
const EVIDENCE_FIELDS = new Set([
  "sandbox_tested", "signed_webhooks", "direct_database_access",
  "consent_recorded", "legal_basis_recorded", "verified",
  "revoked", "signed", "passkey_count", "authenticator_enrolled",
  "recovery_codes_recorded", "credential_revoked", "two_factor",
  "authorised", "api_key_present", "code_present",
]);
const CONTAINER_FIELDS = new Set(["meta", "metadata", "details", "evidence"]);
const ALLOWED_FIELDS = new Set([
  ...RECORDED_FIELDS, ...PUBLIC_KEY_LABELS, ...PUBLIC_CODE_LABELS,
  ...PUBLIC_CODE_SQUASHED,
]);
const hasSecretValue = (v: unknown): boolean =>
  (typeof v === "string" && v.trim().length > 0) ||
  (typeof v === "number" && Number.isFinite(v)) ||
  typeof v === "boolean" ||
  typeof v === "bigint" ||
  typeof v === "function" ||
  (typeof v === "object" && v !== null);
const isAllowedField = (key: string, v: unknown): boolean => {
  const k = normaliseKey(key);
  if (CONTAINER_FIELDS.has(k)) {
    return typeof v === "object" && v !== null;
  }
  if (EVIDENCE_FIELDS.has(k)) {
    return typeof v === "boolean" ||
      (typeof v === "number" && Number.isFinite(v));
  }
  return ALLOWED_FIELDS.has(k);
};
/* The whole record is walked, however deeply nested: an unknown
   field eight levels down refuses exactly like one at the top.
   Nesting beyond the scan limit, or a record too large to scan
   whole, fails closed and refuses instead of passing unscanned.
   The walk is iterative, so deep input cannot overflow the call
   stack, and shared or cyclic references are visited once. */
const MAX_SCAN_DEPTH = 32;
const MAX_SCAN_NODES = 10000;
const scanRecord = (
  value: unknown,
  matches: (key: string, v: unknown) => boolean,
): boolean => {
  const seen = new Set<object>();
  const stack: { v: unknown; depth: number }[] = [{ v: value, depth: 0 }];
  let nodes = 0;
  while (stack.length > 0) {
    const entry = stack.pop() as { v: unknown; depth: number };
    const v = entry.v;
    if (typeof v !== "object" || v === null) continue;
    if (entry.depth > MAX_SCAN_DEPTH) return true;
    if (seen.has(v)) continue;
    seen.add(v);
    nodes += 1;
    if (nodes > MAX_SCAN_NODES) return true;
    if (Array.isArray(v)) {
      for (const item of v) stack.push({ v: item, depth: entry.depth + 1 });
      continue;
    }
    for (const [key, child] of Object.entries(v as Record<string, unknown>)) {
      if (matches(key, child)) return true;
      stack.push({ v: child, depth: entry.depth + 1 });
    }
  }
  return false;
};
const findSecretField = (value: unknown): boolean =>
  scanRecord(value, (key, v) =>
    hasSecretValue(v) && !isAllowedField(key, v));
const secretProblems = (record: Record<string, unknown>): string[] =>
  findSecretField(record)
    ? ["Only the recorded checker fields and public identifiers may be sent. Unknown fields are refused, so secret values cannot ride along."]
    : [];
const findNamedField = (value: unknown, names: Set<string>): boolean =>
  scanRecord(value, (key, v) => names.has(normaliseKey(key)) && hasSecretValue(v));

/* Item 56: API gateway request checker. */
export function apiGatewayProblems(request: unknown, now: number): string[] {
  if (!isRecord(request)) return ["No API gateway request is open."];
  const problems: string[] = [...secretProblems(request)];
  if (!text(request.owner) || negated(request.owner)) problems.push("The ministry or organisation that owns this key is not named.");
  const environment = text(request.environment).toLowerCase();
  if (environment !== "sandbox" && environment !== "production") {
    problems.push("Choose sandbox or production. Nothing else is a PortaGov gateway environment.");
  }
  const keyId = text(request.key_id);
  const expectedPrefix = environment === "production" ? "pg_live_" : "pg_sandbox_";
  if (!keyId) {
    problems.push("A public key id is required. The secret value itself must never be shown here.");
  } else if ((environment === "sandbox" || environment === "production") && !keyId.startsWith(expectedPrefix)) {
    problems.push("That key id does not match the chosen environment, so it is refused.");
  } else if (keyId.length < expectedPrefix.length + 6 || /\s/.test(keyId)) {
    problems.push("That key id cannot be checked.");
  }
  if (request.direct_database_access !== false) {
    problems.push("Direct database access is refused. Use the approved interface through the gateway.");
  }
  const scopes = request.scopes;
  if (!Array.isArray(scopes) || scopes.length === 0) {
    problems.push("At least one approved scope is required, and no wider access is given.");
  } else {
    const seen = new Set<string>();
    for (const scope of scopes) {
      const name = text(scope).toLowerCase();
      if (!(GATEWAY_SCOPES as readonly string[]).includes(name)) {
        problems.push("Scope " + (name || "blank") + " is not approved. Least data scopes only.");
      }
      if (seen.has(name)) problems.push("Scope " + name + " is listed twice.");
      seen.add(name);
    }
  }
  const version = text(request.version).toLowerCase();
  if (!(GATEWAY_VERSIONS as readonly string[]).includes(version)) {
    problems.push("That gateway version is not supported. Use v1, and a new version is announced before the old one stops.");
  }
  const limit = finite(request.rate_limit_per_minute);
  if (limit === null || !Number.isInteger(limit) || limit < 1 || limit > 600) {
    problems.push("A rate limit between 1 and 600 requests a minute is required.");
  }
  if (environment === "production" && request.sandbox_tested !== true) {
    problems.push("Production keys need a recorded sandbox test first.");
  }
  if (request.signed_webhooks !== true) {
    problems.push("Signed webhooks are required, so PortaGov notices can be trusted.");
  }
  if (!text(request.purpose)) problems.push("The purpose of this key is not recorded.");
  if (!approvalRecorded(request.approved_by)) {
    problems.push("PortaGov approval is not recorded in a canonical completed form. Free text approver names and future, expected, pending or negated approval block.");
  }
  const expiry = time(request.key_expires_at);
  if (expiry === null) problems.push("Key expiry is not recorded. Keys always expire and are renewed on purpose.");
  else if (!Number.isFinite(now) || expiry <= now) problems.push("This key has expired or the time cannot be checked.");
  else if (expiry - now > 366 * 86400000) problems.push("A key lasts one year at most, then it is reviewed and rotated.");
  return problems;
}

/* Item 56: one rate limit decision. At the limit is refused, and a
   count that cannot be checked is refused, never waved through. */
export function rateLimitDecision(requestsThisMinute: unknown, limitPerMinute: unknown) {
  const used = finite(requestsThisMinute);
  const limit = finite(limitPerMinute);
  if (used === null || limit === null || used < 0 || limit < 1 || !Number.isInteger(used) || !Number.isInteger(limit)) {
    return { allowed: false, remaining: 0, reason: "The request count cannot be checked, so the gateway refuses for now." };
  }
  if (used >= limit) {
    return { allowed: false, remaining: 0, reason: "Rate limit reached. Wait for the next minute and retry once, with the same idempotency key." };
  }
  return { allowed: true, remaining: limit - used - 1, reason: "Within the rate limit." };
}

/* Item 57: identity verification answer. Least data by design: the
   return value is built field by field, so citizen details present
   in the input can never leak into the answer. */
export function identityVerificationAnswer(request: unknown, document: unknown, now: number) {
  const problems: string[] = [];
  let documentKind = "";
  if (!isRecord(request)) {
    problems.push("No verification request is open.");
  } else {
    problems.push(...secretProblems(request));
    if (!text(request.requester)) problems.push("The requesting ministry or organisation is not named.");
    documentKind = text(request.document_kind).toLowerCase();
    if (!documentKind) problems.push("The document kind to confirm is not named.");
    if (!text(request.document_reference)) {
      problems.push("A document reference code is required. Never send a national identity number or passport number here.");
    }
    if (findNamedField(request, new Set(["national_id", "national_identity_number", "passport_number", "date_of_birth", "full_name", "photo", "address"]))) {
      problems.push("Citizen details must not be sent to this interface. Send the document reference code only.");
    }
    if (!text(request.purpose)) problems.push("The purpose of this check is not recorded.");
    if (request.consent_recorded !== true && request.legal_basis_recorded !== true) {
      problems.push("Citizen consent or a recorded legal basis is required before any document status is confirmed.");
    }
    if (text(request.citizen_record_scope).toLowerCase() !== "least data") {
      problems.push("Citizen record scope must be least data, never the full record.");
    }
  }
  let status = "cannot check";
  if (!isRecord(document)) {
    problems.push("No document record can be checked, so no status is claimed.");
  } else {
    problems.push(...secretProblems(document));
    if (documentKind && text(document.kind).toLowerCase() !== documentKind) {
      problems.push("That document is not the kind that was asked about, so no status is claimed.");
    } else if (document.revoked === true || !goodStatus(document.status)) {
      status = "not verified";
    } else {
      const expiry = time(document.expires_at);
      if (document.verified !== true) status = "not verified";
      else if (expiry === null) problems.push("Document expiry is not recorded, so no status is claimed.");
      else if (!Number.isFinite(now) || expiry <= now) status = "not verified";
      else status = "verified";
    }
  }
  if (problems.length > 0) status = "cannot check";
  return { ok: problems.length === 0, status, documentKind, problems };
}

/* Item 58: payment webhook standard. Signed, fresh and idempotent.
   A duplicate or replayed event is refused and must never settle
   twice. This checker moves no money. */
export function paymentWebhookCheck(event: unknown, seenEventIds: unknown, now: number) {
  const problems: string[] = [];
  let duplicate = false;
  if (!isRecord(event)) {
    return { accept: false, duplicate, problems: ["No payment webhook event is open."] };
  }
  problems.push(...secretProblems(event));
  const eventId = text(event.event_id);
  if (!eventId) problems.push("An event id is required so a retry cannot act twice.");
  if (Array.isArray(seenEventIds) && eventId && seenEventIds.some((id) => text(id) === eventId)) {
    duplicate = true;
    problems.push("This event was already received. It is refused as a duplicate and must never settle twice.");
  } else if (!Array.isArray(seenEventIds)) {
    problems.push("Received events cannot be checked, so this event is refused for now.");
  }
  if (event.signed !== true) problems.push("The payment event must be signed.");
  if (text(event.signature_algorithm).toLowerCase() !== "hmac-sha256") {
    problems.push("Signature method must be hmac-sha256. Anything weaker or unnamed is refused.");
  }
  if (!text(event.payload_hash)) problems.push("A payload hash is required so a changed amount is caught.");
  const sentAt = time(event.sent_at);
  if (sentAt === null) {
    problems.push("The event time is not recorded, so replay cannot be checked.");
  } else if (!Number.isFinite(now)) {
    problems.push("Today cannot be checked, so this event is refused for now.");
  } else if (Math.abs(now - sentAt) > 5 * 60000) {
    problems.push("This event is outside the five minute window and is refused as a possible replay.");
  }
  if (!text(event.billing_number)) problems.push("The billing number is missing, so this payment cannot be matched.");
  const amount = finite(event.amount);
  if (amount === null || amount <= 0) problems.push("The payment amount cannot be checked.");
  const expected = finite(event.expected_amount);
  if (expected === null || expected <= 0) {
    problems.push("The expected billing amount is not recorded, so this payment cannot be matched and is refused.");
  } else if (amount !== null && Math.round(expected * 100) !== Math.round(amount * 100)) {
    problems.push("The paid amount does not match the billing number amount. A person must review it before anything is marked paid.");
  }
  const currency = text(event.currency).toUpperCase();
  if (currency !== "USD" && currency !== "LRD") problems.push("Currency must be USD or LRD.");
  const expectedCurrency = text(event.expected_currency).toUpperCase();
  if (expectedCurrency !== "USD" && expectedCurrency !== "LRD") {
    problems.push("The expected billing currency is not recorded, so this payment cannot be matched and is refused.");
  } else if ((currency === "USD" || currency === "LRD") && expectedCurrency !== currency) {
    problems.push("The paid currency does not match the billing number currency. A person must review it before anything is marked paid.");
  }
  const status = text(event.status).toLowerCase();
  if (status !== "confirmed" && status !== "refunded" && status !== "failed") {
    problems.push("Payment status must be confirmed, refunded or failed. Nothing else is accepted.");
  }
  if (text(event.provider).toLowerCase() !== "mtn momo" && text(event.provider).toLowerCase() !== "orange money") {
    problems.push("The payment provider is not one PortaGov has approved.");
  }
  return { accept: problems.length === 0, duplicate, problems };
}

/* Item 59: integration health board, worked out on this device
   from the connection rows given. No rows means no claim. */
export function integrationHealthBoard(connections: unknown, now: number) {
  const problems: string[] = [];
  const rows: { ministry: string; interfaceId: string; state: string; failures: number; retryQueue: number; lastSuccess: string }[] = [];
  if (!Array.isArray(connections) || connections.length === 0) {
    return { ok: false, rows, healthy: 0, degraded: 0, down: 0, problems: ["No ministry connection can be checked, so no health is claimed. A live health feed still needs backend work."] };
  }
  if (!Number.isFinite(now)) problems.push("Today cannot be checked, so no connection state is claimed.");
  const seen = new Set<string>();
  for (const c of connections) {
    if (!isRecord(c) || !text(c.ministry)) { problems.push("A connection is missing its ministry."); continue; }
    if (Object.keys(c).some((key) =>
      !["ministry", "interface_id", "last_success_at", "failures", "retry_queue"].includes(key))) {
      problems.push(text(c.ministry) + " carries a field that is not recorded for a connection, so its state cannot be trusted.");
      continue;
    }
    const ministry = text(c.ministry);
    const interfaceId = text(c.interface_id).toLowerCase();
    if (!(GATEWAY_SCOPES as readonly string[]).includes(interfaceId)) {
      problems.push(ministry + " uses an interface that is not approved.");
      continue;
    }
    const key = (ministry + "|" + interfaceId).toLowerCase();
    if (seen.has(key)) { problems.push(ministry + " " + interfaceId + " is listed twice."); continue; }
    seen.add(key);
    const failures = finite(c.failures);
    const retryQueue = finite(c.retry_queue);
    if (failures === null || failures < 0 || !Number.isInteger(failures) || retryQueue === null || retryQueue < 0 || !Number.isInteger(retryQueue)) {
      problems.push(ministry + " failure or retry counts cannot be checked.");
      continue;
    }
    const lastSuccess = time(c.last_success_at);
    let state = "cannot check";
    if (lastSuccess === null) {
      problems.push(ministry + " has no recorded last success.");
    } else if (Number.isFinite(now) && lastSuccess > now) {
      problems.push(ministry + " last success is in the future, so its state cannot be trusted.");
    } else if (Number.isFinite(now)) {
      const ageHours = (now - lastSuccess) / 3600000;
      state = ageHours <= 24 && failures === 0 && retryQueue === 0
        ? "healthy"
        : ageHours <= 72 && failures < 10
          ? "degraded"
          : "down";
    }
    rows.push({ ministry, interfaceId, state, failures, retryQueue, lastSuccess: text(c.last_success_at) });
  }
  const rank: Record<string, number> = { down: 0, "cannot check": 1, degraded: 2, healthy: 3 };
  rows.sort((a, b) => (rank[a.state] ?? 1) - (rank[b.state] ?? 1) || b.failures - a.failures);
  return {
    ok: problems.length === 0,
    rows,
    healthy: rows.filter((r) => r.state === "healthy").length,
    degraded: rows.filter((r) => r.state === "degraded").length,
    down: rows.filter((r) => r.state === "down").length,
    problems,
  };
}

/* Item 60: passkeys and authenticator app readiness for staff and
   institution officers. Evidence only: enrolment secrets, private
   keys and one time codes are refused, never asked for. */
export function staffStrongAuthReadiness(account: unknown, now: number) {
  const blockers: string[] = [];
  if (!isRecord(account)) {
    return { ready: false, methods: 0, blockers: ["No staff account is open."] };
  }
  blockers.push(...secretProblems(account));
  if (findNamedField(account, new Set(["one_time_code", "otp", "totp"]))) {
    blockers.push("One time codes must never be sent to this checker. It reads recorded evidence only.");
  }
  const role = text(account.role).toLowerCase();
  if (role !== "staff" && role !== "institution officer" && role !== "platform administrator") {
    blockers.push("This strong sign in standard is for staff and institution officers. Other accounts keep their own sign in rules.");
  }
  if (!goodStatus(account.status)) blockers.push("Account status is not recorded as active and in good standing. Pending, negated or missing status blocks.");
  const passkeys = finite(account.passkey_count);
  const authenticator = account.authenticator_enrolled === true;
  let methods = 0;
  if (passkeys === null || passkeys < 0 || !Number.isInteger(passkeys)) {
    blockers.push("Passkey enrolment cannot be checked.");
  } else if (passkeys > 0) {
    methods += 1;
  }
  if (authenticator) methods += 1;
  if (methods === 0 && blockers.length === 0) {
    blockers.push(
      account.two_factor === true
        ? "Email sign in codes alone are not a passkey or an authenticator app. Enrol one of those for staff sign in."
        : "No passkey and no authenticator app is enrolled yet.",
    );
  }
  if (account.recovery_codes_recorded !== true) {
    blockers.push("Recovery codes are not recorded as saved. Without them a lost phone locks the officer out.");
  }
  if (methods > 0) {
    const enrolledAt = time(account.enrolled_at);
    if (enrolledAt === null) blockers.push("Enrolment date is not recorded.");
    else if (!Number.isFinite(now) || enrolledAt > now) blockers.push("Enrolment date cannot be checked or is in the future.");
    if (!text(account.device_name)) blockers.push("The enrolled device is not named, so it cannot be recognised or removed later.");
    if (account.credential_revoked === true) blockers.push("This credential was revoked and must be enrolled again.");
  }
  return { ready: blockers.length === 0, methods, blockers };
}
