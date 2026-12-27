const assert = require("assert");
const fs = require("fs");
const appPath = ["src/portagov/App.tsx", "business-items5155.patch"].find((f) => fs.existsSync(f));
const app = appPath ? fs.readFileSync(appPath, "utf8").replace(/\r\n/g, "\n") : "";
const {
  BUSINESS_ITEMS,
  organisationReadiness,
  bulkBatchPlan,
  complianceCalendar,
  financeExport,
  financePdf,
  serviceBusProblems,
} = require("../src/portagov/businessCentre.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };
const NOW = Date.parse("2026-12-26T10:00:00Z");
const org = {
  business_name: "Made Up Trading Ltd",
  registration_number: "REG-123",
  tin: "TIN-456",
  county: "Montserrado",
  activity: "Trading",
  status: "active",
};
const officers = [{ name: "Made Up Officer", role: "Director", phone: "0770000000", authorised: true }];
const branches = [{ name: "Head office", county: "Montserrado" }];
const documents = [{ kind: "registration certificate", verified: true, expires_at: "2027-06-01T00:00:00Z" }];

t("items 51 to 55 listed once with honest wiring", () => {
  assert.deepStrictEqual(BUSINESS_ITEMS.map((i) => i.item), [51, 52, 53, 54, 55]);
  assert.ok(BUSINESS_ITEMS.every((i) => ["live", "partial", "device draft"].includes(i.wiring)));
  for (const needle of ["BusinessCentrePanel", "CompliancePanel", "FinanceExportPanel", "ServiceBusPanel", "bulkConsent", "device draft",
    "setBulkConsent(false)", "loadState", "canDownload", "no finance export or total is claimed",
    "One consent tick files one batch only"]) {
    assert.ok(app.includes(needle), needle);
  }
});
t("51 ready only with officers branches and verified documents", () => {
  const r = organisationReadiness(org, officers, branches, documents, NOW);
  assert.strictEqual(r.ready, true);
  assert.strictEqual(r.authorisedOfficers, 1);
  assert.strictEqual(r.branchCount, 1);
  for (const bad of [
    [null, officers, branches, documents],
    [{ ...org, registration_number: "" }, officers, branches, documents],
    [{ ...org, tin: " " }, officers, branches, documents],
    [{ ...org, status: "suspended" }, officers, branches, documents],
    [org, [{ name: "A B", role: "Director", phone: "077" }], branches, documents],
    [org, [{ ...officers[0], authorised: "yes" }], branches, documents],
    [org, [], branches, documents],
    [org, officers, [], documents],
    [org, officers, [...branches, ...branches], documents],
    [org, officers, branches, []],
    [org, officers, branches, [{ ...documents[0], verified: false }]],
    [org, officers, branches, [{ ...documents[0], expires_at: "2020-01-01" }]],
    [org, officers, branches, [{ kind: "tax clearance", verified: true, expires_at: "2027-06-01" }]],
  ]) {
    assert.strictEqual(organisationReadiness(bad[0], bad[1], bad[2], bad[3], NOW).ready, false, JSON.stringify(bad));
  }
  assert.strictEqual(organisationReadiness(org, officers, branches, documents, NaN).ready, false);
  for (const status of ["Yet to be approved", "pending", "", "  ", "Not approved", "awaiting approval", "in review", undefined, null]) {
    assert.strictEqual(organisationReadiness({ ...org, status }, officers, branches, documents, NOW).ready, false, String(status));
  }
  assert.strictEqual(organisationReadiness({ ...org, status: "good standing" }, officers, branches, documents, NOW).ready, true);
  assert.strictEqual(organisationReadiness(org, officers, branches, [{ ...documents[0], status: "Yet to be verified" }], NOW).ready, false);
  assert.strictEqual(organisationReadiness(org, officers, branches, [{ ...documents[0], expires_at: "2027-02-31" }], NOW).ready, false);
});
t("52 bulk plan totals one payment and blocks duplicates and no consent", () => {
  const people = [
    { name: "Made Up One", dob: "1990-01-01" },
    { name: "Made Up Two", dob: "1992-02-02" },
  ];
  const ok = bulkBatchPlan(people, 25, true, NOW);
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.count, 2);
  assert.strictEqual(ok.onePaymentTotal, 50);
  assert.strictEqual(bulkBatchPlan(people, 25, false, NOW).ok, false);
  assert.strictEqual(bulkBatchPlan([...people, people[0]], 25, true, NOW).ok, false);
  assert.strictEqual(bulkBatchPlan([{ name: "Made Up One", dob: "2999-01-01" }], 25, true, NOW).ok, false);
  assert.strictEqual(bulkBatchPlan([{ name: "Made Up One", dob: "junk" }], 25, true, NOW).ok, false);
  assert.strictEqual(bulkBatchPlan([{ name: "Made Up One", dob: "1800-01-01" }], 25, true, NOW).ok, false);
  assert.strictEqual(bulkBatchPlan([], 25, true, NOW).ok, false);
  assert.strictEqual(bulkBatchPlan(null, 25, true, NOW).ok, false);
  assert.strictEqual(bulkBatchPlan(people, -1, true, NOW).ok, false);
  assert.strictEqual(bulkBatchPlan(people, NaN, true, NOW).ok, false);
  for (const dob of ["2015-02-31", "2015-02-29", "2015-13-01", "2015-00-10", "2015-04-31", "31-01-2015", "2015/01/31"]) {
    assert.strictEqual(bulkBatchPlan([{ name: "Made Up One", dob }], 25, true, NOW).ok, false, dob);
  }
  assert.strictEqual(bulkBatchPlan([{ name: "Made Up One", dob: "2016-02-29" }], 25, true, NOW).ok, true);
  const many = Array.from({ length: 31 }, (_, i) => ({ name: "Person " + i, dob: "1990-01-01" }));
  assert.strictEqual(bulkBatchPlan(many, 1, true, NOW).ok, false);
});
t("53 compliance calendar sorts and fails closed without officer", () => {
  const entries = [
    { title: "Work permits", renews_on: "2027-03-01", responsible_officer: "Made Up Officer" },
    { title: "Business registration", renews_on: "2026-12-01", responsible_officer: "Made Up Officer" },
    { title: "Tax clearance", renews_on: "2027-01-10", responsible_officer: "Made Up Officer" },
  ];
  const ok = complianceCalendar(entries, NOW);
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.overdue, 1);
  assert.strictEqual(ok.dueSoon, 1);
  assert.strictEqual(ok.rows[0].title, "Business registration");
  assert.strictEqual(complianceCalendar([{ title: "X", renews_on: "2027-01-01" }], NOW).ok, false);
  assert.strictEqual(complianceCalendar([{ title: "X", renews_on: "junk", responsible_officer: "A" }], NOW).ok, false);
  assert.strictEqual(complianceCalendar(null, NOW).ok, false);
  assert.strictEqual(complianceCalendar(entries, NaN).ok, false);
  assert.strictEqual(complianceCalendar([{ title: "X", renews_on: "2027-02-31", responsible_officer: "A" }], NOW).ok, false);
});
t("54 finance export includes only this organisation and neutralises formulas", () => {
  const payments = [
    { application_id: 1, amount: 50, status: "Confirmed", created_at: "2026-12-01", service_name: "=SUM(A1:A2)", application_ref: "PG-1", billing_number: "B1", transaction_ref: "T1", method: "MTN MoMo" },
    { application_id: 2, amount: 20, status: "Refunded", created_at: "2026-12-02", service_name: "Permit <script>", application_ref: "PG-2", billing_number: "B2", transaction_ref: "T2", method: "Orange Money" },
    { application_id: 99, amount: 999, status: "Confirmed", created_at: "2026-12-03", service_name: "Other org", application_ref: "PG-9", billing_number: "B9", transaction_ref: "T9", method: "MTN MoMo" },
  ];
  const ok = financeExport(payments, [1, 2], "Made Up Trading Ltd");
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.totals.count, 2);
  assert.strictEqual(ok.totals.confirmed, 50);
  assert.strictEqual(ok.totals.refunded, 20);
  assert.strictEqual(ok.totals.net, 30);
  assert.ok(!ok.csv.includes("Other org"));
  assert.ok(ok.csv.includes("'=SUM"));
  assert.ok(ok.html.includes("&lt;script&gt;"));
  assert.ok(!ok.html.includes("<script>"));
  const pdf = financePdf(ok, "Made Up Trading Ltd");
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.ok(pdf.includes("%%EOF"));
  assert.ok(pdf.includes("Net total USD 30"));
  assert.strictEqual(financeExport(payments, null, "X").ok, false);
  assert.strictEqual(financeExport(null, [1], "X").ok, false);
  assert.strictEqual(financeExport([{ application_id: 1, amount: -5, status: "Confirmed" }], [1], "X").ok, false);
  assert.strictEqual(financeExport([{ application_id: 1, amount: 5, status: "not confirmed" }], [1], "X").ok, false);
  assert.strictEqual(financeExport([], [], "X").ok, false);
  assert.strictEqual(financeExport(payments, [], "X").ok, false);
  assert.strictEqual(financeExport([], [1, 2], "X").ok, false);
  assert.strictEqual(financeExport(payments, [99], "X").ok, true);
  assert.strictEqual(financeExport([payments[2]], [1], "X").ok, false);
  const refusedPdf = financePdf(financeExport([], [], "X"), "X");
  assert.ok(refusedPdf.includes("No finance export is claimed"));
  assert.ok(!refusedPdf.includes("Net total USD 0"));
  const sixty = Array.from({ length: 60 }, (_, i) => ({
    application_id: 1, amount: 1, status: "Confirmed",
    created_at: "2026-12-" + String((i % 28) + 1).padStart(2, "0"),
    service_name: "Service " + i, application_ref: "PG-ROW-" + i,
    billing_number: "B" + i, transaction_ref: "T" + i, method: "MTN MoMo",
  }));
  const big = financeExport(sixty, [1], "Made Up Trading Ltd");
  assert.strictEqual(big.ok, true);
  const bigPdf = financePdf(big, "Made Up Trading Ltd");
  for (let i = 0; i < 60; i++) assert.ok(bigPdf.includes("PG-ROW-" + i), "row " + i);
  assert.ok(bigPdf.includes("Rows in this export: 60"));
  assert.ok(bigPdf.includes("/Count 2"));
});
t("55 service bus refuses direct database access and unapproved interfaces", () => {
  const req = {
    ministry: "Ministry of Commerce",
    interface_id: "application status",
    purpose: "Check application status for ministry cases",
    citizen_record_scope: "least data",
    signed: true,
    idempotency_key: "key-1",
    approved_by: "PortaGov approval recorded",
    direct_database_access: false,
    expires_at: NOW + 180 * 86400000,
  };
  assert.deepStrictEqual(serviceBusProblems(req, NOW), []);
  for (const bad of [
    null,
    { ...req, direct_database_access: true },
    { ...req, direct_database_access: undefined },
    { ...req, connection_string: "postgres://example" },
    { ...req, interface_id: "full citizen record" },
    { ...req, citizen_record_scope: "full" },
    { ...req, signed: false },
    { ...req, idempotency_key: "" },
    { ...req, approved_by: "not approved" },
    { ...req, approved_by: "Yet to be approved" },
    { ...req, approved_by: "To be confirmed by board" },
    { ...req, approved_by: "Will be approved by board" },
    { ...req, approved_by: "pending" },
    { ...req, approved_by: "" },
    { ...req, approved_by: "approved" },
    { ...req, approved_by: "awaiting approval" },
    { ...req, approved_by: "Approval forthcoming" },
    { ...req, approved_by: "approval forthcoming from the board" },
    { ...req, approved_by: "will approve" },
    { ...req, approved_by: "Board will approve" },
    { ...req, approved_by: "shall approve" },
    { ...req, approved_by: "Expected approver" },
    { ...req, approved_by: "Expected approver Jane Doe" },
    { ...req, approved_by: "approver expected" },
    { ...req, approved_by: "approval expected" },
    { ...req, approved_by: "Proposed approver Jane Doe" },
    { ...req, approved_by: "Nominated approver Jane Doe" },
    { ...req, approved_by: "Designated approver Jane Doe" },
    { ...req, approved_by: "Jane Doe approver" },
    { ...req, approved_by: "Approval by Jane Doe" },
    { ...req, approved_by: "approval recorded" },
    { ...req, approved_by: "approved by" },
    { ...req, expires_at: NOW - 1 },
    { ...req, expires_at: NOW + 800 * 86400000 },
    { ...req, ministry: "" },
  ]) {
    assert.ok(serviceBusProblems(bad, NOW).length > 0, JSON.stringify(bad));
  }
  assert.ok(serviceBusProblems(req, NaN).length > 0);
  for (const done of [
    "PortaGov approval recorded",
    "Approved by PortaGov",
    "PortaGov approved",
    "approval recorded by PortaGov",
    "Authorised by the board",
    "Approved by the committee",
    "the council approved",
  ]) {
    assert.deepStrictEqual(serviceBusProblems({ ...req, approved_by: done }, NOW), [], done);
  }
});

t("55 approval exact finished forms only, every bypass class blocks", () => {
  const req = {
    ministry: "Ministry of Commerce", interface_id: "application status",
    purpose: "Check application status for ministry cases",
    citizen_record_scope: "least data", signed: true,
    idempotency_key: "key-1", approved_by: "PortaGov approval recorded",
    direct_database_access: false, expires_at: NOW + 180 * 86400000,
  };
  const bypasses = [
    "If Jane Doe approved", "When Jane Doe approved", "Once Jane Doe approved",
    "Whether Jane Doe approved", "Assuming Jane Doe approved",
    "Jane Doe may have approved", "Jane Doe could have approved",
    "Jane Doe should have approved", "Approved by Jane Doe?",
    "Approved by Jane Doe conditional on ratification",
    "Approved by Jane Doe conditionally", "Conditional approval recorded",
    "Provisional approval recorded", "Tentative approval recorded",
    "Draft approval recorded", "Approved by Jane Doe withdrawn",
    "Approved by Jane Doe cancelled", "Approved by Jane Doe unless withdrawn",
    "Approved by Jane Doe in error", "Approved by Jane Doe mistakenly",
    "Jane Doe approved tomorrow", "Jane Doe approved next week",
    "Jane Doe approved later", "non approved", "un approved", "dis approved",
    "Approved by X", "Approved by placeholder", "Approved by [Name]",
    "Approved by N/A", "Approved by null", "Approved by 123",
    "Approved by someone", "Somebody approved", "Approved by Jane",
    "Jane Doe approved.", "Approved by Jane Doe today",
    "Note Jane Doe approved", "Jane Doe approved yesterday",
  ];
  for (const bad of bypasses) {
    assert.ok(serviceBusProblems({ ...req, approved_by: bad }, NOW).length > 0, bad);
  }
  for (const done of ["PortaGov approval recorded", "Approved by PortaGov",
    "PortaGov approved", "Approval recorded by PortaGov", "Authorised by the board"]) {
    assert.deepStrictEqual(serviceBusProblems({ ...req, approved_by: done }, NOW), [], done);
  }
});
t("55 qualifier words are never captured as the approver", () => {
  const req = {
    ministry: "Ministry of Commerce", interface_id: "application status",
    purpose: "Check application status for ministry cases",
    citizen_record_scope: "least data", signed: true,
    idempotency_key: "key-1", approved_by: "PortaGov approval recorded",
    direct_database_access: false, expires_at: NOW + 180 * 86400000,
  };
  const qualifiers = [
    "Approved by Jane Doe Subject", "Approved by Subject Review",
    "Future Board approved", "Approved by Jane Ratification",
    "Approved by Review Board", "Subject Review approved",
    "Jane Doe Subject approved", "Approval recorded by Subject Review",
    "Subject Review approval recorded", "Approved by Future Doe",
    "Approved by Jane Future", "Approved by Review Doe",
    "Approved by Jane Review", "Approved by Ratification Doe",
    "Approved by Jane Board", "Board approved", "Committee approved",
    "Approved by Jane Committee", "Approved by Jane Council",
    "Approved by Jane Panel", "Approved by the Future Board",
    "Approved by the Review Board", "Approved by Interim Board",
    "Approved by Acting Director", "Approved by Senior Management",
    "Approved by Legal Review", "Approved by Finance Committee",
    "Approved by Jane Clearance", "Approved by Jane Consent",
    "Approved by Final Decision", "Approved by Jane Endorsement",
    "Approved by Jane Waiver", "Approved by Jane Escalation",
    "Approved by Jane Deferral", "Approved by Upcoming Board",
    "Approved by Jane Confirmation", "Approved by Jane Verification",
    "Approved by Jane Resolution", "Approved by Jane Meeting",
    "Approved by Jane Signature", "Approved by Jane Authority",
    "Approved by Jane Permission", "Approved by Jane Compliance",
    "Approved by Jane Governance", "Approved by Jane Leadership",
    "Approved by Jane Membership", "Approved by Jane Ownership",
    "Approved by Mary Jane Doe", "Mary Jane Doe approved",
    "Approved by Jane Doe Clearance", "Approved by Jane Doe Review",
    "Approved by Jane Forum", "Forum Doe approved",
    "Approved by Jane Court", "Court Doe approved",
    "Approved by Forum Doe", "Jane Forum approved",
    "Approved by Court Doe", "Jane Court approved",
    "Approved by Jane Senate", "Senate Doe approved",
    "Approved by Jane Congress", "Approved by Jane Legislature",
    "Approved by Jane Judiciary", "Approved by Jane Bench",
    "Approved by Jane Jury", "Approved by Jane Chamber",
    "Approved by Jane Guild", "Approved by Jane Union",
    "Approved by Jane Federation", "Approved by Jane Alliance",
    "Approved by Jane Coalition", "Approved by Jane Consortium",
    "Approved by Jane Association", "Approved by Jane Institution",
    "Approved by Jane Organisation", "Approved by Jane Corporation",
    "Approved by Jane Company", "Approved by Jane Foundation",
    "Approved by Jane Trust", "Approved by Jane Charity",
    "Approved by Jane Regulator", "Approved by Jane Magistrate",
    "Approved by Jane Judge", "Approved by Jane Justice",
    "Approved by Jane Chancellor", "Approved by Jane Governor",
    "Approved by Jane Mayor", "Approved by Jane Senator",
    "Approved by Jane Ambassador", "Approved by Jane Chief",
    "Approved by Jane Elder", "Approved by the Forum",
    "Approved by the Forum",
    "Approved by the Court", "Forum approved", "Court approved",
    /* FIX6 structural allowlist, Relay 7899: governance,
       organisation, place and process nouns in either position,
       unseen nouns, and any free text named approver block. */
    "Approved by Jane Doe", "Jane Doe approved",
    "Approval recorded by Jane Doe", "Approved by Mary-Jane Doe",
    "Approved by Jane Zebra", "Zebra Doe approved",
    "Approved by Jane Quokka", "Quokka Doe approved",
    "Approved by Jane Party", "Party Doe approved", "Approved by Party Doe", "Jane Party approved",
    "Approved by Jane Movement", "Movement Doe approved", "Approved by Movement Doe", "Jane Movement approved",
    "Approved by Jane Network", "Network Doe approved", "Approved by Network Doe", "Jane Network approved",
    "Approved by Jane Club", "Club Doe approved", "Approved by Club Doe", "Jane Club approved",
    "Approved by Jane Lodge", "Lodge Doe approved", "Approved by Lodge Doe", "Jane Lodge approved",
    "Approved by Jane Chapter", "Chapter Doe approved", "Approved by Chapter Doe", "Jane Chapter approved",
    "Approved by Jane Taskforce", "Taskforce Doe approved", "Approved by Taskforce Doe", "Jane Taskforce approved",
    "Approved by Jane Presidency", "Presidency Doe approved", "Approved by Presidency Doe", "Jane Presidency approved",
    "Approved by Jane Monarchy", "Monarchy Doe approved", "Approved by Monarchy Doe", "Jane Monarchy approved",
    "Approved by Jane Empire", "Empire Doe approved", "Approved by Empire Doe", "Jane Empire approved",
    "Approved by Jane Republic", "Republic Doe approved", "Approved by Republic Doe", "Jane Republic approved",
    "Approved by Jane State", "State Doe approved", "Approved by State Doe", "Jane State approved",
    "Approved by Jane Municipality", "Municipality Doe approved", "Approved by Municipality Doe", "Jane Municipality approved",
    "Approved by Jane District", "District Doe approved", "Approved by District Doe", "Jane District approved",
    "Approved by Jane County", "County Doe approved", "Approved by County Doe", "Jane County approved",
    "Approved by Jane Province", "Province Doe approved", "Approved by Province Doe", "Jane Province approved",
    "Approved by Jane Village", "Village Doe approved", "Approved by Village Doe", "Jane Village approved",
    "Approved by Jane Parish", "Parish Doe approved", "Approved by Parish Doe", "Jane Parish approved",
    "Approved by Jane Diocese", "Diocese Doe approved", "Approved by Diocese Doe", "Jane Diocese approved",
    "Approved by Jane Embassy", "Embassy Doe approved", "Approved by Embassy Doe", "Jane Embassy approved",
    "Approved by Jane Consulate", "Consulate Doe approved", "Approved by Consulate Doe", "Jane Consulate approved",
    "Approved by Jane Courtroom", "Courtroom Doe approved", "Approved by Courtroom Doe", "Jane Courtroom approved",
    "Approved by Jane Assent", "Assent Doe approved", "Approved by Assent Doe", "Jane Assent approved",
    "Approved by Jane Passage", "Passage Doe approved", "Approved by Passage Doe", "Jane Passage approved",
    "Approved by Jane Verdict", "Verdict Doe approved", "Approved by Verdict Doe", "Jane Verdict approved",
    "Approved by Jane Ruling", "Ruling Doe approved", "Approved by Ruling Doe", "Jane Ruling approved",
    "Approved by Jane Order", "Order Doe approved", "Approved by Order Doe", "Jane Order approved",
    "Approved by Jane Directive", "Directive Doe approved", "Approved by Directive Doe", "Jane Directive approved",
    "Approved by Jane Mandate", "Mandate Doe approved", "Approved by Mandate Doe", "Jane Mandate approved",
    "Approved by Jane Decree", "Decree Doe approved", "Approved by Decree Doe", "Jane Decree approved",
    "Approved by Jane Edict", "Edict Doe approved", "Approved by Edict Doe", "Jane Edict approved",
    "Approved by Jane Warrant", "Warrant Doe approved", "Approved by Warrant Doe", "Jane Warrant approved",
  ];
  for (const bad of qualifiers) {
    assert.ok(serviceBusProblems({ ...req, approved_by: bad }, NOW).length > 0, bad);
  }
  for (const done of ["PortaGov approval recorded", "Approved by PortaGov",
    "PortaGov approved", "Approval recorded by PortaGov",
    "Authorised by the board", "Authorised by the committee",
    "Approved by the council", "the panel approved",
    "Authorised by the tribunal"]) {
    assert.deepStrictEqual(serviceBusProblems({ ...req, approved_by: done }, NOW), [], done);
  }
  /* Unknown fields refuse by structure, any label, nested too. */
  for (const label of ["keytin", "login_link", "assertion",
    "access_pass", "zebra_field", "keyboard", "country_code"]) {
    assert.ok(serviceBusProblems({ ...req, [label]: "made up" }, NOW).length > 0, label);
    assert.ok(serviceBusProblems({ ...req, meta: { [label]: true } }, NOW).length > 0, "nested " + label);
    assert.ok(serviceBusProblems({ ...req, meta: { [label]: 123 } }, NOW).length > 0, "numeric " + label);
  }
});
console.log(n + " business items 51 to 55 tests passed");
