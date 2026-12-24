const assert = require("assert");
const fs = require("fs");
const app = fs.readFileSync("src/portagov/App.tsx", "utf8");
const {
  TRACKING_STAGES,
  trackingStageIndex,
  needsCitizenAction,
  publicStatusMessage,
  messageSender,
  inboxMessageMatches,
  complaintDeadline,
  complaintEscalation,
} = require("../src/portagov/citizenTracking.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };

t("six stages in order", () =>
  assert.deepStrictEqual(
    TRACKING_STAGES.map((s) => s.label),
    ["Received", "Checking", "Released", "Institution working", "Ready to collect", "Collected"],
  ));
t("submitted is received", () => assert.strictEqual(trackingStageIndex("Submitted to PortaGov"), 0));
t("checking covers review and payment", () => {
  assert.strictEqual(trackingStageIndex("Under review by PortaGov"), 1);
  assert.strictEqual(trackingStageIndex("Payment confirmed"), 1);
});
t("released covers institution receipt", () => {
  assert.strictEqual(trackingStageIndex("Released to institution"), 2);
  assert.strictEqual(trackingStageIndex("Received by institution"), 2);
});
t("institution working covers review and appointment", () => {
  assert.strictEqual(trackingStageIndex("In review at institution"), 3);
  assert.strictEqual(trackingStageIndex("Appointment set"), 3);
});
t("ready and collected", () => {
  assert.strictEqual(trackingStageIndex("Ready for collection"), 4);
  assert.strictEqual(trackingStageIndex("Completed"), 5);
});
t("more information is attention not a stage", () => {
  assert.strictEqual(trackingStageIndex("More information needed"), null);
  assert.strictEqual(needsCitizenAction("More information needed"), true);
  assert.strictEqual(needsCitizenAction("Completed"), false);
});
t("unknown status guesses no stage", () =>
  assert.strictEqual(trackingStageIndex("Something else"), null));
t("public message is fixed wording per status", () => {
  assert.ok(publicStatusMessage("Ready for collection").includes("pickup code"));
  assert.ok(publicStatusMessage("More information needed").includes("open the full application"));
  assert.ok(publicStatusMessage("???").includes("PortaGov account"));
});
t("stage and public copy carry no dashes", () => {
  const copy = TRACKING_STAGES.map((s) => s.label + s.meaning).join(" ") +
    ["Submitted to PortaGov", "Completed", "More information needed"].map(publicStatusMessage).join(" ");
  assert.ok(!/[-\u2010-\u2015]/.test(copy), copy);
});

t("institution sender named", () => {
  const s = messageSender("Direct from Ministry of Foreign Affairs");
  assert.strictEqual(s.who, "Institution");
  assert.strictEqual(s.label, "Ministry of Foreign Affairs");
});
t("citizen sender is you", () =>
  assert.strictEqual(messageSender("Citizen to Ministry of Foreign Affairs").who, "You"));
t("everything else is PortaGov", () => {
  assert.strictEqual(messageSender("Payment confirmed").who, "PortaGov");
  assert.strictEqual(messageSender("Complaint answer").label, "PortaGov");
  assert.strictEqual(messageSender("").who, "PortaGov");
});
const msg = { kind: "Direct from Ministry of Foreign Affairs", body: "Come on Tuesday" };
t("inbox search by tracking number", () =>
  assert.ok(inboxMessageMatches(msg, "PG-2026-00042", "pg-2026-00042", "All")));
t("inbox search by words and sender", () => {
  assert.ok(inboxMessageMatches(msg, "PG-2026-00042", "tuesday", "All"));
  assert.ok(inboxMessageMatches(msg, "PG-2026-00042", "foreign", "All"));
  assert.strictEqual(inboxMessageMatches(msg, "PG-2026-00042", "zzz", "All"), false);
});
t("inbox filter by sender", () => {
  assert.ok(inboxMessageMatches(msg, "PG-1", "", "Institution"));
  assert.strictEqual(inboxMessageMatches(msg, "PG-1", "", "PortaGov"), false);
  assert.ok(inboxMessageMatches(msg, "PG-1", "", "All"));
});

t("deadline five working days skips weekend", () => {
  // Filed Thursday 2026-12-24. Working days: 25, 28, 29, 30, 31 Dec.
  assert.strictEqual(complaintDeadline("2026-12-24T10:00:00Z"), "2026-12-31");
  // Filed Friday 2026-12-25. Working days: 28, 29, 30, 31 Dec, 1 Jan.
  assert.strictEqual(complaintDeadline("2026-12-25T10:00:00Z"), "2027-01-01");
});
t("deadline bad date null", () => assert.strictEqual(complaintDeadline("nope"), null));
t("escalation waiting inside time", () => {
  const e = complaintEscalation("2026-12-24T10:00:00Z", "Open", "2026-12-28");
  assert.strictEqual(e.level, "waiting");
  assert.strictEqual(e.deadline, "2026-12-31");
});
t("escalation due on deadline day", () =>
  assert.strictEqual(
    complaintEscalation("2026-12-24T10:00:00Z", "Under review by PortaGov", "2026-12-31").level,
    "due soon",
  ));
t("escalation overdue past deadline", () => {
  const e = complaintEscalation("2026-12-24T10:00:00Z", "Open", "2027-01-04");
  assert.strictEqual(e.level, "overdue");
  assert.ok(e.label.includes("escalated"));
});
t("resolved is answered even when late", () =>
  assert.strictEqual(
    complaintEscalation("2026-12-01T10:00:00Z", "Resolved", "2027-02-01").level,
    "answered",
  ));

t("tracking centre wired with journey and public message", () =>
  assert.ok(
    app.includes("Tracking centre") &&
    app.includes("TrackingJourney") &&
    app.includes("publicStatusMessage(app.status)"),
  ));
t("tracking centre shows no raw officer note", () => {
  const start = app.indexOf("function TrackPage");
  const end = app.indexOf("/* ---------- institution portal", start);
  assert.ok(start > 0 && end > start);
  assert.ok(!app.slice(start, end).includes("status_note"));
});
t("secure inbox wired with sender and search", () =>
  assert.ok(
    app.includes("Secure inbox") &&
    app.includes("inboxMessageMatches(") &&
    app.includes("messageSender(m.kind)"),
  ));
t("complaint deadline and escalation wired", () =>
  assert.ok(
    app.includes("complaintEscalation(") && app.includes("c.created_at,") &&
    app.includes("five working days") &&
    app.includes("same tracking number"),
  ));
console.log(n + " passed");
