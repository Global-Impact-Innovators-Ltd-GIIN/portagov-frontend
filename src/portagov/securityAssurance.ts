/* PortaGov Advanced security items 66 to 70.
   Pure helpers, tested without a browser. Fail closed: missing,
   malformed, expired, replayed or negated evidence is a blocker,
   never a pass. Nothing here invents a live audit store, abuse
   enforcement, session cookie, secret store or backup: where the
   backend has no endpoint, the screen must say so plainly. Secret
   values are refused, never stored, echoed or needed here. */

export const SECURITY_ASSURANCE_ITEMS = [
  { item: 66, title: "Audit hash chain", wiring: "partial", note: "Every view, change, approval, export, print and delete can be chained so a changed record breaks the chain. The checker below recomputes each hash on this device. The backend still must write the chain for every real action, on the server, where an officer cannot rewrite it." },
  { item: 67, title: "Abuse defence", wiring: "partial", note: "Rate limits, bot defence, credential stuffing defence and a brief lock after too many wrong tries, with safe recovery. The decision below runs on this device. The backend still must enforce it on every sign in and code request." },
  { item: 68, title: "Session security", wiring: "partial", note: "Secure cookies, a short idle timeout for officers and an alert on a new device. The checker below reads recorded evidence only. The backend still must set the cookie and end idle sessions." },
  { item: 69, title: "Secrets discipline", wiring: "partial", note: "No secret in code, chat, Relay or logs, with a rotation schedule. Secrets are named here, never typed here. A scanner guards the note field and reports only the kind of pattern, never the value." },
  { item: 70, title: "Backup and restore proof", wiring: "partial", note: "Encrypted backup, a restore test into an isolated place and a point in time recovery plan. The checker below reads recorded evidence only. It takes no backup and restores nothing, and it claims no current backup passes." },
] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const finite = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const time = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isSafeInteger(v) && v >= 0 ? v : null;
  if (typeof v === "string" && v.trim()) {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : null;
  }
  return null;
};
const negated = (v: unknown): boolean =>
  /\b(not|no|never|without|revoked|withdrawn|suspended|expired|refused|rejected|failed|cancelled|canceled)\b/i.test(text(v)) ||
  /^(un|non|dis)[a-z]/i.test(text(v));

/* Panel numeric evidence is unknown until a person records it.
   Blank, invalid, signed, decimal, exponent and unsafe values are
   null here, never zero, so every checker below refuses them.
   Only a whole non negative count is evidence. A typed zero is a
   real recorded zero and stays zero. */
export function evidenceNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value !== "string") return null;
  const recorded = value.trim();
  if (!/^\d+$/.test(recorded)) return null;
  const parsed = Number(recorded);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
export function evidenceTimestamp(now: unknown, amount: unknown, unitMs: unknown): number | null {
  const at = finite(now);
  const recorded = evidenceNumber(amount);
  const unit = finite(unitMs);
  if (at === null || recorded === null || unit === null || unit <= 0) return null;
  const result = at - recorded * unit;
  return Number.isSafeInteger(result) && result >= 0 ? result : null;
}

/* Any secret shaped field with a value refuses the whole request.
   Checkers work from names and yes or no evidence only. */
const SECRET_FIELDS = [
  "api_key", "api_secret", "secret", "secret_value", "secret_key",
  "key_value", "private_key", "password", "totp_secret", "totp_seed",
  "authenticator_secret", "webhook_secret", "signing_secret",
  "connection_string", "database_url", "db_host", "session_token",
  "cookie_value", "backup_key", "encryption_key",
] as const;
const secretProblems = (record: Record<string, unknown>): string[] =>
  SECRET_FIELDS.some((f) => text(record[f]) || finite(record[f]) !== null)
    ? ["Secret values must never be sent to this checker. Use the name and recorded evidence only."]
    : [];

/* SHA 256, written out so the audit chain can be recomputed on any
   device with no library and no network. Tested against the system
   hash in the test file. Input is text, output is lower case hex. */
const SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
export function sha256Hex(input: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i++;
        bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else {
        bytes.push(0xef, 0xbf, 0xbd);
      }
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  const bitLength = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(Math.floor(bitLength / Math.pow(2, i * 8)) & 0xff);
  const rotr = (x: number, n: number) => ((x >>> n) | (x << (32 - n))) >>> 0;
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w: number[] = new Array(64).fill(0);
  for (let block = 0; block < bytes.length; block += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = ((bytes[block + i * 4] << 24) | (bytes[block + i * 4 + 1] << 16) |
        (bytes[block + i * 4 + 2] << 8) | bytes[block + i * 4 + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
      const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const s1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + s1 + ch + SHA_K[i] + w[i]) >>> 0;
      const s0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (s0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, "0"))
    .join("");
}

/* Item 66: audit hash chain. Each entry hashes its own facts plus
   the hash before it, so changing, removing or reordering any entry
   breaks every hash after it. Citizen details never belong in an
   audit entry: a case reference and an officer reference are enough. */
export const AUDIT_ACTIONS = ["view", "change", "approve", "export", "print", "delete"] as const;
export const AUDIT_GENESIS_HASH = "0".repeat(64);
const HASH_SHAPE = /^[0-9a-f]{64}$/;
const auditFieldProblems = (entry: Record<string, unknown>): string[] => {
  const problems: string[] = [...secretProblems(entry)];
  for (const field of ["full_name", "date_of_birth", "national_id", "national_identity_number", "passport_number", "photo", "address"]) {
    if (text(entry[field])) {
      problems.push("Citizen details must not be written into the audit chain. Use the case reference only.");
      break;
    }
  }
  const action = text(entry.action).toLowerCase();
  if (!(AUDIT_ACTIONS as readonly string[]).includes(action)) {
    problems.push("Audit action must be one of view, change, approve, export, print or delete.");
  }
  for (const field of ["actor_reference", "case_reference"]) {
    const value = text(entry[field]);
    if (!value) problems.push("Every audit entry needs a " + field.replace("_", " ") + ".");
    else if (/[|\n\r]/.test(value)) problems.push("An audit reference must not contain a bar or a new line.");
  }
  return problems;
};
export function auditEntryHash(entry: unknown): string {
  if (!isRecord(entry)) return "";
  const at = time(entry.at);
  const sequence = finite(entry.sequence);
  if (at === null || sequence === null || !Number.isInteger(sequence) || sequence < 1) return "";
  const previous = text(entry.previous_hash).toLowerCase();
  if (!HASH_SHAPE.test(previous)) return "";
  const canonical = [
    "portagov-audit-v1",
    String(sequence),
    new Date(at).toISOString(),
    text(entry.actor_reference),
    text(entry.action).toLowerCase(),
    text(entry.case_reference),
    previous,
  ].join("|");
  return sha256Hex(canonical);
}
export function auditChainCheck(entries: unknown, now: number) {
  const problems: string[] = [];
  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, checked: 0, headHash: "", problems: ["No audit entries can be checked, so no chain is claimed."] };
  }
  if (!Number.isFinite(now)) problems.push("Today cannot be checked, so no chain is claimed.");
  let previousHash = AUDIT_GENESIS_HASH;
  let previousAt = -Infinity;
  let firstSequence: number | null = null;
  const seenHashes = new Set<string>();
  entries.forEach((entry, index) => {
    const label = "Entry " + String(index + 1) + ": ";
    if (!isRecord(entry)) {
      problems.push(label + "this entry cannot be read.");
      return;
    }
    for (const p of auditFieldProblems(entry)) problems.push(label + p);
    const sequence = finite(entry.sequence);
    if (sequence === null || !Number.isInteger(sequence) || sequence < 1) {
      problems.push(label + "sequence number cannot be checked.");
    } else if (firstSequence === null) {
      firstSequence = sequence;
      if (sequence !== 1) problems.push(label + "a full chain starts at sequence 1. A partial chain proves nothing about the missing entries.");
    } else if (sequence !== firstSequence + index) {
      problems.push(label + "sequence is out of order or an entry is missing.");
    }
    const at = time(entry.at);
    if (at === null) problems.push(label + "time is not recorded.");
    else {
      if (Number.isFinite(now) && at > now) problems.push(label + "time is in the future, so it cannot be trusted.");
      if (at < previousAt) problems.push(label + "time goes backwards, so the order cannot be trusted.");
      previousAt = at;
    }
    const previous = text(entry.previous_hash).toLowerCase();
    if (!HASH_SHAPE.test(previous)) {
      problems.push(label + "previous hash is missing or malformed.");
    } else if (previous !== previousHash) {
      problems.push(label + "previous hash does not match the entry before it. The chain is broken here.");
    }
    const claimed = text(entry.entry_hash).toLowerCase();
    if (!HASH_SHAPE.test(claimed)) {
      problems.push(label + "entry hash is missing or malformed.");
    } else {
      if (seenHashes.has(claimed)) problems.push(label + "this hash appears twice. A copied entry is refused.");
      seenHashes.add(claimed);
      const recomputed = auditEntryHash(entry);
      if (!recomputed) problems.push(label + "this entry cannot be recomputed, so it is not trusted.");
      else if (recomputed !== claimed) {
        problems.push(label + "hash does not match the facts in this entry. Something was changed after it was written.");
      }
    }
    previousHash = HASH_SHAPE.test(claimed) ? claimed : previousHash;
  });
  return {
    ok: problems.length === 0,
    checked: entries.length,
    headHash: problems.length === 0 ? previousHash : "",
    problems,
  };
}
export function nextAuditEntry(entries: unknown, draft: unknown, now: number) {
  const problems: string[] = [];
  let sequence = 1;
  let previousHash = AUDIT_GENESIS_HASH;
  if (Array.isArray(entries) && entries.length > 0) {
    const check = auditChainCheck(entries, now);
    if (!check.ok) {
      return { ok: false, entry: null, problems: ["The existing chain does not verify, so nothing may be added to it. " + check.problems.join(" ")] };
    }
    sequence = entries.length + 1;
    previousHash = check.headHash;
  } else if (!Array.isArray(entries)) {
    problems.push("The existing chain cannot be checked, so nothing may be added to it.");
  }
  if (!isRecord(draft)) {
    problems.push("No audit action is open.");
    return { ok: false, entry: null, problems };
  }
  problems.push(...auditFieldProblems(draft));
  const at = time(draft.at) ?? (Number.isFinite(now) ? now : null);
  if (at === null) problems.push("The time of this action cannot be checked.");
  else if (Number.isFinite(now) && at > now) problems.push("The time of this action is in the future.");
  if (problems.length > 0 || at === null) return { ok: false, entry: null, problems };
  const entry = {
    sequence,
    at: new Date(at).toISOString(),
    actor_reference: text(draft.actor_reference),
    action: text(draft.action).toLowerCase(),
    case_reference: text(draft.case_reference),
    previous_hash: previousHash,
    entry_hash: "",
  };
  entry.entry_hash = auditEntryHash(entry);
  return { ok: entry.entry_hash !== "", entry, problems: entry.entry_hash ? [] : ["This entry could not be hashed, so it was not written."] };
}

/* Item 67: abuse defence. One sign in attempt decision. The citizen
   facing message is always the same plain words, so an attacker
   learns nothing about which signal fired or whether an account
   exists. Counts that cannot be checked refuse the attempt. */
const ABUSE_MESSAGE = "We could not complete that sign in. Wait a little, check your details, or use the recovery path.";
export function abuseDefenceDecision(attempt: unknown, now: number) {
  const refuse = (state: string, retryAfterMinutes: number, reason: string) =>
    ({ allowed: false, state, retryAfterMinutes, message: ABUSE_MESSAGE, reason });
  if (!isRecord(attempt)) return refuse("cannot check", 15, "No sign in attempt can be checked.");
  if (secretProblems(attempt).length > 0) {
    return refuse("refused", 15, "Secret values must never be sent to this checker.");
  }
  if (!Number.isFinite(now)) return refuse("cannot check", 15, "Today cannot be checked, so this attempt is refused for now.");
  const failed = finite(attempt.failed_attempts);
  const requests = finite(attempt.requests_this_minute);
  const limit = finite(attempt.rate_limit_per_minute);
  if (failed === null || failed < 0 || !Number.isInteger(failed) ||
      requests === null || requests < 0 || !Number.isInteger(requests) ||
      limit === null || limit < 1 || limit > 600 || !Number.isInteger(limit)) {
    return refuse("cannot check", 15, "Attempt counts cannot be checked, so this attempt is refused for now.");
  }
  const lockedUntil = attempt.locked_until === undefined || attempt.locked_until === null || attempt.locked_until === ""
    ? null
    : time(attempt.locked_until);
  if (attempt.locked_until !== undefined && attempt.locked_until !== null && attempt.locked_until !== "" && lockedUntil === null) {
    return refuse("cannot check", 15, "The lock time cannot be checked, so this attempt is refused for now.");
  }
  if (lockedUntil !== null && lockedUntil > now) {
    const retry = Math.max(1, Math.ceil((lockedUntil - now) / 60000));
    return refuse("locked", retry, attempt.safe_recovery_recorded === true
      ? "This account is locked for a short time. Safe recovery is recorded."
      : "This account is locked for a short time, and safe recovery is not recorded. A person must help.");
  }
  if (requests >= limit) {
    return refuse("rate limited", 1, "Too many requests from this connection in one minute.");
  }
  const bot = text(attempt.bot_signal).toLowerCase();
  if (bot !== "none" && bot !== "low" && bot !== "high") {
    return refuse("cannot check", 15, "The bot signal cannot be checked, so this attempt is refused for now.");
  }
  if (attempt.credential_stuffing_signal === true || bot === "high") {
    return refuse("locked", 15, "This attempt looks like automated guessing and is refused. The account locks briefly and safe recovery stays open.");
  }
  if (failed >= 5) {
    return refuse("locked", 15, attempt.safe_recovery_recorded === true
      ? "Too many wrong tries. The account locks for 15 minutes and safe recovery is recorded."
      : "Too many wrong tries. The account locks for 15 minutes, and safe recovery is not recorded. A person must help.");
  }
  if (failed >= 3 || bot === "low") {
    return refuse("extra check", 0, "An extra check is needed before this sign in can continue.");
  }
  return { allowed: true, state: "allowed", retryAfterMinutes: 0, message: "Sign in may continue.", reason: "Within every abuse limit." };
}
export function abuseDefenceReadiness(config: unknown) {
  const blockers: string[] = [];
  if (!isRecord(config)) return { ready: false, blockers: ["No abuse defence setup is open."] };
  blockers.push(...secretProblems(config));
  const signInLimit = finite(config.sign_in_rate_limit_per_minute);
  if (signInLimit === null || !Number.isInteger(signInLimit) || signInLimit < 1 || signInLimit > 60) {
    blockers.push("A sign in rate limit between 1 and 60 a minute is required.");
  }
  const codeLimit = finite(config.code_rate_limit_per_hour);
  if (codeLimit === null || !Number.isInteger(codeLimit) || codeLimit < 1 || codeLimit > 20) {
    blockers.push("A sign in code limit between 1 and 20 an hour is required, so codes cannot be guessed or spammed.");
  }
  if (config.bot_defence_on !== true) blockers.push("Bot defence is not recorded as on.");
  if (config.credential_stuffing_defence_on !== true) blockers.push("Credential stuffing defence is not recorded as on.");
  const lockAfter = finite(config.lock_after_failures);
  if (lockAfter === null || !Number.isInteger(lockAfter) || lockAfter < 3 || lockAfter > 10) {
    blockers.push("The account must lock after 3 to 10 wrong tries, never on the first mistake and never without a lock.");
  }
  const lockMinutes = finite(config.lock_minutes);
  if (lockMinutes === null || !Number.isInteger(lockMinutes) || lockMinutes < 5 || lockMinutes > 60) {
    blockers.push("The lock must last 5 to 60 minutes. A permanent lock punishes the real owner.");
  }
  if (config.safe_recovery_recorded !== true) blockers.push("Safe recovery is not recorded, so a lock could shut out the real owner.");
  if (config.generic_error_messages !== true) {
    blockers.push("Sign in errors must stay generic, so nobody can learn whether an account exists.");
  }
  if (!text(config.alert_owner) || negated(config.alert_owner)) {
    blockers.push("No named owner is recorded for abuse alerts.");
  }
  return { ready: blockers.length === 0, blockers };
}

/* Item 68: session security. Evidence only: the cookie value itself
   is refused. Officers idle out quickly, every cookie is secure and
   hidden from page scripts, and a new device always alerts. */
const PRIVILEGED_ROLES = ["institution officer", "staff", "platform administrator"];
export function sessionSecurityCheck(session: unknown, now: number) {
  const problems: string[] = [];
  if (!isRecord(session)) return { ok: false, state: "cannot check", problems: ["No session is open."] };
  problems.push(...secretProblems(session));
  if (!Number.isFinite(now)) problems.push("Today cannot be checked, so no session is claimed.");
  const role = text(session.role).toLowerCase();
  const privileged = PRIVILEGED_ROLES.includes(role);
  if (!privileged && role !== "citizen") {
    problems.push("Session kind must be citizen, institution officer, staff or platform administrator.");
  }
  if (session.cookie_http_only !== true) {
    problems.push("The session cookie must be hidden from page scripts.");
  }
  if (session.cookie_secure !== true) {
    problems.push("The session cookie must travel over secure connections only.");
  }
  const sameSite = text(session.cookie_same_site).toLowerCase();
  if (sameSite !== "strict" && sameSite !== "lax") {
    problems.push("The session cookie must refuse cross site sending. Strict or lax only.");
  }
  if (session.token_in_url !== false) {
    problems.push("A session token must never travel in a web address, where it leaks into logs and history.");
  }
  if (session.token_in_page_storage !== false) {
    problems.push("A session token must never sit in page storage, where a script flaw can steal it.");
  }
  const idleLimit = finite(session.idle_timeout_minutes);
  const idleMax = privileged ? 15 : 60;
  if (idleLimit === null || !Number.isInteger(idleLimit) || idleLimit < 1 || idleLimit > idleMax) {
    problems.push(privileged
      ? "Officer sessions must idle out within 15 minutes."
      : "Citizen sessions must idle out within 60 minutes.");
  }
  const absoluteLimit = finite(session.absolute_timeout_hours);
  const absoluteMax = privileged ? 12 : 24 * 30;
  if (absoluteLimit === null || !Number.isInteger(absoluteLimit) || absoluteLimit < 1 || absoluteLimit > absoluteMax) {
    problems.push(privileged
      ? "Officer sessions must end within 12 hours however active they are."
      : "Citizen sessions must end within 30 days however active they are.");
  }
  const issuedAt = time(session.issued_at);
  const lastActiveAt = time(session.last_active_at);
  let state = "active";
  if (issuedAt === null || lastActiveAt === null) {
    problems.push("Session start and last activity must both be recorded.");
    state = "cannot check";
  } else if (Number.isFinite(now)) {
    if (issuedAt > now || lastActiveAt > now || lastActiveAt < issuedAt) {
      problems.push("Session times cannot be trusted.");
      state = "cannot check";
    } else if (idleLimit !== null && now - lastActiveAt > idleLimit * 60000) {
      state = "expired";
      problems.push("This session sat idle too long and must sign in again.");
    } else if (absoluteLimit !== null && now - issuedAt > absoluteLimit * 3600000) {
      state = "expired";
      problems.push("This session reached its longest life and must sign in again.");
    }
  }
  if (session.device_known !== true && session.device_known !== false) {
    problems.push("Whether this device is known cannot be checked.");
  } else if (session.device_known === false && session.new_device_alert_sent !== true) {
    problems.push("A new device signed in and no alert is recorded. The account owner must be told.");
  }
  if (!text(session.device_name)) {
    problems.push("The device is not named, so it cannot be recognised or signed out later.");
  }
  if (problems.length > 0 && state === "active") state = "refused";
  return { ok: problems.length === 0, state, problems };
}

/* Item 69: secrets discipline. A secret is named, owned, stored in
   an approved place, kept out of code, chat, Relay and logs, and
   rotated on a schedule. The value itself is refused everywhere,
   and the note scanner reports kinds only, never the value. */
export const SECRET_STORES = ["server environment", "secure vault", "provider secret store"] as const;
const SECRET_PATTERNS: { kind: string; pattern: RegExp }[] = [
  { kind: "private key block", pattern: /BEGIN [A-Z ]*PRIVATE KEY/ },
  { kind: "database address with a password", pattern: /\b(?:postgres|postgresql|mysql|mongodb|redis):\/\/[^\s/:@]+:[^\s/@]+@/i },
  { kind: "cloud access key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: "bearer token", pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/ },
  { kind: "secret assignment", pattern: /\b(?:api[_-]?key|secret|password|token)\s*[:=]\s*\S{8,}/i },
  { kind: "live payment key", pattern: /\b(?:sk|rk)_live_[A-Za-z0-9]{10,}/ },
];
export function secretTextScan(value: unknown): string[] {
  const scanned = text(value);
  if (!scanned) return [];
  const kinds: string[] = [];
  for (const { kind, pattern } of SECRET_PATTERNS) {
    if (pattern.test(scanned)) kinds.push(kind);
  }
  return kinds;
}
export function secretsDisciplineCheck(record: unknown, now: number) {
  const blockers: string[] = [];
  if (!isRecord(record)) return { ready: false, blockers: ["No secret record is open."] };
  blockers.push(...secretProblems(record));
  const name = text(record.secret_name);
  if (!name) blockers.push("The secret is not named. Name it here, never type its value here.");
  else if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(name)) {
    blockers.push("Secret names use capital letters, numbers and underscores, like a setting name. A value typed here is refused.");
  }
  const store = text(record.stored_in).toLowerCase();
  if (!(SECRET_STORES as readonly string[]).includes(store)) {
    blockers.push("Secrets live in the server environment, the secure vault or a provider secret store. Nowhere else.");
  }
  for (const [field, place] of [
    ["in_code", "code"],
    ["in_chat", "chat"],
    ["in_relay", "Relay"],
    ["in_logs", "logs"],
  ] as const) {
    if (record[field] !== false) {
      blockers.push("It is not recorded that this secret stays out of " + place + ". Out of " + place + " must be checked and recorded.");
    }
  }
  if (record.exposed === true) {
    blockers.push("This secret was exposed. Rotate it now, revoke the old value, and record both before anything else.");
  } else if (record.exposed !== false) {
    blockers.push("Whether this secret was ever exposed cannot be checked.");
  }
  if (!text(record.owner) || negated(record.owner)) blockers.push("No named owner is recorded for this secret.");
  if (!text(record.scope)) blockers.push("What this secret may reach is not recorded. Least reach only.");
  const access = record.access_list;
  if (!Array.isArray(access) || access.length === 0 || access.some((a) => !text(a))) {
    blockers.push("Who may use this secret is not recorded by name.");
  } else if (access.some((a) => /^(everyone|all|public|anyone)$/i.test(text(a)))) {
    blockers.push("A secret open to everyone is not a secret. Name the people and services only.");
  }
  const rotatedAt = time(record.last_rotated_at);
  const dueAt = time(record.rotation_due_at);
  if (rotatedAt === null) blockers.push("Last rotation is not recorded.");
  else if (!Number.isFinite(now) || rotatedAt > now) blockers.push("Last rotation cannot be checked or is in the future.");
  if (dueAt === null) blockers.push("Next rotation is not scheduled.");
  else if (!Number.isFinite(now) || dueAt <= now) blockers.push("Rotation is due or overdue. Rotate before this can pass.");
  else if (rotatedAt !== null && dueAt - rotatedAt > 180 * 86400000) {
    blockers.push("Rotation is scheduled more than 180 days apart. Secrets rotate at least twice a year.");
  }
  const noteKinds = secretTextScan(record.note);
  if (noteKinds.length > 0) {
    blockers.push("The note appears to contain a " + noteKinds.join(" and a ") + ". Remove it, treat that secret as exposed, and rotate it. The value is never shown here.");
  }
  return { ready: blockers.length === 0, blockers };
}

/* Item 70: backup and restore proof. Evidence only: this checker
   takes no backup and restores nothing. A backup nobody has
   restored is a hope, not a proof, so a recent restore into an
   isolated place, with records checked, is required to pass. */
export function backupRestoreProof(record: unknown, now: number) {
  const blockers: string[] = [];
  if (!isRecord(record)) return { ready: false, backupAgeHours: null as number | null, blockers: ["No backup record is open."] };
  blockers.push(...secretProblems(record));
  if (!Number.isFinite(now)) blockers.push("Today cannot be checked, so no backup is claimed.");
  const completedAt = time(record.backup_completed_at);
  let backupAgeHours: number | null = null;
  if (completedAt === null) {
    blockers.push("Last completed backup is not recorded.");
  } else if (Number.isFinite(now)) {
    if (completedAt > now) blockers.push("Last backup time is in the future, so it cannot be trusted.");
    else {
      backupAgeHours = Math.floor((now - completedAt) / 3600000);
      if (now - completedAt > 26 * 3600000) {
        blockers.push("The last completed backup is more than a day old. Daily backup must complete every day.");
      }
    }
  }
  if (record.includes_database !== true) blockers.push("The backup is not recorded as including the database.");
  if (record.includes_uploads !== true) {
    blockers.push("The backup is not recorded as including citizen uploads. A database without its documents is half a restore.");
  }
  if (record.encrypted !== true) blockers.push("The backup is not recorded as encrypted.");
  if (record.encryption_key_stored_separately !== true) {
    blockers.push("The backup key must be stored away from the backup itself, or one theft takes both.");
  }
  if (record.stored_away_from_server !== true) {
    blockers.push("The backup must live away from the live server, so one failure cannot take both.");
  }
  if (record.checksum_verified !== true) {
    blockers.push("Backup contents are not recorded as checksum verified, so silent damage would pass unseen.");
  }
  const restoredAt = time(record.restore_tested_at);
  if (restoredAt === null) {
    blockers.push("No restore test is recorded. A backup nobody has restored is a hope, not a proof.");
  } else if (Number.isFinite(now)) {
    if (restoredAt > now) blockers.push("Restore test time is in the future, so it cannot be trusted.");
    else if (now - restoredAt > 90 * 86400000) blockers.push("The last restore test is more than 90 days old. Test again.");
  }
  if (text(record.restore_result).toLowerCase() !== "passed" || negated(record.restore_result)) {
    blockers.push("The restore test result is not recorded as passed.");
  }
  if (record.restore_target_isolated !== true) {
    blockers.push("The restore test must land in an isolated place, never over the live system.");
  }
  const recordsChecked = finite(record.records_checked);
  if (recordsChecked === null || !Number.isInteger(recordsChecked) || recordsChecked < 1) {
    blockers.push("How many restored records were checked is not recorded.");
  }
  if (record.point_in_time_recovery !== true) {
    blockers.push("Point in time recovery is not recorded, so a bad hour could only roll back a whole day.");
  }
  const retention = finite(record.retention_days);
  if (retention === null || !Number.isInteger(retention) || retention < 7 || retention > 365) {
    blockers.push("Backup retention must be recorded between 7 and 365 days.");
  }
  if (!text(record.owner) || negated(record.owner)) blockers.push("No named owner is recorded for backup and restore.");
  const nextTest = time(record.next_restore_test_due_at);
  if (nextTest === null) blockers.push("The next restore test is not scheduled.");
  else if (!Number.isFinite(now) || nextTest <= now) blockers.push("The next restore test is due or overdue.");
  return { ready: blockers.length === 0, backupAgeHours, blockers };
}
