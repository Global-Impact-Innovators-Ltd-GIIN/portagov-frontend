const assert = require("assert");
const fs = require("fs");
const app = fs.readFileSync("src/portagov/App.tsx", "utf8");
const remote = fs.readFileSync("src/portagov/remote.ts", "utf8");
const {
  caseChecklist,
  caseCounty,
  filterQueue,
  fourEyesCheck,
  fourEyesNote,
  isUrgentCase,
  queueSummary,
  riskFlags,
  sensitiveReasons,
  sortQueue,
  validateCaseDecision,
  EMPTY_QUEUE_FILTER,
} = require("../src/portagov/institutionDesk.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };

const NOW = Date.parse("2026-12-25T12:00:00Z");
const base = {
  id: 1,
  reference: "PG-2026-00001",
  profile_id: 10,
  applicant_name: "Test Citizen",
  service_id: "birth-certificate",
  service_name: "Birth certificate",
  institution: "Ministry of Health",
  status: "In review at institution",
  priority: "Standard",
  billing_number: "BILL-TEST-1",
  billing_status: "Paid",
  amount_paid: 3,
  total_due: 3,
  channel: "Self service",
  diaspora_country: "",
  collection_choice: "Collect in Liberia",
  embassy: "",
  proxy_name: "",
  proxy_code: "",
  agent_name: "",
  details: JSON.stringify([{ label: "County", value: "Grand Bassa" }]),
  document_ids: "[11,12]",
  created_at: "2026-12-24T12:00:00Z",
};
const old = { ...base, id: 2, reference: "PG-2026-00002", profile_id: 11, created_at: "2026-12-20T12:00:00Z" };
const urgent = { ...base, id: 3, reference: "PG-2026-00003", profile_id: 12, priority: "Emergency", created_at: "2026-12-25T10:00:00Z" };
const dup = { ...base, id: 4, reference: "PG-2026-00004" };
const notConfirmed = { ...base, id: 5, reference: "PG-2026-00005", profile_id: 13, billing_status: "Not confirmed", amount_paid: 0, details: "[]", document_ids: "[]" };
const diaspora = { ...base, id: 6, reference: "PG-2026-00006", profile_id: 14, channel: "Diaspora", diaspora_country: "United States", embassy: "Liberian Embassy, Washington", proxy_name: "Test Proxy", proxy_code: "482913", total_due: 65, amount_paid: 65 };
const all = [base, old, urgent, dup, notConfirmed, diaspora];

t("queue urgent is priority or waiting over 48 hours", () => {
  assert.strictEqual(isUrgentCase(urgent, NOW), true);
  assert.strictEqual(isUrgentCase(old, NOW), true);
  assert.strictEqual(isUrgentCase(base, NOW), false);
});
t("queue sort urgent first then longest waiting", () => {
  const sorted = sortQueue([base, urgent, old], NOW).map((a) => a.id);
  assert.deepStrictEqual(sorted, [2, 3, 1]);
});
t("county from details, diaspora country, honest when not recorded", () => {
  assert.strictEqual(caseCounty(base), "Grand Bassa");
  assert.strictEqual(caseCounty(diaspora), "United States");
  assert.strictEqual(caseCounty(notConfirmed), "County not recorded");
});
t("risk flags duplicate billing waiting proxy diaspora documents", () => {
  const keys = riskFlags(base, all, NOW).map((f) => f.key);
  assert.ok(keys.includes("duplicate"));
  assert.ok(riskFlags(notConfirmed, all, NOW).some((f) => f.key === "billing"));
  assert.ok(riskFlags(notConfirmed, all, NOW).some((f) => f.key === "documents"));
  assert.ok(riskFlags(old, all, NOW).some((f) => f.key === "waiting"));
  const dk = riskFlags(diaspora, all, NOW).map((f) => f.key);
  assert.ok(dk.includes("proxy") && dk.includes("diaspora"));
  assert.ok(!riskFlags(base, [base], NOW).some((f) => f.key === "billing"));
});
t("queue filter county service risk urgent search", () => {
  assert.strictEqual(filterQueue(all, { ...EMPTY_QUEUE_FILTER, county: "Grand Bassa" }, NOW).length, 4);
  assert.strictEqual(filterQueue(all, { ...EMPTY_QUEUE_FILTER, risk: "billing" }, NOW)[0].id, 5);
  assert.ok(filterQueue(all, { ...EMPTY_QUEUE_FILTER, urgentOnly: true }, NOW).every((a) => isUrgentCase(a, NOW)));
  assert.strictEqual(filterQueue(all, { ...EMPTY_QUEUE_FILTER, search: "pg-2026-00006" }, NOW)[0].id, 6);
  assert.strictEqual(filterQueue(all, { ...EMPTY_QUEUE_FILTER, service: "New passport" }, NOW).length, 0);
});
t("queue summary counts", () => {
  const s = queueSummary(all, NOW);
  assert.strictEqual(s.waiting, 6);
  assert.ok(s.urgent >= 2);
  assert.ok(s.flagged >= 3);
  assert.strictEqual(s.longestWaitHours, 120);
});
t("officer queue wired with filters county and risk flags", () => {
  assert.ok(app.includes("Filter by county, service or risk flag"));
  assert.ok(app.includes("queue-county"));
  assert.ok(app.includes("riskFlags(a, waiting, nowMs)"));
  assert.ok(app.includes("Showing {shownWaiting.length} of {summary.waiting} waiting"));
});

t("case checklist documents billing duplicate collection", () => {
  const okList = caseChecklist(base, ["Hospital birth record"], [base], NOW, {
    siblingsLoaded: true, siblingsLimit: 200,
    attestedRequirements: ["Hospital birth record"],
  });
  assert.ok(okList.every((i) => i.ok));
  const bad = caseChecklist(notConfirmed, ["Hospital birth record"], all, NOW);
  assert.strictEqual(bad.find((i) => i.label.startsWith("Documents checked")).ok, false);
  assert.strictEqual(bad.find((i) => i.label === "Billing confirmed paid").ok, false);
  const dupList = caseChecklist(base, [], all, NOW);
  assert.strictEqual(dupList.find((i) => i.label === "Duplicate check done").ok, false);
});
t("regression one document does not cover multiple requirements", () => {
  const oneDoc = { ...base, document_ids: "[11]" };
  const reqs = ["Hospital birth record", "Parent ID", "Passport photo"];
  const list = caseChecklist(oneDoc, reqs, [oneDoc], NOW, {
    siblingsLoaded: true, siblingsLimit: 200,
    attestedRequirements: ["Hospital birth record"],
  });
  const item = list.find((i) => i.label.startsWith("Documents checked"));
  assert.strictEqual(item.ok, false);
  assert.ok(item.detail.includes("Parent ID"));
  assert.strictEqual(
    validateCaseDecision({ decision: "approve", reason: "", missing: "", checklist: list }).ok,
    false,
  );
  assert.ok(app.includes("Tick each requirement only after opening the document side by side"));
});
t("regression siblings not loaded blocks approve, wording scoped", () => {
  for (const siblingsLoaded of [false]) {
    const list = caseChecklist(base, [], [], NOW, {
      siblingsLoaded, siblingsLimit: 200, attestedRequirements: [],
    });
    const item = list.find((i) => i.label === "Duplicate check done");
    assert.strictEqual(item.ok, false);
    assert.ok(item.detail.includes("has not been done"));
    assert.strictEqual(
      validateCaseDecision({ decision: "approve", reason: "", missing: "", checklist: list }).ok,
      false,
    );
  }
  const loaded = caseChecklist(base, [], [base], NOW, {
    siblingsLoaded: true, siblingsLimit: 200, attestedRequirements: [],
  });
  assert.ok(
    loaded.find((i) => i.label === "Duplicate check done").detail.includes("among the 1 institution cases loaded"),
  );
  assert.ok(app.includes("siblingsLoaded: siblings.isSuccess"));
  assert.ok(app.includes("approval is blocked until"));
});
t("regression proxy without consent code blocks collection plan", () => {
  const noCode = { ...diaspora, proxy_code: "" };
  const list = caseChecklist(noCode, [], [noCode], NOW);
  const item = list.find((i) => i.label === "Collection plan clear");
  assert.strictEqual(item.ok, false);
  assert.ok(item.detail.includes("no consent code is recorded"));
  const withCode = caseChecklist(diaspora, [], [diaspora], NOW);
  assert.strictEqual(withCode.find((i) => i.label === "Collection plan clear").ok, true);
});
t("decision validation reject reason correction missing approve checklist", () => {
  const okList = caseChecklist(base, [], [base], NOW);
  const badList = caseChecklist(notConfirmed, [], all, NOW);
  assert.strictEqual(validateCaseDecision({ decision: "reject", reason: "", missing: "", checklist: okList }).ok, false);
  assert.strictEqual(validateCaseDecision({ decision: "reject", reason: "The birth record does not match the name on the form.", missing: "", checklist: okList }).ok, true);
  assert.strictEqual(validateCaseDecision({ decision: "correction", reason: "", missing: "", checklist: okList }).ok, false);
  assert.strictEqual(validateCaseDecision({ decision: "correction", reason: "", missing: "A clearer copy of the birth certificate", checklist: okList }).ok, true);
  const blocked = validateCaseDecision({ decision: "approve", reason: "", missing: "", checklist: badList });
  assert.strictEqual(blocked.ok, false);
  assert.ok(blocked.message.includes("Not ready to approve"));
  assert.strictEqual(validateCaseDecision({ decision: "approve", reason: "", missing: "", checklist: okList }).ok, true);
});
t("case workspace wired approve correction reject", () => {
  assert.ok(app.includes("Case workspace"));
  assert.ok(app.includes("decideApprove"));
  assert.ok(app.includes("Request correction"));
  assert.ok(app.includes("Reject with reason"));
  assert.ok(remote.includes('action: "reject"'));
  assert.ok(remote.includes("rejectApplication"));
});

t("sensitive reasons priority proxy duplicate embassy fee", () => {
  assert.ok(sensitiveReasons(urgent, all, NOW).some((r) => r.includes("Emergency")));
  const dr = sensitiveReasons(diaspora, all, NOW).join(" ");
  assert.ok(dr.includes("another person collects"));
  assert.ok(dr.includes("embassy"));
  assert.ok(dr.includes("$65"));
  assert.ok(sensitiveReasons(base, all, NOW).some((r) => r.includes("duplicate")));
  assert.deepStrictEqual(sensitiveReasons(base, [base], NOW), []);
});
t("four eyes second officer required different and checked", () => {
  assert.strictEqual(fourEyesCheck({ sensitive: false, firstOfficer: "A", secondOfficer: "", secondChecked: false }).ok, true);
  assert.strictEqual(fourEyesCheck({ sensitive: true, firstOfficer: "Officer One", secondOfficer: "", secondChecked: true }).ok, false);
  const same = fourEyesCheck({ sensitive: true, firstOfficer: "Officer One", secondOfficer: "officer one", secondChecked: true });
  assert.strictEqual(same.ok, false);
  assert.ok(same.message.includes("different person"));
  assert.strictEqual(fourEyesCheck({ sensitive: true, firstOfficer: "Officer One", secondOfficer: "Officer Two", secondChecked: false }).ok, false);
  assert.strictEqual(fourEyesCheck({ sensitive: true, firstOfficer: "Officer One", secondOfficer: "Officer Two", secondChecked: true }).ok, true);
});
t("regression four eyes empty first officer fails closed", () => {
  const r = fourEyesCheck({
    sensitive: true, firstOfficer: "", secondOfficer: "Officer One", secondChecked: true,
  });
  assert.strictEqual(r.ok, false);
  assert.ok(r.message.includes("identity is not known"));
  assert.ok(app.includes("Your officer name is not recorded on this desk"));
  assert.ok(app.includes("disabled={!firstOfficer}"));
});
t("four eyes note records both officers and reasons", () => {
  const note = fourEyesNote("Officer One", "Officer Two", ["Emergency priority"]);
  assert.ok(note.includes("Officer One"));
  assert.ok(note.includes("Officer Two"));
  assert.ok(note.includes("Emergency priority"));
});
t("four eyes wired in case workspace with roster picker", () => {
  assert.ok(app.includes("Four eyes rule: sensitive approval, second officer required."));
  assert.ok(app.includes("Second officer checked the documents and checklist"));
  assert.ok(app.includes("fourEyesCheck({"));
  assert.ok(app.includes("staffRoster"));
});
t("no long dashes in new helper", () => {
  const helper = fs.readFileSync("src/portagov/institutionDesk.ts", "utf8");
  assert.ok(!/[—–]/.test(helper));
});

console.log(`institution items 21 to 23: ${n} passed`);
