const assert = require("assert");
const fs = require("fs");
const app = fs.readFileSync("src/portagov/App.tsx", "utf8").replace(/\r\n/g, "\n");
const remote = fs.readFileSync("src/portagov/remote.ts", "utf8").replace(/\r\n/g, "\n");
const {
  auditKind,
  auditTrailSummary,
  embassyCases,
  embassyCountrySummaries,
  filterAuditTrail,
  officerPerformance,
} = require("../src/portagov/institutionPeople.ts");
const { messageSecretProblems } = require("../src/portagov/institutionOperations.ts");
const { resolveAuditReadScope } = require("../src/portagov/officerScope.ts");
const embassyUpdateProblems = (body, app) => [
  ...(body.trim().length < 3 ? ["Write the update in plain words first, then post it."] : []),
  ...messageSecretProblems(body, app),
];
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };

const NOW = new Date("2026-12-25T10:00:00").getTime();
const iso = (ms) => new Date(ms).toISOString();
const INST = "Ministry of Health";
const mkCase = (over) => ({
  id: 1, reference: "PG-2026-00001", applicant_name: "Made Up Citizen",
  service_name: "Birth certificate", institution: INST,
  status: "In review at institution", released: true, channel: "Citizen",
  diaspora_country: "", collection_choice: "", embassy: "", priority: "Normal",
  pickup_code: "482913", proxy_code: "731205",
  created_at: iso(NOW - 4 * 86400000), updated_at: iso(NOW - 3600000),
  ...over,
});
const mkEntry = (over) => ({
  id: 1, actor: "Ama Officer", institution: INST,
  action: "Approved application", application_ref: "PG-2026-00001",
  created_at: iso(NOW - 86400000), ...over,
});

/* item 32: audit trail */
t("audit kinds classify view change approve reject correction complete export print message", () => {
  assert.strictEqual(auditKind("Viewed application"), "viewed");
  assert.strictEqual(auditKind("Changed status to In review"), "changed");
  assert.strictEqual(auditKind("Approved application"), "approved");
  assert.strictEqual(auditKind("Rejected with reason"), "rejected");
  assert.strictEqual(auditKind("Requested more information"), "correction");
  assert.strictEqual(auditKind("Completed collection at pickup desk"), "completed");
  assert.strictEqual(auditKind("Exported case list"), "exported");
  assert.strictEqual(auditKind("Printed certificate"), "printed");
  assert.strictEqual(auditKind("Sent message to citizen"), "message");
  assert.strictEqual(auditKind("Something else"), "other");
});
t("trail never shows another institution entry", () => {
  const rows = filterAuditTrail(
    [mkEntry({}), mkEntry({ id: 2, institution: "Ministry of Education" })],
    INST, "", "all",
  );
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].institution, INST);
});
t("trail search matches officer action and reference, kind filters", () => {
  const entries = [
    mkEntry({}),
    mkEntry({ id: 2, actor: "Kofi Officer", action: "Printed certificate", application_ref: "PG-2026-00002" }),
  ];
  assert.strictEqual(filterAuditTrail(entries, INST, "kofi", "all").length, 1);
  assert.strictEqual(filterAuditTrail(entries, INST, "PG-2026-00001", "all").length, 1);
  assert.strictEqual(filterAuditTrail(entries, INST, "", "printed").length, 1);
  assert.strictEqual(filterAuditTrail(entries, INST, "", "exported").length, 0);
});
t("trail is newest first and duplicate ids show once", () => {
  const rows = filterAuditTrail(
    [mkEntry({ created_at: iso(NOW - 2 * 86400000) }), mkEntry({}), mkEntry({ id: 3, created_at: iso(NOW) })],
    INST, "", "all",
  );
  assert.deepStrictEqual(rows.map((r) => r.id), [3, 1]);
});
t("audit summary is null until loaded, never zeros first", () => {
  assert.strictEqual(auditTrailSummary([mkEntry({})], INST, false), null);
  const s = auditTrailSummary([mkEntry({}), mkEntry({ id: 2, actor: "Kofi Officer" })], INST, true);
  assert.strictEqual(s.total, 2);
  assert.strictEqual(s.officers, 2);
  assert.strictEqual(s.cases, 1);
});
t("audit panel shows load failure instead of claiming empty", () => {
  assert.ok(app.includes("The audit trail could not be loaded, so no trail is claimed here"));
  assert.ok(app.includes("Search officer, action or reference"));
});
t("institution audit read is pinned to the officer institution in remote", () => {
  assert.ok(remote.includes("resolveAuditReadScope"));
  assert.ok(remote.includes("args?.scope"));
  assert.ok(!remote.includes("instSession!.institution || String(args?.institution"));
  assert.ok(remote.includes("staffApiCall(`/api/admin/audit"));
  assert.ok(app.includes('scope: "institution"'));
  assert.ok(app.includes('scope: institution ? "institution" : "platform"'));
});
t("negated refused and failed actions never classify as the positive action", () => {
  assert.strictEqual(auditKind("Not approved"), "other");
  assert.strictEqual(auditKind("Approval refused"), "other");
  assert.strictEqual(auditKind("Not completed"), "other");
  assert.strictEqual(auditKind("Collection failed"), "other");
  assert.strictEqual(auditKind("Download refused"), "other");
  assert.strictEqual(auditKind("Print failed"), "other");
  assert.strictEqual(auditKind("Message not sent"), "other");
  assert.strictEqual(auditKind("Export failed"), "other");
  assert.strictEqual(auditKind("View denied"), "other");
  assert.strictEqual(auditKind("Correction refused"), "other");
  assert.strictEqual(auditKind("Approval requested"), "other");
  assert.strictEqual(auditKind("Awaiting approval"), "other");
  assert.strictEqual(auditKind("Sent for approval"), "message");
});
t("punctuation spacing and revocation forms never classify as approved", () => {
  assert.strictEqual(auditKind("Not-approved"), "other");
  assert.strictEqual(auditKind("Not: approved"), "other");
  assert.strictEqual(auditKind("Not, approved"), "other");
  assert.strictEqual(auditKind("No approval granted"), "other");
  assert.strictEqual(auditKind("No approval was granted"), "other");
  assert.strictEqual(auditKind("Approved then revoked"), "other");
  assert.strictEqual(auditKind("Approval revoked"), "other");
  assert.strictEqual(auditKind("Approval withdrawn"), "other");
  assert.strictEqual(auditKind("Wasn't approved"), "other");
  assert.strictEqual(auditKind("Approval: none"), "other");
  assert.strictEqual(auditKind("Ready-for-collection"), "approved");
  assert.strictEqual(auditKind("Ready  for   collection"), "approved");
  assert.strictEqual(auditKind("Approval granted"), "approved");
  assert.strictEqual(auditKind("Approval  granted"), "approved");
  assert.strictEqual(auditKind("Approval-granted"), "approved");
  assert.strictEqual(auditKind("Message-sent"), "message");
  assert.strictEqual(auditKind("Printed: certificate"), "printed");
});
t("no longer prefix yet and without forms never classify positive", () => {
  for (const form of ["No longer approved","No longer completed","No longer collected","No-longer approved","Un-approved","Un-completed","Un-collected","Non-approved","Non-completed","Non-collected","Dis-approved","Dis-completed","Dis-collected","Yet to be approved","Yet to be completed","Yet to be collected","Without approved status","Without completed status","Without collected status","Without approval","Without collection"]) {
    assert.strictEqual(auditKind(form), "other", form);
  }
  /* Positive controls stay positive. */
  assert.strictEqual(auditKind("Approved application"), "approved");
  assert.strictEqual(auditKind("Approval granted"), "approved");
  assert.strictEqual(auditKind("Ready for collection"), "approved");
  assert.strictEqual(auditKind("Completed collection"), "completed");
  assert.strictEqual(auditKind("Collected at embassy"), "completed");
});
t("undefined and null institution fail closed in every helper", () => {
  const entries = [mkEntry({})];
  const diaspora = [mkCase({ channel: "Diaspora", diaspora_country: "United States" })];
  assert.deepStrictEqual(filterAuditTrail(entries, undefined, "", "all"), []);
  assert.strictEqual(auditTrailSummary(entries, undefined, true), null);
  assert.strictEqual(officerPerformance([mkCase({})], entries, undefined, NOW, true), null);
  assert.strictEqual(officerPerformance([mkCase({})], entries, null, NOW, true), null);
  assert.deepStrictEqual(embassyCases(diaspora, undefined, "All countries"), []);
  assert.deepStrictEqual(embassyCases(diaspora, null, "All countries"), []);
  assert.strictEqual(embassyCountrySummaries(diaspora, undefined, NOW, true), null);
  assert.strictEqual(embassyCountrySummaries(diaspora, null, NOW, true), null);
  /* Explicit null stays platform scope for the trail only. */
  assert.strictEqual(filterAuditTrail(entries, null, "", "all").length, 1);
});
t("ready for collection is approved, never completed", () => {
  assert.strictEqual(auditKind("Ready for collection"), "approved");
  assert.strictEqual(auditKind("Changed status to Ready for collection"), "approved");
  assert.strictEqual(auditKind("Collected at embassy"), "completed");
});
t("empty institution fails closed, platform null is explicit", () => {
  const entries = [mkEntry({}), mkEntry({ id: 2, institution: "Ministry of Education" })];
  assert.deepStrictEqual(filterAuditTrail(entries, "", "", "all"), []);
  assert.deepStrictEqual(filterAuditTrail(entries, "  ", "", "all"), []);
  assert.strictEqual(filterAuditTrail(entries, null, "", "all").length, 2);
  assert.strictEqual(auditTrailSummary(entries, "", true), null);
  assert.strictEqual(auditTrailSummary(entries, null, true).total, 2);
  const diaspora = [mkCase({ channel: "Diaspora", diaspora_country: "United States" })];
  assert.deepStrictEqual(embassyCases(diaspora, "", "All countries"), []);
  assert.deepStrictEqual(
    embassyCases([mkCase({ channel: "Diaspora", institution: "" })], "", "All countries"),
    [],
  );
  assert.strictEqual(embassyCountrySummaries(diaspora, "", NOW, true), null);
  assert.strictEqual(officerPerformance([mkCase({})], entries, "", NOW, true), null);
});
t("remote audit scope: institution pinned to session, caller ignored", () => {
  assert.deepStrictEqual(
    resolveAuditReadScope("institution", "Ministry of Education", INST),
    { scope: "institution", pinnedInstitution: INST },
  );
  assert.strictEqual(resolveAuditReadScope("institution", INST, ""), null);
  assert.strictEqual(resolveAuditReadScope("institution", INST, undefined), null);
});
t("remote audit scope: platform decided by caller, never hijacked", () => {
  assert.deepStrictEqual(
    resolveAuditReadScope("platform", "", INST),
    { scope: "platform", pinnedInstitution: "" },
  );
  assert.deepStrictEqual(
    resolveAuditReadScope("platform", "Ministry of Education", INST),
    { scope: "platform", pinnedInstitution: "Ministry of Education" },
  );
  assert.strictEqual(resolveAuditReadScope(undefined, INST, INST), null);
  assert.strictEqual(resolveAuditReadScope("citizen", INST, INST), null);
});

/* item 30: officer performance fairness guard */
const perfCases = [
  mkCase({}),
  mkCase({ id: 2, reference: "PG-2026-00002", status: "Completed", created_at: iso(NOW - 6 * 86400000) }),
  mkCase({ id: 3, reference: "PG-2026-00003", status: "In review at institution", priority: "Emergency", created_at: iso(NOW - 3 * 86400000) }),
  mkCase({ id: 4, reference: "PG-2026-00004", institution: "Ministry of Education", status: "Completed" }),
  mkCase({ id: 5, reference: "PG-2026-00005", released: false, status: "Completed" }),
];
const perfEntries = [
  mkEntry({ id: 10, actor: "Zoe Officer", action: "Completed collection", application_ref: "PG-2026-00002", created_at: iso(NOW - 2 * 86400000) }),
  mkEntry({ id: 11, actor: "Zoe Officer", action: "Approved application", application_ref: "PG-2026-00001", created_at: iso(NOW - 86400000) }),
  mkEntry({ id: 12, actor: "Ama Officer", action: "Requested more information", application_ref: "PG-2026-00003", created_at: iso(NOW - 3600000) }),
  mkEntry({ id: 13, actor: "Ama Officer", action: "Completed collection", application_ref: "PG-2026-00004", institution: "Ministry of Education" }),
  mkEntry({ id: 14, actor: "", action: "Approved application" }),
];
t("performance is null until both feeds load", () => {
  assert.strictEqual(officerPerformance(perfCases, perfEntries, INST, NOW, false), null);
});
t("officers are in name order, never ranked by count", () => {
  const rows = officerPerformance(perfCases, perfEntries, INST, NOW, true);
  assert.deepStrictEqual(rows.map((r) => r.officer), ["Ama Officer", "Zoe Officer"]);
});
t("speed and quality travel together with a small sample label", () => {
  const rows = officerPerformance(perfCases, perfEntries, INST, NOW, true);
  const zoe = rows.find((r) => r.officer === "Zoe Officer");
  assert.strictEqual(zoe.decisions, 2);
  assert.strictEqual(zoe.completed, 1);
  assert.strictEqual(zoe.correctionShare, 0);
  assert.strictEqual(zoe.medianDaysToComplete, 4);
  assert.strictEqual(zoe.smallSample, true);
  const ama = rows.find((r) => r.officer === "Ama Officer");
  assert.strictEqual(ama.corrections, 1);
  assert.strictEqual(ama.correctionShare, 100);
  assert.strictEqual(ama.medianDaysToComplete, null);
});
t("waiting work sits with the last officer and urgent is counted", () => {
  const rows = officerPerformance(perfCases, perfEntries, INST, NOW, true);
  const ama = rows.find((r) => r.officer === "Ama Officer");
  assert.strictEqual(ama.waitingNow, 1);
  assert.strictEqual(ama.urgentWaiting, 1);
});
t("another institution and unreleased cases never enter performance", () => {
  const rows = officerPerformance(perfCases, perfEntries, INST, NOW, true);
  const ama = rows.find((r) => r.officer === "Ama Officer");
  assert.strictEqual(ama.completed, 0);
  assert.strictEqual(ama.casesTouched, 1);
});
t("performance counts only entries on loaded released cases of this institution", () => {
  const entries = [
    mkEntry({ id: 30, actor: "Ama Officer", action: "Approved application", application_ref: "PG-2026-00001" }),
    mkEntry({ id: 31, actor: "Ama Officer", action: "Completed collection", application_ref: "PG-2026-00005" }),
    mkEntry({ id: 32, actor: "Ama Officer", action: "Completed collection", application_ref: "PG-2026-00004" }),
    mkEntry({ id: 33, actor: "Ama Officer", action: "Completed collection", application_ref: "PG-2026-99999" }),
    mkEntry({ id: 34, actor: "Ama Officer", action: "Not approved", application_ref: "PG-2026-00001" }),
    mkEntry({ id: 35, actor: "Ama Officer", action: "Collection failed", application_ref: "PG-2026-00002" }),
  ];
  const rows = officerPerformance(perfCases, entries, INST, NOW, true);
  const ama = rows.find((r) => r.officer === "Ama Officer");
  assert.strictEqual(ama.decisions, 1);
  assert.strictEqual(ama.approved, 1);
  assert.strictEqual(ama.completed, 0);
  assert.strictEqual(ama.casesTouched, 2);
  assert.strictEqual(ama.actions, 3);
});
t("performance screen states the fairness guard in plain words", () => {
  assert.ok(app.includes("Officer performance with fairness guard"));
  assert.ok(app.includes("never\n        ranked and never scored") || app.includes("never ranked and never scored"));
  assert.ok(app.includes("Too few decisions yet to judge fairly"));
});

/* item 31: embassy space */
const embCases = [
  mkCase({ id: 20, reference: "PG-2026-00020", channel: "Diaspora", diaspora_country: "United States", embassy: "Embassy of Liberia, Washington DC, United States", status: "Ready for collection", created_at: iso(NOW - 9 * 86400000) }),
  mkCase({ id: 21, reference: "PG-2026-00021", channel: "Diaspora", diaspora_country: "United States", status: "In review at institution", created_at: iso(NOW - 5 * 86400000) }),
  mkCase({ id: 22, reference: "PG-2026-00022", channel: "Diaspora", diaspora_country: "United Kingdom", status: "Completed", embassy: "Embassy of Liberia, London, United Kingdom" }),
  mkCase({ id: 23, reference: "PG-2026-00023", channel: "Diaspora", diaspora_country: "United States", released: false }),
  mkCase({ id: 24, reference: "PG-2026-00024", channel: "Diaspora", diaspora_country: "United States", institution: "Ministry of Education" }),
  mkCase({ id: 25, reference: "PG-2026-00025", channel: "Citizen", diaspora_country: "United States" }),
];
t("embassy space holds released diaspora cases of this institution only", () => {
  const rows = embassyCases(embCases, INST, "All countries");
  assert.deepStrictEqual(rows.map((r) => r.reference), ["PG-2026-00020", "PG-2026-00021", "PG-2026-00022"]);
  assert.strictEqual(embassyCases(embCases, INST, "United Kingdom").length, 1);
});
t("country summaries count waiting ready completed collection and oldest waiting", () => {
  const rows = embassyCountrySummaries(embCases, INST, NOW, true);
  const us = rows.find((r) => r.country === "United States");
  assert.strictEqual(us.total, 2);
  assert.strictEqual(us.waiting, 1);
  assert.strictEqual(us.ready, 1);
  assert.strictEqual(us.embassyCollection, 1);
  assert.strictEqual(us.oldestWaitingDays, 5);
  assert.strictEqual(embassyCountrySummaries(embCases, INST, NOW, false), null);
});
t("embassy update refuses the case pickup and proxy codes in any separator form", () => {
  const found = embCases[0];
  assert.ok(embassyUpdateProblems("Your code is 482913, come Friday", found).length > 0);
  assert.ok(embassyUpdateProblems("Code 482:913 for collection", found).length > 0);
  assert.ok(embassyUpdateProblems("Proxy code 731-205 confirmed", found).length > 0);
  assert.ok(embassyUpdateProblems("Password: hunter2", found).length > 0);
});
t("embassy update allows plain collection words and bring your pickup code", () => {
  const found = embCases[0];
  assert.deepStrictEqual(
    embassyUpdateProblems("Your document is at the embassy. Please bring your pickup code and your ID on Friday.", found),
    [],
  );
  assert.ok(embassyUpdateProblems("Hi", found).length > 0);
});
t("embassy guard is wired in the thread before posting", () => {
  assert.ok(app.includes("const problems = embassyUpdateProblems(body, app)"));
  assert.ok(app.includes("messageSecretProblems(body, app)"));
});
t("institution desk cannot post as the embassy", () => {
  assert.ok(!app.includes('value="Embassy">As the embassy'));
  assert.ok(app.includes("Embassy staff post from their own embassy account"));
  assert.ok(app.includes('sender: "Institution"'));
});
t("embassy desk is scoped and load failure claims no list", () => {
  assert.ok(app.includes("session.institution || (ministry"));
  assert.ok(app.includes("Choose an institution first. No embassy case list is shown"));
  assert.ok(app.includes("enabled: Boolean(institution?.trim())"));
  assert.ok(app.includes("Diaspora applications could not be loaded, so no embassy case list is claimed"));
  assert.ok(app.includes("Local hours guide:"));
});

console.log(`\n${n} tests passed`);
