const assert = require("assert");
const fs = require("fs");
/* Self contained: run from the full tree or from the extracted
   package alone. The panel check reads App.tsx when present, else
   the shipped patch, which carries the same panel. */
const appPath = ["src/portagov/App.tsx", "console-items3345-fix3.patch", "console-items3345-fix2.patch", "console-items3345-fix1.patch", "console-items3345.patch"]
  .find((f) => fs.existsSync(f));
const app = appPath ? fs.readFileSync(appPath, "utf8").replace(/\r\n/g, "\n") : "";
const {
  CONSOLE_ITEMS,
  institutionGoLiveReadiness,
  releaseReadiness,
  resolveFeatureSwitch,
  featureSwitchProblems,
  serviceLifecycleTransition,
  paymentReconciliation,
  helpDeskQueue,
  messageTemplateProblems,
  deliveryProofState,
  messageCentreSummary,
  automationRuleProblems,
  automationDue,
  publicReport,
  countyCareBoard,
  fraudReviewFlags,
  bannerProblems,
  bannerState,
  trainingGate,
} = require("../src/portagov/consoleControl.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };

const NOW = new Date("2026-12-25T10:00:00").getTime();
const iso = (ms) => new Date(ms).toISOString();
const mkApp = (over) => ({
  id: 1, profile_id: 10, reference: "PG-2026-00001",
  applicant_name: "Made Up Citizen", service_id: "birth",
  service_name: "Birth certificate", institution: "Ministry of Health",
  status: "Submitted to PortaGov", released: false, channel: "Self service",
  diaspora_country: "", agent_name: "", billing_number: "BILL-1",
  billing_status: "Unpaid", amount_paid: 0, total_due: 20,
  document_ids: "[101]", details: JSON.stringify([{ label: "County", value: "Bong" }]),
  created_at: iso(NOW - 4 * 86400000), updated_at: iso(NOW - 3600000),
  ...over,
});
const mkPay = (over) => ({
  id: 1, application_ref: "PG-2026-00001", billing_number: "BILL-1",
  method: "MTN MoMo", amount: 20, transaction_ref: "TXN-1",
  status: "Confirmed", created_at: iso(NOW - 86400000), ...over,
});

t("control centre lists items 33 to 45 once each with honest wiring", () => {
  assert.deepStrictEqual(CONSOLE_ITEMS.map((i) => i.item),
    [33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45]);
  for (const i of CONSOLE_ITEMS) {
    assert.ok(["live", "partial", "device draft"].includes(i.wiring), i.title);
    assert.ok(i.href.startsWith("#/reports"), i.title);
  }
  assert.ok(app.includes("ConsoleControlCentrePanel"));
  assert.ok(app.includes("device draft"));
  assert.ok(app.includes("Backend still needed before these become live controls"));
});

/* item 33 */
const inst = {
  name: "Ministry of Health", status: "Approved",
  contact_name: "Ama Officer", contact_email: "ama@example.gov",
  contact_phone: "+231770000000", color: "#0A2A5E", monogram: "MH",
  about: "Health services for every county in Liberia.", services_count: 3,
};
const fullEvidence = {
  identityVerified: true, officersVerified: true, logoChecked: true,
  servicesChecked: true, feesChecked: true, sandboxTested: true,
  trainingCertified: true,
};
t("33 go live needs every evidence record, not status words", () => {
  assert.strictEqual(institutionGoLiveReadiness(inst, fullEvidence).readyForGoLive, true);
  const noEvidence = institutionGoLiveReadiness(inst, {});
  assert.strictEqual(noEvidence.readyForGoLive, false);
  assert.ok(noEvidence.blockers.includes("Institution identity verified"));
  assert.ok(noEvidence.blockers.includes("Fees checked"));
  assert.strictEqual(institutionGoLiveReadiness({ ...inst, status: "Live" }, fullEvidence).readyForGoLive, false);
  assert.strictEqual(institutionGoLiveReadiness(null, fullEvidence).readyForGoLive, false);
  assert.strictEqual(institutionGoLiveReadiness({ ...inst, services_count: 0 }, fullEvidence).readyForGoLive, false);
  assert.strictEqual(institutionGoLiveReadiness({ ...inst, contact_email: "not-an-email" }, fullEvidence).readyForGoLive, false);
});

/* item 34 */
t("34 release needs document check and confirmed payment evidence", () => {
  const paid = mkApp({ billing_status: "Paid", amount_paid: 20 });
  assert.strictEqual(releaseReadiness(paid, [mkPay({})], "automatic", { documentsChecked: true }).decision, "auto release");
  assert.strictEqual(releaseReadiness(paid, [mkPay({})], "manual", { documentsChecked: true }).decision, "ready for manual release");
  const wordsOnly = releaseReadiness(paid, [], "automatic", { documentsChecked: true });
  assert.strictEqual(wordsOnly.decision, "hold");
  assert.ok(wordsOnly.payment.includes("Status words alone do not release"));
  assert.strictEqual(releaseReadiness(paid, [mkPay({})], "automatic", {}).decision, "hold");
  assert.strictEqual(releaseReadiness(paid, null, "automatic", { documentsChecked: true }).decision, "hold");
  assert.strictEqual(releaseReadiness(mkApp({ document_ids: "[]", total_due: 0 }), [], "manual", { documentsChecked: true }).decision, "hold");
  assert.strictEqual(releaseReadiness(mkApp({ total_due: 0 }), [], "manual", { documentsChecked: true }).decision, "ready for manual release");
  assert.strictEqual(releaseReadiness(mkApp({ status: "More information needed", total_due: 0 }), [], "automatic", { documentsChecked: true }).decision, "hold");
  assert.strictEqual(releaseReadiness(mkApp({ released: true }), [], "manual", {}).decision, "already released");
  assert.strictEqual(releaseReadiness(paid, [mkPay({ amount: 5 })], "manual", { documentsChecked: true }).decision, "hold");
  assert.strictEqual(releaseReadiness(paid, [mkPay({ transaction_ref: "" })], "manual", { documentsChecked: true }).decision, "hold");
});

/* item 35 */
t("35 kill switch wins, then institution, county, platform, default off", () => {
  assert.deepStrictEqual(resolveFeatureSwitch({ platform: true, county: true, institution: true, killSwitch: true }).enabled, false);
  assert.strictEqual(resolveFeatureSwitch({ platform: true, county: true, institution: true, killSwitch: true }).source, "kill switch");
  assert.strictEqual(resolveFeatureSwitch({ platform: true, county: false, institution: true }).enabled, true);
  assert.strictEqual(resolveFeatureSwitch({ platform: true, county: false }).enabled, false);
  assert.strictEqual(resolveFeatureSwitch({ platform: true }).source, "platform");
  assert.strictEqual(resolveFeatureSwitch({}).enabled, false);
  assert.strictEqual(resolveFeatureSwitch(null).source, "default");
  assert.ok(featureSwitchProblems({ featureKey: "Bad Key", scope: "county", scopeName: "", reason: "" }).length >= 3);
  assert.deepStrictEqual(featureSwitchProblems({ featureKey: "qr_card", scope: "county", scopeName: "Bong", reason: "Pilot in Bong first" }), []);
});

/* item 36 */
t("36 service lifecycle transitions and version guard", () => {
  const base = { version: 2, expectedVersion: 2, name: "Birth certificate", feeUsd: 20, checklistCount: 2, processingTime: "5 days" };
  assert.deepStrictEqual(
    (({ ok, to, nextVersion }) => ({ ok, to, nextVersion }))(serviceLifecycleTransition({ ...base, state: "draft", action: "publish" })),
    { ok: true, to: "published", nextVersion: 3 });
  assert.strictEqual(serviceLifecycleTransition({ ...base, state: "published", action: "pause" }).to, "paused");
  assert.strictEqual(serviceLifecycleTransition({ ...base, state: "paused", action: "resume" }).to, "published");
  assert.strictEqual(serviceLifecycleTransition({ ...base, state: "published", action: "retire" }).to, "retired");
  assert.strictEqual(serviceLifecycleTransition({ ...base, state: "retired", action: "publish" }).ok, false);
  assert.strictEqual(serviceLifecycleTransition({ ...base, state: "retired", action: "revise" }).to, "draft");
  assert.strictEqual(serviceLifecycleTransition({ ...base, expectedVersion: 1, state: "draft", action: "publish" }).ok, false);
  assert.strictEqual(serviceLifecycleTransition({ ...base, feeUsd: NaN, state: "draft", action: "publish" }).ok, false);
  assert.strictEqual(serviceLifecycleTransition({ ...base, checklistCount: 0, state: "draft", action: "publish" }).ok, false);
});

/* item 37 */
t("37 reconciliation buckets mismatches and never invents settlement", () => {
  const apps = [mkApp({ billing_status: "Paid" }), mkApp({ id: 2, reference: "PG-2026-00002", billing_status: "Unpaid" })];
  const pays = [
    mkPay({}),
    mkPay({ id: 2, application_ref: "PG-2026-00002", transaction_ref: "TXN-1", status: "Recorded" }),
    mkPay({ id: 3, application_ref: "PG-2026-99999", transaction_ref: "", status: "Refund requested" }),
    mkPay({ id: 4, application_ref: "PG-2026-00002", transaction_ref: "TXN-4", status: "Something odd" }),
  ];
  const r = paymentReconciliation(pays, apps, true);
  assert.strictEqual(r.confirmed, 1);
  assert.strictEqual(r.confirmedTotal, 20);
  assert.strictEqual(r.recordedAwaiting, 1);
  assert.strictEqual(r.refundRequested, 1);
  assert.strictEqual(r.failedOrUnknown, 1);
  assert.strictEqual(r.duplicateTransactionRefs, 1);
  assert.strictEqual(r.missingTransactionRef, 1);
  assert.strictEqual(r.unmatchedPayments, 1);
  assert.ok(r.settlement.includes("no settlement is claimed"));
  assert.ok(paymentReconciliation(pays, apps, true, { batchRef: "BATCH-9", settledAt: iso(NOW) }).settlement.includes("BATCH-9"));
  assert.strictEqual(paymentReconciliation(pays, apps, false), null);
  const over = paymentReconciliation([mkPay({ amount: 30 })], [mkApp({ billing_status: "Paid" })], true);
  assert.ok(over.flags.some((f) => f.kind === "overpaid"));
});

/* item 38 */
t("38 help desk deadlines escalate and satisfaction needs answers", () => {
  const tickets = [
    { id: 1, queue: "Payments help", priority: "Emergency", status: "Open", created_at: iso(NOW - 10 * 3600000) },
    { id: 2, queue: "Payments help", priority: "Normal", status: "Open", created_at: iso(NOW - 10 * 3600000) },
    { id: 3, queue: "Account help", priority: "Low", status: "Resolved", created_at: iso(NOW - 200 * 3600000), satisfaction: 5 },
    { id: 4, queue: "Account help", priority: "Normal", status: "Open", created_at: "not a date" },
  ];
  const q = helpDeskQueue(tickets, NOW, true);
  assert.strictEqual(q.open, 3);
  assert.strictEqual(q.overdue, 1);
  assert.strictEqual(q.deadlineUnknown, 1);
  assert.strictEqual(q.escalations[0].level, 3);
  assert.strictEqual(q.satisfaction.average, null);
  assert.ok(q.satisfaction.label.includes("Too few"));
  assert.strictEqual(helpDeskQueue([], NOW, true).satisfaction.average, null);
  assert.strictEqual(helpDeskQueue(tickets, NOW, false), null);
});

/* item 39 */
t("39 templates refuse secrets and unknown fields, delivery needs proof", () => {
  assert.deepStrictEqual(messageTemplateProblems("Biometrics", "Hello {name}, bring your ID for {service}. Reference {reference}."), []);
  assert.ok(messageTemplateProblems("Bad", "Your pickup code is 482913, come Friday please.").length > 0);
  assert.ok(messageTemplateProblems("Bad", "Hello {name}, your code is {otp} for today.").length > 0);
  assert.ok(messageTemplateProblems("Bad", "Hello {nickname}, your service is ready today.").length > 0);
  assert.strictEqual(deliveryProofState({}).state, "draft");
  assert.strictEqual(deliveryProofState({ sent_at: iso(NOW) }).state, "sent, no proof");
  assert.strictEqual(deliveryProofState({ sent_at: iso(NOW), provider_ref: "MSG-1" }).state, "sent, no proof");
  assert.strictEqual(deliveryProofState({ sent_at: iso(NOW - 3600000), delivered_at: iso(NOW), provider_ref: "MSG-1" }).state, "delivered");
  assert.strictEqual(deliveryProofState({ sent_at: iso(NOW), delivered_at: iso(NOW - 3600000), provider_ref: "MSG-1" }).state, "proof not trusted");
  assert.strictEqual(deliveryProofState({ failed_at: iso(NOW), provider_ref: "MSG-1" }).state, "failed");
  const s = messageCentreSummary([{ direction: "inbox" }, { direction: "sent", sent_at: iso(NOW) }], true);
  assert.deepStrictEqual([s.inbox, s.sent, s.delivered, s.noProof], [1, 1, 0, 1]);
});

/* item 40 */
t("40 automation validates rules and calculates due without sending", () => {
  const rule = { kind: "incomplete_reminder", enabled: true, delayHours: 48, channel: "in_app", templateBody: "Hello {name}, your application needs one more document.", maxReminders: 3 };
  assert.deepStrictEqual(automationRuleProblems(rule), []);
  assert.ok(automationRuleProblems({ ...rule, channel: "whatsapp" }).length > 0);
  assert.ok(automationRuleProblems({ ...rule, delayHours: 0 }).length > 0);
  assert.ok(automationRuleProblems({ kind: "bring_documents", delayHours: 24, channel: "sms", templateBody: "See you soon at the office." }).length > 0);
  const waiting = mkApp({ status: "More information needed", updated_at: iso(NOW - 72 * 3600000) });
  assert.strictEqual(automationDue(rule, waiting, NOW, { remindersSent: 0 }).due, true);
  assert.strictEqual(automationDue(rule, waiting, NOW, { remindersSent: 3 }).due, false);
  assert.strictEqual(automationDue({ ...rule, enabled: false }, waiting, NOW, {}).due, false);
  const apptRule = { kind: "appointment_reminder", enabled: true, delayHours: 24, channel: "sms", templateBody: "Hello {name}, your visit is tomorrow.", maxReminders: 2 };
  assert.strictEqual(automationDue(apptRule, mkApp({}), NOW, { appointmentAt: iso(NOW + 12 * 3600000), appointmentStatus: "Booked" }).due, true);
  assert.strictEqual(automationDue(apptRule, mkApp({}), NOW, { appointmentAt: iso(NOW - 3600000), appointmentStatus: "Booked" }).due, false);
});

/* items 41 and 42 */
const manyApps = [];
for (let i = 0; i < 12; i++) {
  manyApps.push(mkApp({
    id: i + 1, profile_id: 100 + i, reference: `PG-2026-001${String(i).padStart(2, "0")}`,
    status: i < 6 ? "Completed" : "In review at institution",
    rating: 4, created_at: iso(NOW - 10 * 86400000), updated_at: iso(NOW - 6 * 86400000),
  }));
}
manyApps.push(mkApp({ id: 99, reference: "PG-2026-00099", details: JSON.stringify([{ label: "County", value: "Lofa" }]) }));
t("41 public report suppresses small counts and carries no private data", () => {
  const r = publicReport(manyApps, [mkPay({})], true, NOW);
  assert.strictEqual(r.totalApplications, "13");
  assert.strictEqual(r.byCounty.find((c) => c.label === "Lofa").count, null);
  assert.ok(r.byCounty.find((c) => c.label === "Lofa").display.includes("hidden to protect privacy"));
  assert.strictEqual(r.confirmedRevenue, null);
  const json = JSON.stringify(r);
  assert.ok(!json.includes("Made Up Citizen"));
  assert.ok(!json.includes("PG-2026"));
  assert.strictEqual(publicReport(manyApps, [], false, NOW), null);
});
t("42 county board is name order, minimum sample, never ranked", () => {
  const board = countyCareBoard(manyApps, true);
  assert.deepStrictEqual(board.rows.map((r) => r.county), ["Bong", "Lofa"]);
  const bong = board.rows[0];
  assert.strictEqual(bong.eligible, true);
  assert.strictEqual(bong.completionShare, 50);
  assert.strictEqual(bong.ratingAverage, 4);
  assert.strictEqual(board.rows[1].eligible, false);
  assert.strictEqual(board.rows[1].completionShare, null);
  assert.ok(!("rank" in bong));
  assert.ok(board.note.includes("never ranked"));
});

/* item 43 */
t("43 fraud signals are review flags, never automatic punishment", () => {
  const apps = [
    mkApp({}),
    mkApp({ id: 2, reference: "PG-2026-00002" }),
    mkApp({ id: 3, profile_id: 77, reference: "PG-2026-00003", service_id: "passport", service_name: "Passport", document_ids: "[101]" }),
    mkApp({ id: 4, profile_id: 78, reference: "PG-2026-00004", status: "Completed", document_ids: "[]" }),
  ];
  const pays = [mkPay({}), mkPay({ id: 2, application_ref: "PG-2026-00002" })];
  const f = fraudReviewFlags(apps, pays, true);
  assert.strictEqual(f.autoAction, "none");
  assert.ok(f.flags.some((x) => x.kind === "possible duplicate application"));
  assert.ok(f.flags.some((x) => x.kind === "same document, different citizens"));
  assert.ok(f.flags.some((x) => x.kind === "finished without documents"));
  assert.ok(f.flags.some((x) => x.kind === "same transaction reference twice"));
  for (const flag of f.flags) assert.ok(flag.action.includes("No automatic punishment"));
  assert.ok(!JSON.stringify(f).includes("Made Up Citizen"));
  assert.strictEqual(fraudReviewFlags(apps, pays, false), null);
});

/* item 44 */
t("44 banners schedule, expire, and emergency needs typed confirmation", () => {
  const notice = { kind: "notice", title: "Office hours change", body: "The Bong office opens at nine this week.", startsAt: iso(NOW - 3600000), endsAt: iso(NOW + 86400000) };
  assert.strictEqual(bannerState(notice, NOW).state, "live");
  assert.strictEqual(bannerState({ ...notice, startsAt: iso(NOW + 3600000) }, NOW).state, "scheduled");
  assert.strictEqual(bannerState({ ...notice, endsAt: iso(NOW - 1000) }, NOW).state, "expired");
  assert.ok(bannerProblems({ kind: "closure", title: "Office closed", body: "The office is closed for repairs today." }).length > 0);
  const emergency = { kind: "emergency", title: "Flood warning", body: "Do not travel to the river office today.", startsAt: iso(NOW), endsAt: iso(NOW + 86400000) };
  assert.strictEqual(bannerState(emergency, NOW).state, "draft");
  assert.strictEqual(bannerState({ ...emergency, adminConfirmed: true, confirmWording: "EMERGENCY" }, NOW).state, "live");
  assert.ok(bannerProblems({ ...emergency, adminConfirmed: true, confirmWording: "EMERGENCY", endsAt: iso(NOW + 100 * 3600000) }).length > 0);
});

/* item 45 */
t("45 training gate needs lessons, passing test, recorded certification", () => {
  const good = { lessonsCompleted: 4, lessonsTotal: 4, testScore: 90, certifiedAt: iso(NOW - 86400000) };
  assert.strictEqual(trainingGate(good, NOW).canAccessLive, true);
  assert.strictEqual(trainingGate({ ...good, certifiedAt: "" }, NOW).canAccessLive, false);
  assert.strictEqual(trainingGate({ ...good, testScore: 79 }, NOW).state, "test not passed");
  assert.strictEqual(trainingGate({ ...good, lessonsCompleted: 2 }, NOW).canAccessLive, false);
  assert.strictEqual(trainingGate({ ...good, certifiedAt: iso(NOW - 400 * 86400000) }, NOW).state, "expired");
  assert.strictEqual(trainingGate({ ...good, guideVersion: "v1", currentGuideVersion: "v2" }, NOW).state, "refresher needed");
  assert.strictEqual(trainingGate(null, NOW).state, "not started");
});

/* FIX1: Rocky FLAG Relay 7380 blockers, execution probed with
   positive controls. Attachment 542 must never deploy. */
t("FIX1 release allowlist and fee fail closed", () => {
  const paid = mkApp({ billing_status: "Paid", amount_paid: 20 });
  for (const status of ["Rejected", "Cancelled", "Completed", "In review at institution", "Approved", "Something unknown", ""]) {
    assert.strictEqual(
      releaseReadiness(mkApp({ status, billing_status: "Paid" }), [mkPay({})], "automatic", { documentsChecked: true }).decision,
      "hold", status);
  }
  assert.strictEqual(releaseReadiness(paid, [mkPay({})], "automatic", { documentsChecked: true }).decision, "auto release");
  assert.strictEqual(releaseReadiness(mkApp({ status: "Pending PortaGov approval", billing_status: "Paid" }), [mkPay({})], "manual", { documentsChecked: true }).decision, "ready for manual release");
  const noFee = mkApp({ billing_status: "Paid" }); delete noFee.total_due;
  assert.strictEqual(releaseReadiness(noFee, [mkPay({ amount: 0 })], "automatic", { documentsChecked: true }).decision, "hold");
  assert.strictEqual(releaseReadiness(mkApp({ total_due: -100 }), [mkPay({ amount: 120 })], "automatic", { documentsChecked: true }).decision, "hold");
  assert.strictEqual(releaseReadiness(paid, [mkPay({ amount: -100 }), mkPay({ id: 2, amount: 120, transaction_ref: "TXN-2" })], "automatic", { documentsChecked: true }).decision, "hold");
  assert.strictEqual(releaseReadiness(paid, [mkPay({ amount: 0 })], "automatic", { documentsChecked: true }).decision, "hold");
  assert.strictEqual(releaseReadiness(mkApp({ total_due: 0 }), [], "manual", { documentsChecked: true }).decision, "ready for manual release");
});

t("FIX1 template secret guard and exact brace fields", () => {
  for (const body of [
    "Hello {name}, pickup code 482913, come Friday please.",
    "Hello {name}, pickup code 482 913, come Friday please.",
    "Hello {name}, Password 482913 for your visit today.",
    "Hello {name}, OTP 482913 for your visit today.",
    "Hello {name}, code is 482913 for your visit today.",
    "Hello {name123}, your service is ready today please.",
    "Hello {pickup-code}, your service is ready today.",
    "Hello {name}, your service is ready today {",
  ]) {
    assert.ok(messageTemplateProblems("Visit", body).length > 0, body);
  }
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, bring your ID and your pickup code when you come for {service}."), []);
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, your {service} at {institution} is ready. Reference {reference}."), []);
});

t("FIX1 delivery proof needs the full ordered chain", () => {
  assert.strictEqual(deliveryProofState({ read_at: iso(NOW), provider_ref: "MSG-1" }).state, "proof not trusted");
  assert.strictEqual(deliveryProofState({ delivered_at: iso(NOW), provider_ref: "MSG-1" }).state, "proof not trusted");
  assert.strictEqual(deliveryProofState({ sent_at: iso(NOW - 7200000), read_at: iso(NOW), provider_ref: "MSG-1" }).state, "proof not trusted");
  assert.strictEqual(deliveryProofState({ sent_at: iso(NOW - 7200000), delivered_at: iso(NOW - 3600000), read_at: iso(NOW), provider_ref: "MSG-1" }).state, "read");
  assert.strictEqual(deliveryProofState({ sent_at: iso(NOW - 3600000), delivered_at: iso(NOW), provider_ref: "MSG-1" }).state, "delivered");
});

t("FIX1 emergency banner cap needs a start and runs from now", () => {
  const noStart = { kind: "emergency", title: "Flood warning", body: "Do not travel to the river office today.", endsAt: iso(NOW + 30 * 86400000), adminConfirmed: true, confirmWording: "EMERGENCY" };
  assert.strictEqual(bannerState(noStart, NOW).state, "draft");
  assert.ok(bannerProblems(noStart).length > 0);
  const longFromNow = { ...noStart, startsAt: iso(NOW - 10 * 86400000), endsAt: iso(NOW + 30 * 86400000) };
  assert.strictEqual(bannerState(longFromNow, NOW).state, "draft");
  const okEmergency = { ...noStart, startsAt: iso(NOW), endsAt: iso(NOW + 86400000) };
  assert.strictEqual(bannerState(okEmergency, NOW).state, "live");
});

t("FIX1 training gate refuses future certification and a fake pass mark", () => {
  const good = { lessonsCompleted: 4, lessonsTotal: 4, testScore: 90, certifiedAt: iso(NOW - 86400000) };
  assert.strictEqual(trainingGate(good, NOW).canAccessLive, true);
  assert.strictEqual(trainingGate({ ...good, certifiedAt: iso(NOW + 365 * 86400000) }, NOW).canAccessLive, false);
  assert.strictEqual(trainingGate({ ...good, testScore: 1, passMark: 0 }, NOW).canAccessLive, false);
  assert.strictEqual(trainingGate({ ...good, passMark: 101 }, NOW).canAccessLive, false);
  assert.strictEqual(trainingGate({ ...good, expiresAt: iso(NOW - 2 * 86400000) }, NOW).canAccessLive, false);
  assert.strictEqual(trainingGate({ ...good, expiresAt: "not a date" }, NOW).canAccessLive, false);
  assert.strictEqual(trainingGate({ ...good, passMark: 50, testScore: 50 }, NOW).canAccessLive, true);
});

t("FIX1 privacy suppression hides revenue, small totals and small averages in the data", () => {
  const one = publicReport([mkApp({})], [mkPay({ amount: 777 })], true, NOW);
  assert.strictEqual(one.confirmedRevenue, null);
  assert.ok(!JSON.stringify(one).includes("777"));
  const fivePays = [1, 2, 3, 4, 5].map((i) => mkPay({ id: i, transaction_ref: `TXN-${i}`, amount: 20 }));
  assert.strictEqual(publicReport(manyApps, fivePays, true, NOW).confirmedRevenue, 100);
  const board = countyCareBoard(manyApps, true);
  assert.strictEqual(board.rows[1].total, null);
  assert.strictEqual(board.rows[1].completed, null);
  assert.strictEqual(board.rows[0].total, 12);
  assert.strictEqual(board.excluded, null);
  const q = helpDeskQueue([{ id: 1, queue: "Account help", priority: "Low", status: "Resolved", created_at: iso(NOW - 3600000), satisfaction: 1 }], NOW, true);
  assert.strictEqual(q.satisfaction.average, null);
  const fiveScores = [1, 2, 3, 4, 5].map((i) => ({ id: i, queue: "Account help", priority: "Low", status: "Resolved", created_at: iso(NOW - 3600000), satisfaction: 4 }));
  assert.strictEqual(helpDeskQueue(fiveScores, NOW, true).satisfaction.average, 4);
});

t("FIX1 automation cap fails closed on a non finite counter", () => {
  const rule = { kind: "incomplete_reminder", enabled: true, delayHours: 48, channel: "in_app", templateBody: "Hello {name}, your application needs one more document.", maxReminders: 3 };
  const waiting = mkApp({ status: "More information needed", updated_at: iso(NOW - 72 * 3600000) });
  assert.strictEqual(automationDue(rule, waiting, NOW, { remindersSent: NaN }).due, false);
  assert.strictEqual(automationDue(rule, waiting, NOW, { remindersSent: -1 }).due, false);
  assert.strictEqual(automationDue(rule, waiting, NaN, { remindersSent: 0 }).due, false);
  assert.strictEqual(automationDue(rule, waiting, NOW, { remindersSent: 0 }).due, true);
});

/* FIX2: Rocky FLAG Relay 7409 blockers, execution probed with
   positive controls. Attachments 542 and 550 must never deploy. */
t("FIX2 template secret guard crosses intervening words and bare values", () => {
  for (const body of [
    "Hello {name}, your pickup code for you is 482913, come Friday.",
    "Hello {name}, your PIN for today is 482913, come Friday.",
    "Hello {name}, Password sunshine please keep it safe.",
    "Hello {name}, your password is sunshine, keep it safe.",
    "Hello {name}, your code to use is 482913 today please.",
    "Hello {name}, your pickup code for you 482913, come Friday.",
  ]) {
    assert.ok(messageTemplateProblems("Visit", body).length > 0, body);
  }
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, bring your ID and your pickup code when you come for {service}."), []);
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, a password is needed when you sign in at the office."), []);
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, use the password reset link if you forgot it."), []);
});

t("FIX2 training gate fails closed on a non finite current time", () => {
  const good = { lessonsCompleted: 4, lessonsTotal: 4, testScore: 90, certifiedAt: iso(NOW - 86400000) };
  assert.strictEqual(trainingGate(good, NOW).canAccessLive, true);
  assert.strictEqual(trainingGate(good, NaN).canAccessLive, false);
  assert.notStrictEqual(trainingGate(good, NaN).state, "certified");
  assert.strictEqual(trainingGate({ ...good, certifiedAt: iso(NOW + 365 * 86400000) }, NaN).canAccessLive, false);
  assert.strictEqual(trainingGate(good, Infinity).canAccessLive, false);
});

t("FIX2 every banner kind needs an end, cap runs from now", () => {
  const notice = { kind: "notice", title: "Office hours change", body: "The Bong office opens at nine this week." };
  assert.strictEqual(bannerState(notice, NOW).state, "draft");
  assert.ok(bannerProblems(notice).length > 0);
  assert.strictEqual(bannerState({ ...notice, endsAt: iso(NOW + 86400000) }, NOW).state, "live");
  assert.strictEqual(bannerState({ ...notice, endsAt: iso(NOW + 100 * 86400000) }, NOW).state, "draft");
  assert.strictEqual(bannerState({ ...notice, endsAt: iso(NOW + 86400000) }, NaN).state, "draft");
  const closure = { kind: "closure", title: "Office closed", body: "The office is closed for repairs today.", endsAt: iso(NOW + 86400000) };
  assert.strictEqual(bannerState(closure, NOW).state, "live");
});

/* FIX3: Rocky FLAG Relay 7414. Attachment 551 must never deploy. */
t("FIX3 template secret guard crosses a named intervening phrase", () => {
  for (const body of [
    "Hello {name}, your password for the portal is sunshine today.",
    "Hello {name}, your password, for the portal, is sunshine today.",
    "Hello {name}, your password for the portal is sunshine, today.",
    "Hello {name}, your password for the portal: sunshine today.",
    "Hello {name}, your pickup code for the county office is 482913.",
    "Hello {name}, your PIN for the embassy desk was 482913.",
  ]) {
    assert.ok(messageTemplateProblems("Visit", body).length > 0, body);
  }
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, bring your ID and your pickup code when you come for {service}."), []);
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, a password is needed when you sign in at the office."), []);
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, use the password reset link if you forgot it."), []);
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, your password for the portal is ready to change at the office."), []);
  assert.deepStrictEqual(messageTemplateProblems("Visit", "Hello {name}, your pickup code for {service} is valid today."), []);
});

console.log(`\n${n} tests passed`);
