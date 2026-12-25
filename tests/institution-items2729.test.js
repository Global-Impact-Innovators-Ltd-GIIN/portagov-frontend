const assert = require("assert");
const fs = require("fs");
const app = fs.readFileSync("src/portagov/App.tsx", "utf8").replace(/\r\n/g, "\n");
const helper = fs
  .readFileSync("src/portagov/institutionOperations.ts", "utf8")
  .replace(/\r\n/g, "\n");
const {
  correctionRequestDraft,
  dailyInstitutionSummary,
  failedPickupMessage,
  failedPickupProblems,
  fillTemplateForCase,
  findPickupCase,
  messageSecretProblems,
  parsePickupAttempts,
  pickupCheckProblems,
  pickupCompletionNote,
} = require("../src/portagov/institutionOperations.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };

const NOW = new Date("2026-12-25T10:00:00").getTime();
const iso = (ms) => new Date(ms).toISOString();
const base = {
  id: 1,
  reference: "PG-2026-00001",
  applicant_name: "Made Up Citizen",
  service_name: "Birth certificate",
  institution: "Ministry of Health",
  status: "Ready for collection",
  released: true,
  pickup_code: "482913",
  proxy_name: "",
  proxy_code: "",
  billing_status: "Paid",
  amount_paid: 5,
  created_at: iso(NOW - 3 * 24 * 3600000),
  updated_at: iso(NOW - 3600000),
};
const goodCheck = {
  collectorKind: "citizen",
  collectorName: "Made Up Citizen",
  signatureName: "made up citizen",
  idType: "National ID",
  identityAttested: true,
  proxyCode: "",
};

/* item 27: pickup desk */
t("pickup code opens only the exact ready case at this institution", () => {
  const found = findPickupCase([base], "Ministry of Health", " 482913 ", true);
  assert.strictEqual(found.ok, true);
  assert.strictEqual(found.app.reference, "PG-2026-00001");
});
t("pickup code refuses other institution and other status the same way", () => {
  const otherInst = { ...base, id: 2, institution: "Ministry of Education" };
  const refused = findPickupCase([otherInst], "Ministry of Health", "482913", true);
  assert.strictEqual(refused.ok, false);
  assert.ok(!refused.message.includes("Education"));
  const inReview = { ...base, status: "In review at institution" };
  assert.strictEqual(findPickupCase([inReview], "Ministry of Health", "482913", true).ok, false);
  const completed = { ...base, status: "Completed" };
  assert.strictEqual(findPickupCase([completed], "Ministry of Health", "482913", true).ok, false);
});
t("pickup desk fails closed before the case list loads", () => {
  const blocked = findPickupCase([base], "Ministry of Health", "482913", false);
  assert.strictEqual(blocked.ok, false);
  assert.ok(blocked.message.includes("has not loaded successfully"));
});
t("duplicate ready codes block collection instead of guessing", () => {
  const twin = { ...base, id: 2, reference: "PG-2026-00002" };
  const blocked = findPickupCase([base, twin], "Ministry of Health", "482913", true);
  assert.strictEqual(blocked.ok, false);
  assert.ok(blocked.message.includes("More than one ready case"));
});
t("identity and signature attestation gate completion", () => {
  assert.deepStrictEqual(pickupCheckProblems(base, goodCheck), []);
  assert.ok(pickupCheckProblems(base, { ...goodCheck, identityAttested: false }).length > 0);
  assert.ok(pickupCheckProblems(base, { ...goodCheck, idType: "" }).length > 0);
  assert.ok(pickupCheckProblems(base, { ...goodCheck, signatureName: "Someone Else" }).length > 0);
  assert.ok(pickupCheckProblems(base, { ...goodCheck, collectorName: "Someone Else", signatureName: "Someone Else" }).length > 0);
  assert.ok(pickupCheckProblems({ ...base, status: "Completed" }, goodCheck).length > 0);
});
t("proxy collects only when recorded with the exact consent code", () => {
  const proxyCheck = {
    collectorKind: "proxy",
    collectorName: "Made Up Proxy",
    signatureName: "Made Up Proxy",
    idType: "Passport",
    identityAttested: true,
    proxyCode: "771204",
  };
  assert.ok(pickupCheckProblems(base, proxyCheck).some((p) => p.includes("No proxy is recorded")));
  const withProxy = { ...base, proxy_name: "Made Up Proxy", proxy_code: "771204" };
  assert.deepStrictEqual(pickupCheckProblems(withProxy, proxyCheck), []);
  assert.ok(pickupCheckProblems(withProxy, { ...proxyCheck, proxyCode: "000000" }).length > 0);
  assert.ok(pickupCheckProblems(withProxy, { ...proxyCheck, collectorName: "Other Person", signatureName: "Other Person" }).length > 0);
});
t("completion note records attestation and never any code", () => {
  const note = pickupCompletionNote(base, goodCheck, "Officer One");
  assert.ok(note.includes("officer attestation, not a biometric check"));
  assert.ok(!note.includes("482913"));
  const withProxy = { ...base, proxy_name: "Made Up Proxy", proxy_code: "771204" };
  const proxyNote = pickupCompletionNote(withProxy, {
    collectorKind: "proxy",
    collectorName: "Made Up Proxy",
    signatureName: "Made Up Proxy",
    idType: "Passport",
    identityAttested: true,
    proxyCode: "771204",
  }, "Officer One");
  assert.ok(!proxyNote.includes("771204"));
  assert.ok(!proxyNote.includes("482913"));
});
t("failed pickup needs a known reason and other needs words", () => {
  assert.deepStrictEqual(failedPickupProblems("Citizen came without ID", ""), []);
  assert.ok(failedPickupProblems("Other", "").length > 0);
  assert.deepStrictEqual(failedPickupProblems("Other", "office power cut"), []);
  assert.ok(failedPickupProblems("Made up reason", "words here").length > 0);
  const msg = failedPickupMessage(base, "Citizen came without ID", "come again with your national ID");
  assert.ok(msg.includes("PG-2026-00001"));
  assert.ok(!msg.includes("482913"));
});
t("device pickup log keeps own institution and drops code rows", () => {
  const raw = JSON.stringify([
    { institution: "Ministry of Health", reference: "PG-1", outcome: "failed", reason: "Citizen came without ID", officer: "Officer One", at: iso(NOW) },
    { institution: "Ministry of Education", reference: "PG-2", outcome: "failed", reason: "x", officer: "", at: iso(NOW) },
    { institution: "Ministry of Health", reference: "PG-3", outcome: "failed", reason: "x", officer: "", at: iso(NOW), pickup_code: "482913" },
  ]);
  const log = parsePickupAttempts(raw, "Ministry of Health");
  assert.strictEqual(log.length, 1);
  assert.strictEqual(log[0].reference, "PG-1");
  assert.deepStrictEqual(parsePickupAttempts("not json", "Ministry of Health"), []);
});

t("regression FLAG 7116: failed pickup note with a code is refused whole", () => {
  const withProxy = { ...base, proxy_name: "Made Up Proxy", proxy_code: "771204" };
  const byPickup = failedPickupProblems("Other", "citizen showed 482913 at the desk", withProxy);
  assert.ok(byPickup.some((p) => p.includes("pickup code")));
  const byProxy = failedPickupProblems("Other", "proxy gave 771204", withProxy);
  assert.ok(byProxy.some((p) => p.includes("proxy consent code")));
  assert.deepStrictEqual(
    failedPickupProblems("Citizen came without ID", "come again with your national ID", withProxy),
    [],
  );
  assert.ok(app.includes("failedPickupProblems(reason, failNote, found)"));
});
t("regression FLAG 7116: unreleased ready case never opens at the desk", () => {
  const held = { ...base, released: false };
  const refused = findPickupCase([held], "Ministry of Health", "482913", true);
  assert.strictEqual(refused.ok, false);
  assert.ok(pickupCheckProblems(held, goodCheck).length > 0);
  assert.ok(app.includes("a.status === READY_STATUS && a.released && a.institution === institution"));
});

t("regression FLAG 7137: spaced and hyphenated codes refuse everywhere", () => {
  const withProxy = { ...base, proxy_name: "Made Up Proxy", proxy_code: "771204" };
  for (const note of [
    "citizen showed 482 913 at the desk",
    "citizen showed 482-913 at the desk",
    "proxy gave 771 204",
    "proxy gave 771-204",
    "citizen showed 482 - 913 at the desk",
    "citizen showed 4 8 2 9 1 3 at the desk",
    "proxy gave 771.204",
  ]) {
    assert.ok(failedPickupProblems("Other", note, withProxy).length > 0, note);
    assert.ok(messageSecretProblems(note, withProxy).length > 0, note);
  }
  assert.deepStrictEqual(
    messageSecretProblems("Come on 25 December at 10 30 with your ID", withProxy),
    [],
  );
});
t("regression FLAG 7137: colon and equals secret forms refuse", () => {
  for (const text of [
    "PIN: 1234",
    "password: sunshine",
    "OTP: 123456",
    "one time code: 123456",
    "password=sunshine",
    "Your PIN is 1234",
  ]) {
    assert.ok(messageSecretProblems(text, base).length > 0, text);
    assert.ok(failedPickupProblems("Other", text, base).length > 0, text);
  }
  assert.deepStrictEqual(
    messageSecretProblems("Bring your ID and your pickup code on Tuesday", base),
    [],
  );
  assert.deepStrictEqual(
    messageSecretProblems("Your pickup code is needed at the desk", base),
    [],
  );
});

t("regression FLAG 7151: any separator and code label forms refuse", () => {
  const withProxy = { ...base, proxy_name: "Made Up Proxy", proxy_code: "771204" };
  for (const note of [
    "citizen showed 482:913 at desk",
    "citizen showed 482;913",
    "proxy gave 771:204",
    "citizen showed 482/913",
    "citizen showed 482_913",
    "pickup code - 999999",
    "pickup code is 999999",
    "proxy code is 999999",
    "consent code - 999999",
    "verification code is 999999",
  ]) {
    assert.ok(failedPickupProblems("Other", note, withProxy).length > 0, note);
    assert.ok(messageSecretProblems(note, withProxy).length > 0, note);
  }
  for (const ok of [
    "Your pickup code is needed at the desk",
    "Your pickup code is required at the desk",
    "Bring your ID and your pickup code on Tuesday",
    "Come on 25 December at 10 30 with your ID",
  ]) {
    assert.deepStrictEqual(messageSecretProblems(ok, withProxy), [], ok);
  }
});

/* item 28: institution messaging */
t("messages never carry the case codes or a password", () => {
  const withProxy = { ...base, proxy_name: "Made Up Proxy", proxy_code: "771204" };
  assert.ok(messageSecretProblems("Your code is 482913, come today", withProxy).length > 0);
  assert.ok(messageSecretProblems("Give your proxy 771204", withProxy).length > 0);
  assert.ok(messageSecretProblems("Your password is sunshine", withProxy).length > 0);
  assert.ok(messageSecretProblems("Use {pickup_code} here", withProxy).length > 0);
  assert.deepStrictEqual(
    messageSecretProblems("Bring your pickup code and your ID on Tuesday", withProxy),
    [],
  );
});
t("templates fill only own institution cases and plain fields", () => {
  const tpl = {
    id: 1,
    institution: "Ministry of Health",
    title: "Ready",
    body: "Hello {name}, your {service} {reference} is ready at {institution}.",
  };
  const filled = fillTemplateForCase(tpl, base);
  assert.strictEqual(filled.ok, true);
  assert.ok(filled.body.includes("Made Up Citizen"));
  assert.ok(filled.body.includes("PG-2026-00001"));
  const foreign = fillTemplateForCase({ ...tpl, institution: "Ministry of Education" }, base);
  assert.strictEqual(foreign.ok, false);
  const secret = fillTemplateForCase({ ...tpl, body: "Code {pickup_code}" }, base);
  assert.strictEqual(secret.ok, false);
  const unknown = fillTemplateForCase({ ...tpl, body: "Hello {nickname}" }, base);
  assert.strictEqual(unknown.ok, false);
});
t("automatic correction request composes exact citizen wording", () => {
  const draft = correctionRequestDraft({
    app: base,
    missingItems: ["Birth certificate", "Birth certificate", " Passport photo "],
    deadlineIso: "2026-12-30",
    todayIso: "2026-12-25",
  });
  assert.strictEqual(draft.ok, true);
  assert.strictEqual(draft.missing, "Birth certificate; Passport photo");
  assert.strictEqual(
    draft.message,
    "Missing: Birth certificate; Passport photo. Deadline: 2026-12-30.",
  );
});
t("correction request blocks empty items and past deadlines", () => {
  assert.strictEqual(correctionRequestDraft({
    app: base, missingItems: [], deadlineIso: "2026-12-30", todayIso: "2026-12-25",
  }).ok, false);
  assert.strictEqual(correctionRequestDraft({
    app: base, missingItems: ["Birth certificate"], deadlineIso: "2026-12-24", todayIso: "2026-12-25",
  }).ok, false);
  assert.strictEqual(correctionRequestDraft({
    app: base, missingItems: ["Birth certificate"], deadlineIso: "Friday", todayIso: "2026-12-25",
  }).ok, false);
});

/* item 29: daily institution summary */
const summaryApps = [
  { ...base, id: 1, status: "In review at institution", created_at: iso(NOW - 3600000), updated_at: iso(NOW - 3600000), amount_paid: 5 },
  { ...base, id: 2, status: "Received by institution", created_at: iso(NOW - 72 * 3600000), updated_at: iso(NOW - 72 * 3600000), billing_status: "Not confirmed", amount_paid: 7 },
  { ...base, id: 3, status: "Completed", created_at: iso(NOW - 5 * 24 * 3600000), updated_at: iso(NOW - 3600000), amount_paid: 5 },
  { ...base, id: 4, status: "Completed", created_at: iso(NOW - 9 * 24 * 3600000), updated_at: iso(NOW - 3 * 24 * 3600000), amount_paid: 5 },
  { ...base, id: 5, status: "Ready for collection", created_at: iso(NOW - 10 * 24 * 3600000), updated_at: iso(NOW - 8 * 24 * 3600000), amount_paid: 5 },
  { ...base, id: 6, institution: "Ministry of Education", status: "Completed", created_at: iso(NOW - 3600000), updated_at: iso(NOW - 3600000), amount_paid: 99 },
  { ...base, id: 7, released: false, status: "In review at institution", created_at: iso(NOW - 3600000), updated_at: iso(NOW - 3600000), amount_paid: 99 },
];
t("daily summary counts only own released loaded cases", () => {
  const s = dailyInstitutionSummary(summaryApps, "Ministry of Health", NOW, true);
  assert.strictEqual(s.loadedCases, 5);
  assert.strictEqual(s.receivedToday, 1);
  assert.strictEqual(s.completedToday, 1);
  assert.strictEqual(s.stillWaiting, 2);
  assert.strictEqual(s.overdueWaiting, 1);
  assert.strictEqual(s.readyForCollection, 1);
  assert.strictEqual(s.readyUncollectedOver7Days, 1);
});
t("daily summary revenue is recorded paid only, never invented", () => {
  const s = dailyInstitutionSummary(summaryApps, "Ministry of Health", NOW, true);
  assert.strictEqual(s.recordedPaidCompletedTodayUsd, 5);
  assert.strictEqual(s.recordedPaidLoadedUsd, 20);
});
t("daily summary complaints are null with the reason, never zero", () => {
  const s = dailyInstitutionSummary(summaryApps, "Ministry of Health", NOW, true);
  assert.strictEqual(s.complaints, null);
  assert.ok(s.complaintsNote.includes("no institution complaints feed"));
});
t("daily summary fails closed before the case list loads", () => {
  assert.strictEqual(dailyInstitutionSummary(summaryApps, "Ministry of Health", NOW, false), null);
});

/* wiring */
t("pickup desk wired in portal and combined desk, code never listed", () => {
  assert.ok(app.includes("<PickupDesk institution={ministry.name} />"));
  assert.ok(app.includes("<PickupDesk institution={ministry} />"));
  assert.ok(app.includes("Scan or type the pickup code"));
  assert.ok(app.includes("camera scanning is not claimed"));
  assert.ok(!app.includes("pickup code{\" \"}\n            <strong>{a.pickup_code"));
  assert.ok(!app.includes("ReadyQueue"));
});
t("status picker cannot complete a case outside the pickup desk", () => {
  assert.ok(app.includes('if (s === "Completed") return false;'));
  assert.ok(app.includes("Complete collection at the pickup desk"));
});
t("messaging wired with templates, secrets and correction request", () => {
  assert.ok(app.includes("Start from a {app.institution} template"));
  assert.ok(app.includes("Automatic correction request"));
  assert.ok(app.includes("Exact words the citizen receives"));
  assert.ok(app.includes("messageSecretProblems(directMsg, app)"));
  assert.ok(app.includes("kept on this device until a backend template store"));
  assert.ok(app.includes("does not reach citizen phones"));
  assert.ok(!app.includes("by email and SMS, under this tracking number"));
});
t("daily summary wired fail closed with complaints reason", () => {
  assert.ok(app.includes("dailyInstitutionSummary("));
  assert.ok(app.includes("never as zeros first"));
  assert.ok(app.includes("Complaints: not shown."));
  assert.ok(app.includes("recorded paid, completed today"));
  assert.ok(app.includes("no confirmed total is claimed"));
});
t("no long dashes in new helper", () => {
  assert.ok(!/[\u2013\u2014]/.test(helper));
});

console.log(`institution items 27 to 29: ${n} passed`);
