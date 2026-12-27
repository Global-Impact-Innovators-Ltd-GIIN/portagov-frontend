const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const appPath = ["src/portagov/App.tsx", "security-items6670.patch"].find((f) => fs.existsSync(f));
const app = appPath ? fs.readFileSync(appPath, "utf8").replace(/\r\n/g, "\n") : "";
const {
  SECURITY_ASSURANCE_ITEMS,
  AUDIT_GENESIS_HASH,
  sha256Hex,
  auditEntryHash,
  auditChainCheck,
  nextAuditEntry,
  abuseDefenceDecision,
  abuseDefenceReadiness,
  sessionSecurityCheck,
  secretTextScan,
  secretsDisciplineCheck,
  backupRestoreProof,
  evidenceNumber,
  evidenceTimestamp,
} = require("../src/portagov/securityAssurance.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };
const NOW = Date.parse("2026-12-26T10:00:00Z");
const DAY = 86400000;

t("items 66 to 70 listed once with honest wiring", () => {
  assert.deepStrictEqual(SECURITY_ASSURANCE_ITEMS.map((i) => i.item), [66, 67, 68, 69, 70]);
  assert.ok(SECURITY_ASSURANCE_ITEMS.every((i) => i.wiring === "partial"));
  for (const needle of ["SecurityAssurancePanel", "auditChainCheck", "abuseDefenceDecision", "sessionSecurityCheck", "secretsDisciplineCheck", "backupRestoreProof", "never typed here", "claims no current backup passes", "evidenceNumber(failedAttempts)", "evidenceNumber(requestsMinute)", "evidenceNumber(idleMinutes)", "evidenceTimestamp(now, minutesIdle, 60000)", "evidenceTimestamp(now, backupHours, 3600000)", "evidenceTimestamp(now, restoreDays, 86400000)", "unknown and refuse, never zero", "Simulated setup evidence", "Simulated session evidence passes", "Simulated secrets discipline evidence", "Simulated backup and restore evidence"]) {
    assert.ok(app.includes(needle), needle);
  }
});

t("66 sha256 matches the system hash", () => {
  for (const s of ["", "abc", "PortaGov audit chain", "x".repeat(200), "héllo ✓", "a|b|c"]) {
    assert.strictEqual(sha256Hex(s), crypto.createHash("sha256").update(s, "utf8").digest("hex"), s);
  }
});

const draft = (action, at) => ({
  actor_reference: "officer-TEST-1",
  action,
  case_reference: "CASE-TEST-1",
  at,
});
function buildChain() {
  const entries = [];
  const actions = ["view", "change", "approve", "export", "print", "delete"];
  actions.forEach((action, i) => {
    const next = nextAuditEntry(entries, draft(action, NOW - (6 - i) * 60000), NOW);
    assert.strictEqual(next.ok, true, JSON.stringify(next.problems));
    entries.push(next.entry);
  });
  return entries;
}
t("66 audit chain verifies and tampering breaks it", () => {
  const entries = buildChain();
  assert.strictEqual(entries[0].previous_hash, AUDIT_GENESIS_HASH);
  assert.strictEqual(entries[1].previous_hash, entries[0].entry_hash);
  const ok = auditChainCheck(entries, NOW);
  assert.strictEqual(ok.ok, true, JSON.stringify(ok.problems));
  assert.strictEqual(ok.checked, 6);
  assert.strictEqual(ok.headHash, entries[5].entry_hash);
  assert.strictEqual(auditEntryHash(entries[2]), entries[2].entry_hash);
  const tamperedAction = entries.map((e, i) => (i === 2 ? { ...e, action: "view" } : e));
  assert.strictEqual(auditChainCheck(tamperedAction, NOW).ok, false);
  const tamperedActor = entries.map((e, i) => (i === 0 ? { ...e, actor_reference: "officer-TEST-9" } : e));
  assert.strictEqual(auditChainCheck(tamperedActor, NOW).ok, false);
  const removed = entries.filter((_, i) => i !== 2);
  assert.strictEqual(auditChainCheck(removed, NOW).ok, false);
  const reordered = [entries[1], entries[0], ...entries.slice(2)];
  assert.strictEqual(auditChainCheck(reordered, NOW).ok, false);
  const copied = [...entries, { ...entries[5], sequence: 7 }];
  assert.strictEqual(auditChainCheck(copied, NOW).ok, false);
  for (const bad of [
    null,
    [],
    entries.map((e, i) => (i === 0 ? { ...e, sequence: 2 } : e)),
    entries.map((e, i) => (i === 1 ? { ...e, action: "peek" } : e)),
    entries.map((e, i) => (i === 1 ? { ...e, full_name: "Made Up Citizen" } : e)),
    entries.map((e, i) => (i === 1 ? { ...e, national_id: "MADE-UP-ID" } : e)),
    entries.map((e, i) => (i === 1 ? { ...e, at: NOW + DAY } : e)),
    entries.map((e, i) => (i === 1 ? { ...e, entry_hash: "not a hash" } : e)),
    entries.map((e, i) => (i === 1 ? { ...e, previous_hash: AUDIT_GENESIS_HASH } : e)),
  ]) {
    assert.strictEqual(auditChainCheck(bad, NOW).ok, false, JSON.stringify(bad));
  }
  assert.strictEqual(auditChainCheck(entries, NaN).ok, false);
  assert.strictEqual(nextAuditEntry(tamperedAction, draft("view", NOW), NOW).ok, false);
  assert.strictEqual(nextAuditEntry(null, draft("view", NOW), NOW).ok, false);
  assert.strictEqual(nextAuditEntry([], { ...draft("view", NOW), case_reference: "CASE|TEST" }, NOW).ok, false);
  assert.strictEqual(nextAuditEntry([], draft("peek", NOW), NOW).ok, false);
});

const attempt = {
  failed_attempts: 0,
  requests_this_minute: 2,
  rate_limit_per_minute: 20,
  bot_signal: "none",
  credential_stuffing_signal: false,
  safe_recovery_recorded: true,
};
t("67 abuse defence locks guessing and stays generic", () => {
  assert.strictEqual(abuseDefenceDecision(attempt, NOW).allowed, true);
  assert.strictEqual(abuseDefenceDecision({ ...attempt, failed_attempts: 2 }, NOW).allowed, true);
  const extra = abuseDefenceDecision({ ...attempt, failed_attempts: 3 }, NOW);
  assert.strictEqual(extra.allowed, false);
  assert.strictEqual(extra.state, "extra check");
  const locked = abuseDefenceDecision({ ...attempt, failed_attempts: 5 }, NOW);
  assert.strictEqual(locked.state, "locked");
  assert.strictEqual(locked.retryAfterMinutes, 15);
  assert.strictEqual(abuseDefenceDecision({ ...attempt, locked_until: NOW + 10 * 60000 }, NOW).retryAfterMinutes, 10);
  assert.strictEqual(abuseDefenceDecision({ ...attempt, locked_until: NOW - 60000 }, NOW).allowed, true);
  assert.strictEqual(abuseDefenceDecision({ ...attempt, requests_this_minute: 20 }, NOW).state, "rate limited");
  assert.strictEqual(abuseDefenceDecision({ ...attempt, credential_stuffing_signal: true }, NOW).state, "locked");
  assert.strictEqual(abuseDefenceDecision({ ...attempt, bot_signal: "high" }, NOW).state, "locked");
  assert.strictEqual(abuseDefenceDecision({ ...attempt, bot_signal: "low" }, NOW).state, "extra check");
  const messages = new Set();
  for (const bad of [
    null,
    { ...attempt, failed_attempts: "many" },
    { ...attempt, failed_attempts: -1 },
    { ...attempt, requests_this_minute: 1.5 },
    { ...attempt, rate_limit_per_minute: 0 },
    { ...attempt, bot_signal: "maybe" },
    { ...attempt, locked_until: "junk" },
    { ...attempt, password: "made up secret value" },
  ]) {
    const r = abuseDefenceDecision(bad, NOW);
    assert.strictEqual(r.allowed, false, JSON.stringify(bad));
    messages.add(r.message);
  }
  assert.strictEqual(abuseDefenceDecision(attempt, NaN).allowed, false);
  messages.add(locked.message);
  messages.add(extra.message);
  assert.strictEqual(messages.size, 1, "citizen facing message must never reveal the signal");
  assert.ok(!locked.message.toLowerCase().includes("account exists"));
});

const abuseConfig = {
  sign_in_rate_limit_per_minute: 20,
  code_rate_limit_per_hour: 5,
  bot_defence_on: true,
  credential_stuffing_defence_on: true,
  lock_after_failures: 5,
  lock_minutes: 15,
  safe_recovery_recorded: true,
  generic_error_messages: true,
  alert_owner: "PortaGov security owner",
};
t("67 abuse defence setup fails closed", () => {
  assert.strictEqual(abuseDefenceReadiness(abuseConfig).ready, true);
  for (const bad of [
    null,
    { ...abuseConfig, sign_in_rate_limit_per_minute: 0 },
    { ...abuseConfig, sign_in_rate_limit_per_minute: 1000 },
    { ...abuseConfig, code_rate_limit_per_hour: 100 },
    { ...abuseConfig, bot_defence_on: false },
    { ...abuseConfig, credential_stuffing_defence_on: "yes" },
    { ...abuseConfig, lock_after_failures: 1 },
    { ...abuseConfig, lock_after_failures: 99 },
    { ...abuseConfig, lock_minutes: 0 },
    { ...abuseConfig, lock_minutes: 10000 },
    { ...abuseConfig, safe_recovery_recorded: false },
    { ...abuseConfig, generic_error_messages: false },
    { ...abuseConfig, alert_owner: "" },
    { ...abuseConfig, alert_owner: "not assigned" },
  ]) {
    assert.strictEqual(abuseDefenceReadiness(bad).ready, false, JSON.stringify(bad));
  }
});

const session = {
  role: "institution officer",
  cookie_http_only: true,
  cookie_secure: true,
  cookie_same_site: "strict",
  token_in_url: false,
  token_in_page_storage: false,
  idle_timeout_minutes: 15,
  absolute_timeout_hours: 12,
  issued_at: NOW - 3600000,
  last_active_at: NOW - 60000,
  device_known: true,
  new_device_alert_sent: false,
  device_name: "Officer phone",
};
t("68 session security idles officers out and alerts new devices", () => {
  const ok = sessionSecurityCheck(session, NOW);
  assert.strictEqual(ok.ok, true, JSON.stringify(ok.problems));
  assert.strictEqual(ok.state, "active");
  assert.strictEqual(sessionSecurityCheck({ ...session, role: "citizen", idle_timeout_minutes: 60, absolute_timeout_hours: 24 * 30 }, NOW).ok, true);
  assert.strictEqual(sessionSecurityCheck({ ...session, device_known: false, new_device_alert_sent: true }, NOW).ok, true);
  const idle = sessionSecurityCheck({ ...session, last_active_at: NOW - 16 * 60000 }, NOW);
  assert.strictEqual(idle.ok, false);
  assert.strictEqual(idle.state, "expired");
  const absolute = sessionSecurityCheck({ ...session, issued_at: NOW - 13 * 3600000 }, NOW);
  assert.strictEqual(absolute.state, "expired");
  for (const bad of [
    null,
    { ...session, role: "visitor" },
    { ...session, cookie_http_only: false },
    { ...session, cookie_secure: "yes" },
    { ...session, cookie_same_site: "none" },
    { ...session, cookie_same_site: "" },
    { ...session, token_in_url: true },
    { ...session, token_in_url: undefined },
    { ...session, token_in_page_storage: true },
    { ...session, idle_timeout_minutes: 60 },
    { ...session, idle_timeout_minutes: 0 },
    { ...session, absolute_timeout_hours: 24 },
    { ...session, issued_at: "junk" },
    { ...session, last_active_at: NOW + 60000 },
    { ...session, device_known: false, new_device_alert_sent: false },
    { ...session, device_known: "maybe" },
    { ...session, device_name: "" },
    { ...session, session_token: "made up secret value" },
    { ...session, cookie_value: "made up secret value" },
  ]) {
    assert.strictEqual(sessionSecurityCheck(bad, NOW).ok, false, JSON.stringify(bad));
  }
  assert.strictEqual(sessionSecurityCheck(session, NaN).ok, false);
});

const secretRecord = {
  secret_name: "DATABASE_URL",
  stored_in: "server environment",
  in_code: false,
  in_chat: false,
  in_relay: false,
  in_logs: false,
  exposed: false,
  owner: "PortaGov platform owner",
  scope: "PortaGov backend database connection only",
  access_list: ["PortaGov backend service", "PortaGov platform owner"],
  last_rotated_at: NOW - 30 * DAY,
  rotation_due_at: NOW + 150 * DAY,
  note: "Rotation recorded, next rotation scheduled.",
};
t("69 secrets discipline names secrets and refuses values", () => {
  assert.strictEqual(secretsDisciplineCheck(secretRecord, NOW).ready, true);
  assert.strictEqual(secretsDisciplineCheck({ ...secretRecord, stored_in: "secure vault" }, NOW).ready, true);
  for (const bad of [
    null,
    { ...secretRecord, secret_name: "" },
    { ...secretRecord, secret_name: "made up secret value" },
    { ...secretRecord, stored_in: "shared document" },
    { ...secretRecord, in_code: true },
    { ...secretRecord, in_chat: true },
    { ...secretRecord, in_relay: undefined },
    { ...secretRecord, in_logs: true },
    { ...secretRecord, exposed: true },
    { ...secretRecord, exposed: undefined },
    { ...secretRecord, owner: "" },
    { ...secretRecord, scope: "" },
    { ...secretRecord, access_list: [] },
    { ...secretRecord, access_list: ["everyone"] },
    { ...secretRecord, last_rotated_at: "junk" },
    { ...secretRecord, rotation_due_at: NOW - DAY },
    { ...secretRecord, rotation_due_at: NOW + 400 * DAY },
    { ...secretRecord, secret_value: "made up secret value" },
    { ...secretRecord, database_url: "made up secret value" },
  ]) {
    assert.strictEqual(secretsDisciplineCheck(bad, NOW).ready, false, JSON.stringify(bad));
  }
  assert.strictEqual(secretsDisciplineCheck(secretRecord, NaN).ready, false);
});

t("69 note scanner reports kinds only and never echoes the value", () => {
  const madeUp = [
    "-----BEGIN " + "PRIVATE KEY----- madeup",
    "postgres" + "://user:" + "madeuppass" + "@example.invalid/db",
    "AKIA" + "1234567890ABCDEF",
    "Bearer " + "madeuptokenvalue1234567890",
    "api_key" + "=madeupvalue123",
    "sk_" + "live_madeupvalue123",
  ];
  for (const sample of madeUp) {
    const kinds = secretTextScan(sample);
    assert.ok(kinds.length > 0, sample.slice(0, 12));
    assert.ok(!JSON.stringify(kinds).includes("madeup"), "scanner must not echo values");
    const check = secretsDisciplineCheck({ ...secretRecord, note: sample }, NOW);
    assert.strictEqual(check.ready, false);
    assert.ok(!check.blockers.join(" ").includes("madeup"), "blockers must not echo values");
  }
  assert.deepStrictEqual(secretTextScan("Rotation recorded on schedule."), []);
  assert.deepStrictEqual(secretTextScan(""), []);
  assert.deepStrictEqual(secretTextScan(null), []);
});

const backup = {
  backup_completed_at: NOW - 2 * 3600000,
  includes_database: true,
  includes_uploads: true,
  encrypted: true,
  encryption_key_stored_separately: true,
  stored_away_from_server: true,
  checksum_verified: true,
  restore_tested_at: NOW - 10 * DAY,
  restore_result: "passed",
  restore_target_isolated: true,
  records_checked: 418,
  point_in_time_recovery: true,
  retention_days: 30,
  owner: "PortaGov platform owner",
  next_restore_test_due_at: NOW + 80 * DAY,
};
t("70 backup proof needs a real restore test", () => {
  const ok = backupRestoreProof(backup, NOW);
  assert.strictEqual(ok.ready, true, JSON.stringify(ok.blockers));
  assert.strictEqual(ok.backupAgeHours, 2);
  for (const bad of [
    null,
    { ...backup, backup_completed_at: NOW - 30 * 3600000 },
    { ...backup, backup_completed_at: NOW + 3600000 },
    { ...backup, backup_completed_at: "junk" },
    { ...backup, includes_database: false },
    { ...backup, includes_uploads: false },
    { ...backup, encrypted: "yes" },
    { ...backup, encryption_key_stored_separately: false },
    { ...backup, stored_away_from_server: false },
    { ...backup, checksum_verified: false },
    { ...backup, restore_tested_at: null },
    { ...backup, restore_tested_at: NOW - 100 * DAY },
    { ...backup, restore_result: "failed" },
    { ...backup, restore_result: "not passed" },
    { ...backup, restore_result: "" },
    { ...backup, restore_target_isolated: false },
    { ...backup, records_checked: 0 },
    { ...backup, records_checked: 1.5 },
    { ...backup, point_in_time_recovery: false },
    { ...backup, retention_days: 1 },
    { ...backup, retention_days: 1000 },
    { ...backup, owner: "" },
    { ...backup, next_restore_test_due_at: NOW - DAY },
    { ...backup, backup_key: "made up secret value" },
  ]) {
    assert.strictEqual(backupRestoreProof(bad, NOW).ready, false, JSON.stringify(bad));
  }
  assert.strictEqual(backupRestoreProof(backup, NaN).ready, false);
});

t("panel numeric evidence unknown refuses and never becomes zero", () => {
  for (const bad of ["", " ", "junk", "-1", "-0", "+1", "1.5", "1e3", "0x10", "1,000", "999999999999999999999", null, undefined, NaN, Infinity, -1, 1.5]) {
    assert.strictEqual(evidenceNumber(bad), null, JSON.stringify(bad));
    assert.strictEqual(evidenceTimestamp(NOW, bad, 60000), null, JSON.stringify(bad));
  }
  assert.strictEqual(evidenceNumber("0"), 0, "a typed zero is recorded evidence");
  assert.strictEqual(evidenceNumber(" 2 "), 2);
  assert.strictEqual(evidenceNumber(0), 0);
  assert.strictEqual(evidenceTimestamp(NOW, "0", 60000), NOW);
  assert.strictEqual(evidenceTimestamp(NOW, "1", 60000), NOW - 60000);
  assert.strictEqual(evidenceTimestamp(NaN, "1", 60000), null);

  for (const bad of ["", "junk", "-1", "1.5"]) {
    const decision = abuseDefenceDecision({
      ...attempt,
      failed_attempts: evidenceNumber(bad),
      requests_this_minute: evidenceNumber("2"),
    }, NOW);
    assert.strictEqual(decision.allowed, false, "abuse failed tries " + JSON.stringify(bad));
    assert.strictEqual(decision.state, "cannot check");
    const requests = abuseDefenceDecision({
      ...attempt,
      failed_attempts: evidenceNumber("0"),
      requests_this_minute: evidenceNumber(bad),
    }, NOW);
    assert.strictEqual(requests.allowed, false, "abuse requests " + JSON.stringify(bad));
    assert.strictEqual(requests.state, "cannot check");

    const idleLimit = sessionSecurityCheck({
      ...session,
      idle_timeout_minutes: evidenceNumber(bad),
      last_active_at: evidenceTimestamp(NOW, "1", 60000),
    }, NOW);
    assert.strictEqual(idleLimit.ok, false, "session idle limit " + JSON.stringify(bad));
    const minutesIdle = sessionSecurityCheck({
      ...session,
      idle_timeout_minutes: evidenceNumber("15"),
      last_active_at: evidenceTimestamp(NOW, bad, 60000),
    }, NOW);
    assert.strictEqual(minutesIdle.ok, false, "session minutes idle " + JSON.stringify(bad));

    const backupAge = backupRestoreProof({
      ...backup,
      backup_completed_at: evidenceTimestamp(NOW, bad, 3600000),
      restore_tested_at: evidenceTimestamp(NOW, "10", 86400000),
    }, NOW);
    assert.strictEqual(backupAge.ready, false, "backup hours " + JSON.stringify(bad));
    assert.strictEqual(backupAge.backupAgeHours, null);
    const restoreAge = backupRestoreProof({
      ...backup,
      backup_completed_at: evidenceTimestamp(NOW, "2", 3600000),
      restore_tested_at: evidenceTimestamp(NOW, bad, 86400000),
    }, NOW);
    assert.strictEqual(restoreAge.ready, false, "restore days " + JSON.stringify(bad));
  }
  assert.strictEqual(abuseDefenceDecision({
    ...attempt,
    failed_attempts: evidenceNumber("0"),
    requests_this_minute: evidenceNumber("2"),
  }, NOW).allowed, true, "recorded zero wrong tries may pass");
  assert.strictEqual(sessionSecurityCheck({
    ...session,
    idle_timeout_minutes: evidenceNumber("15"),
    last_active_at: evidenceTimestamp(NOW, "1", 60000),
  }, NOW).ok, true);
  assert.strictEqual(backupRestoreProof({
    ...backup,
    backup_completed_at: evidenceTimestamp(NOW, "2", 3600000),
    restore_tested_at: evidenceTimestamp(NOW, "10", 86400000),
  }, NOW).ready, true);
  assert.strictEqual(sessionSecurityCheck({ ...session, idle_timeout_minutes: 1.5 }, NOW).ok, false);
  assert.strictEqual(sessionSecurityCheck({ ...session, absolute_timeout_hours: 1.5 }, NOW).ok, false);
});

console.log(n + " security items 66 to 70 tests passed");
