/* PortaGov Agent and county centre items 46 to 50.
   Pure helpers, tested without a browser. Fail closed: missing,
   malformed, negative, expired or negated evidence is a blocker,
   never a pass. Nothing here invents verification, cash approval,
   sync success or suspension: where the backend has no endpoint,
   the screen must label the record a device draft. */

export const AGENT_ITEMS = [
  { item: 46, title: "Agent registration and verification", wiring: "partial", note: "Registered agents load from PortaGov. Identity, training and trust evidence still need backend records." },
  { item: 47, title: "Assisted application mode", wiring: "live", note: "Citizen consent is required before submit and ends when the agent signs out. The agent never keeps wallet access." },
  { item: 48, title: "Cash payment receipting", wiring: "device draft", note: "Cash is accepted only where PortaGov approved it. Receipt and reconciliation records stay on this device until a backend endpoint exists." },
  { item: 49, title: "Offline county mode", wiring: "device draft", note: "Queued work stays on this device until sync is proved. A queued item is never shown as submitted." },
  { item: 50, title: "Agent audit and suspension", wiring: "partial", note: "Assisted cases carry the agent name. Consent linked audit and suspension records still need backend endpoints." },
] as const;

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
  "authorised", "authorized", "good standing", "in good standing",
]);
const goodStatus = (v: unknown): boolean =>
  GOOD_STATUS.has(text(v).toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " "));
/* Negated or revoked wording is never positive evidence. */
const negated = (v: unknown): boolean =>
  /\b(not|no|never|without|un|non|dis|revoked|withdrawn|suspended|expired|refused|rejected|failed|cancelled|canceled)\b/i.test(text(v)) ||
  /^(un|non|dis)[a-z]/i.test(text(v));

export function agentReadiness(agent: unknown, now: number) {
  const blockers: string[] = [];
  if (!isRecord(agent)) return { ready: false, blockers: ["No agent record is loaded."], trustScore: null as number | null };
  if (agent.active !== true) blockers.push("This agent is not active.");
  if (agent.suspended === true || !goodStatus(agent.status)) blockers.push("Agent status is not recorded as active and in good standing. Pending, negated or missing status blocks.");
  if (!text(agent.full_name)) blockers.push("Agent name is missing.");
  if (!text(agent.county)) blockers.push("Agent county is missing.");
  if (!text(agent.service_centre) && !text(agent.location)) blockers.push("Agent location is missing.");
  if (agent.identity_verified !== true) blockers.push("Identity verification is not recorded.");
  if (agent.training_complete !== true) blockers.push("Training completion is not recorded.");
  const expiry = time(agent.verification_expires_at);
  if (expiry === null) blockers.push("Verification expiry is not recorded.");
  else if (!Number.isFinite(now) || expiry <= now) blockers.push("Verification has expired or the time cannot be checked.");
  const done = finite(agent.assisted_completed);
  const complaints = finite(agent.complaints_upheld);
  let trustScore: number | null = null;
  if (done === null || complaints === null || done < 0 || complaints < 0 || !Number.isInteger(done) || !Number.isInteger(complaints)) {
    blockers.push("Trust evidence is missing or malformed.");
  } else if (done + complaints === 0) {
    blockers.push("No assisted case evidence yet, so no trust score is claimed.");
  } else {
    trustScore = Math.round((done / (done + complaints)) * 100);
  }
  return { ready: blockers.length === 0, blockers, trustScore };
}

export function assistedSessionProblems(session: unknown, now: number): string[] {
  const problems: string[] = [];
  if (!isRecord(session)) return ["No assisted session is open."];
  if (!text(session.agent_id) && finite(session.agent_id) === null) problems.push("The agent is not identified.");
  if (!text(session.citizen_id) && finite(session.citizen_id) === null) problems.push("The citizen is not identified.");
  if (session.citizen_present !== true) problems.push("The citizen must be present.");
  if (session.consent_given !== true) problems.push("Citizen consent is not recorded.");
  if (text(session.consent_scope) !== "assisted application") problems.push("Consent scope must be the assisted application only.");
  if (session.wallet_access_after_session !== false) problems.push("Wallet access after the session must be off.");
  const start = time(session.started_at);
  const end = time(session.ends_at);
  if (start === null || end === null || !Number.isFinite(now)) problems.push("Session times cannot be checked.");
  else {
    if (end <= start) problems.push("Session end must be after its start.");
    if (now < start) problems.push("Session has not started.");
    if (now >= end) problems.push("Session has ended. Consent must be given again.");
    if (end - start > 2 * 60 * 60 * 1000) problems.push("Session is longer than two hours.");
  }
  return problems;
}

export function cashReconciliation(receipts: unknown, approved: unknown, dayStart: number, dayEnd: number) {
  const problems: string[] = [];
  if (approved !== true) problems.push("Cash receipting is not approved for this centre.");
  if (!Array.isArray(receipts)) return { ok: false, total: 0, count: 0, problems: [...problems, "Receipt list cannot be checked."] };
  if (!Number.isFinite(dayStart) || !Number.isFinite(dayEnd) || dayEnd <= dayStart) problems.push("Reconciliation day cannot be checked.");
  const seen = new Set<string>();
  let total = 0;
  for (const r of receipts) {
    if (!isRecord(r)) { problems.push("A receipt record is malformed."); continue; }
    const ref = text(r.receipt_ref);
    const appRef = text(r.application_ref);
    const amount = finite(r.amount);
    const at = time(r.received_at);
    if (!ref || !appRef) problems.push("A receipt is missing its receipt or application reference.");
    if (ref && seen.has(ref)) problems.push("Duplicate receipt reference " + ref + ".");
    if (ref) seen.add(ref);
    if (amount === null || amount <= 0) problems.push("Receipt " + (ref || "unknown") + " has no positive amount.");
    else total += amount;
    if (at === null || at < dayStart || at >= dayEnd) problems.push("Receipt " + (ref || "unknown") + " is outside the reconciliation day.");
    if (negated(r.status) || text(r.status).toLowerCase() !== "received") problems.push("Receipt " + (ref || "unknown") + " is not recorded as received.");
  }
  return { ok: problems.length === 0, total: Math.round(total * 100) / 100, count: receipts.length, problems };
}

export function offlineQueueState(items: unknown) {
  const problems: string[] = [];
  if (!Array.isArray(items)) return { ok: false, ready: 0, conflicts: [] as string[], problems: ["Offline queue cannot be checked."] };
  const byKey = new Map<string, string>();
  const conflicts: string[] = [];
  let ready = 0;
  for (const item of items) {
    if (!isRecord(item)) { problems.push("A queued item is malformed."); continue; }
    const key = text(item.idempotency_key);
    const payload = text(item.payload_hash);
    if (!key || !payload) { problems.push("A queued item is missing its idempotency key or payload hash."); continue; }
    const prior = byKey.get(key);
    if (prior !== undefined && prior !== payload) conflicts.push(key);
    else if (prior === undefined) { byKey.set(key, payload); ready += 1; }
    const state = text(item.state).toLowerCase();
    if (!["queued", "draft", "ready to sync", "submitted"].includes(state)) {
      problems.push("Queued item " + key + " has a state that cannot be checked.");
    }
    if (state === "submitted" && item.sync_proved !== true) {
      problems.push("Queued item " + key + " claims submitted without sync proof.");
    }
  }
  if (conflicts.length) problems.push("Conflicting queued items need a person to check them before sync.");
  return { ok: problems.length === 0, ready, conflicts, problems };
}

export function agentAuditSummary(cases: unknown, agentId: unknown) {
  const problems: string[] = [];
  const id = text(agentId) || (finite(agentId) !== null ? String(agentId) : "");
  if (!id) return { ok: false, linked: 0, missingConsent: 0, suspensionReview: false, problems: ["The agent is not identified."] };
  if (!Array.isArray(cases)) return { ok: false, linked: 0, missingConsent: 0, suspensionReview: false, problems: ["Assisted case list cannot be checked."] };
  let linked = 0;
  let missingConsent = 0;
  let upheld = 0;
  for (const c of cases) {
    if (!isRecord(c)) { problems.push("An assisted case record is malformed."); continue; }
    const caseAgent = text(c.agent_id) || (finite(c.agent_id) !== null ? String(c.agent_id) : "");
    if (caseAgent !== id) continue;
    linked += 1;
    if (c.consent_recorded !== true) missingConsent += 1;
    if (c.complaint_upheld === true) upheld += 1;
  }
  if (missingConsent > 0) problems.push(missingConsent + " assisted case or cases have no consent record.");
  const suspensionReview = missingConsent > 0 || upheld >= 3;
  if (suspensionReview) problems.push("Suspension review is required by a person. Nothing is suspended automatically here.");
  return { ok: problems.length === 0, linked, missingConsent, suspensionReview, problems };
}
