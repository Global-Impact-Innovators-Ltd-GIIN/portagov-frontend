const assert = require("assert");
const fs = require("fs");
const appPath = ["src/portagov/App.tsx", "agent-items4650.patch"].find((f) => fs.existsSync(f));
const app = appPath ? fs.readFileSync(appPath, "utf8").replace(/\r\n/g, "\n") : "";
const { AGENT_ITEMS, agentReadiness, assistedSessionProblems, cashReconciliation, offlineQueueState, agentAuditSummary } =
  require("../src/portagov/agentCentre.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };
const NOW = Date.parse("2026-12-26T10:00:00Z");
const agent = { active: true, status: "active", full_name: "Made Up Agent", county: "Bong", service_centre: "Gbarnga", identity_verified: true, training_complete: true, verification_expires_at: "2027-06-01T00:00:00Z", assisted_completed: 9, complaints_upheld: 1 };

t("items 46 to 50 listed once with honest wiring", () => {
  assert.deepStrictEqual(AGENT_ITEMS.map((i) => i.item), [46, 47, 48, 49, 50]);
  assert.ok(AGENT_ITEMS.every((i) => ["live", "partial", "device draft"].includes(i.wiring)));
  assert.ok(app.includes("AgentCentrePanel"));
  assert.ok(app.includes("device draft"));
  for (const needle of ["cashReconciliation", "offlineQueueState", "agentAuditSummary", "assistedSessionProblems",
    "Add cash receipt draft", "Add to offline queue draft", "Refresh audit draft",
    "Consent ends on agent sign out", "signOutAgent", "clearConsent",
    "assisted submit is closed", "readyNow.ready"]) {
    assert.ok(app.includes(needle), needle);
  }
});
t("46 ready only with full evidence and trust from counts", () => {
  const r = agentReadiness(agent, NOW);
  assert.strictEqual(r.ready, true); assert.strictEqual(r.trustScore, 90);
  for (const bad of [null, undefined, [], "x", { ...agent, active: false }, { ...agent, suspended: true },
    { ...agent, identity_verified: "yes" }, { ...agent, training_complete: undefined },
    { ...agent, verification_expires_at: "2020-01-01" }, { ...agent, verification_expires_at: "junk" },
    { ...agent, assisted_completed: -1 }, { ...agent, assisted_completed: NaN },
    { ...agent, assisted_completed: 0, complaints_upheld: 0 }, { ...agent, county: " " }]) {
    assert.strictEqual(agentReadiness(bad, NOW).ready, false, JSON.stringify(bad));
  }
  assert.strictEqual(agentReadiness(agent, NaN).ready, false);
  for (const status of ["Not confirmed", "Not ready", "Not approved", "Not completed",
    "No longer approved", "Un-approved", "Yet to be approved", "pending", "", "  ",
    "awaiting approval", "in review", "unknown", undefined, null, 1]) {
    assert.strictEqual(agentReadiness({ ...agent, status }, NOW).ready, false, String(status));
  }
  for (const status of ["active", "Approved", "verified", "good standing", "in good standing"]) {
    assert.strictEqual(agentReadiness({ ...agent, status }, NOW).ready, true, status);
  }
  assert.strictEqual(agentReadiness({ ...agent, verification_expires_at: "2027-02-31" }, NOW).ready, false);
});
t("47 consent session fails closed", () => {
  const s = { agent_id: 7, citizen_id: 9, citizen_present: true, consent_given: true, consent_scope: "assisted application", wallet_access_after_session: false, started_at: NOW - 60000, ends_at: NOW + 3600000 };
  assert.deepStrictEqual(assistedSessionProblems(s, NOW), []);
  for (const bad of [null, { ...s, consent_given: false }, { ...s, citizen_present: undefined },
    { ...s, consent_scope: "wallet" }, { ...s, wallet_access_after_session: true },
    { ...s, wallet_access_after_session: undefined }, { ...s, ends_at: NOW - 1 },
    { ...s, ends_at: NOW + 3 * 3600000 }, { ...s, started_at: "junk" }]) {
    assert.ok(assistedSessionProblems(bad, NOW).length > 0);
  }
  assert.ok(assistedSessionProblems(s, NaN).length > 0);
  assert.ok(app.includes("citizenConsent"));
});
t("48 cash only where approved, same day, no duplicates", () => {
  const day = Date.parse("2026-12-26T00:00:00Z");
  const receipts = [
    { receipt_ref: "R1", application_ref: "PG-1", amount: 20, received_at: day + 1000, status: "received" },
    { receipt_ref: "R2", application_ref: "PG-2", amount: 5.5, received_at: day + 2000, status: "received" },
  ];
  const ok = cashReconciliation(receipts, true, day, day + 86400000);
  assert.strictEqual(ok.ok, true); assert.strictEqual(ok.total, 25.5);
  assert.strictEqual(cashReconciliation(receipts, false, day, day + 86400000).ok, false);
  assert.strictEqual(cashReconciliation([...receipts, receipts[0]], true, day, day + 86400000).ok, false);
  assert.strictEqual(cashReconciliation([{ ...receipts[0], amount: -20 }], true, day, day + 86400000).ok, false);
  assert.strictEqual(cashReconciliation([{ ...receipts[0], amount: NaN }], true, day, day + 86400000).ok, false);
  assert.strictEqual(cashReconciliation([{ ...receipts[0], status: "not received" }], true, day, day + 86400000).ok, false);
  assert.strictEqual(cashReconciliation([{ ...receipts[0], received_at: day - 1 }], true, day, day + 86400000).ok, false);
  assert.strictEqual(cashReconciliation(null, true, day, day + 86400000).ok, false);
  assert.strictEqual(cashReconciliation(receipts, true, NaN, day).ok, false);
});
t("49 offline queue dedupes, conflicts and unproved submit block", () => {
  const q = [{ idempotency_key: "k1", payload_hash: "h1", state: "queued" }, { idempotency_key: "k1", payload_hash: "h1", state: "queued" }, { idempotency_key: "k2", payload_hash: "h2", state: "queued" }];
  const ok = offlineQueueState(q);
  assert.strictEqual(ok.ok, true); assert.strictEqual(ok.ready, 2);
  assert.strictEqual(offlineQueueState([...q, { idempotency_key: "k2", payload_hash: "other", state: "queued" }]).ok, false);
  assert.strictEqual(offlineQueueState([{ idempotency_key: "k3", payload_hash: "h3", state: "submitted" }]).ok, false);
  assert.strictEqual(offlineQueueState([{ idempotency_key: "k3", payload_hash: "h3", state: "submitted", sync_proved: true }]).ok, true);
  assert.strictEqual(offlineQueueState([{ idempotency_key: "k4", payload_hash: "h4", state: "sent maybe" }]).ok, false);
  assert.strictEqual(offlineQueueState(null).ok, false);
  assert.strictEqual(offlineQueueState([{}]).ok, false);
});
t("50 audit links only this agent, missing consent forces review", () => {
  const cases = [
    { agent_id: 7, consent_recorded: true }, { agent_id: "7", consent_recorded: true },
    { agent_id: 8, consent_recorded: false },
  ];
  const ok = agentAuditSummary(cases, 7);
  assert.strictEqual(ok.ok, true); assert.strictEqual(ok.linked, 2);
  const bad = agentAuditSummary([{ agent_id: 7, consent_recorded: false }], 7);
  assert.strictEqual(bad.ok, false); assert.strictEqual(bad.suspensionReview, true);
  assert.strictEqual(agentAuditSummary(cases, "").ok, false);
  assert.strictEqual(agentAuditSummary(null, 7).ok, false);
  const three = agentAuditSummary([1, 2, 3].map(() => ({ agent_id: 7, consent_recorded: true, complaint_upheld: true })), 7);
  assert.strictEqual(three.suspensionReview, true);
});
console.log(n + " agent items 46 to 50 tests passed");
