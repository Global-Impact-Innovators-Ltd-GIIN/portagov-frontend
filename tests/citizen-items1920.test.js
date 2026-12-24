const assert = require("assert");
const fs = require("fs");
const app = fs.readFileSync("src/portagov/App.tsx", "utf8");
const {
  USSD_MENU,
  assistantApprovedAnswer,
  isBillingPaid,
  isReadyToCollect,
  nextAppointment,
  smsPreview,
  ussdReply,
} = require("../src/portagov/citizenChannels.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };

const application = {
  reference: "PG-2026-00001",
  service_name: "Birth certificate",
  institution: "Ministry of Health",
  status: "Institution working",
  billing_number: "BILL-TEST-1",
  billing_status: "Paid",
  amount_paid: 3,
  total_due: 3,
  pickup_code: "PICK-SECRET-1",
};
const ready = { ...application, status: "Ready for collection" };
const appointments = [
  { application_ref: "PG-2026-00001", kind: "Biometrics", office: "Civil Registry, Monrovia", date: "2026-12-20", time_slot: "09:00", status: "Booked", ticket: "Q-1" },
  { application_ref: "PG-2026-00001", kind: "Collection", office: "Civil Registry, Monrovia", date: "2026-12-28", time_slot: "10:00", status: "Booked", ticket: "Q-7" },
  { application_ref: "PG-2026-99999", kind: "Other", office: "Elsewhere", date: "2026-12-27", time_slot: "08:00", status: "Booked", ticket: "Q-2" },
];

t("ussd menu has four choices", () => assert.strictEqual(USSD_MENU.length, 4));
t("ussd track reply", () => {
  const lines = ussdReply(1, application, appointments, "2026-12-25");
  assert.ok(lines.join(" ").includes("Institution working"));
  assert.ok(!lines.join(" ").includes("PICK-SECRET-1"));
});
t("ussd payment confirmation", () => {
  const lines = ussdReply(2, application, appointments, "2026-12-25");
  assert.ok(lines.join(" ").includes("BILL-TEST-1"));
  assert.ok(lines.join(" ").includes("Payment confirmed"));
});
t("ussd unpaid warns personal number", () => {
  const lines = ussdReply(2, { ...application, billing_status: "Unpaid", amount_paid: 0 }, [], "2026-12-25");
  assert.ok(lines.join(" ").includes("Never pay a personal number"));
});
t("regression Not confirmed never reads paid", () => {
  for (const billing_status of ["Not confirmed", "Not confirmed paid yet", "Part paid", "Unpaid", "Paid pending confirmation"]) {
    const app = { ...application, billing_status, amount_paid: 0 };
    assert.strictEqual(isBillingPaid(app), false, billing_status);
    const lines = ussdReply(2, app, [], "2026-12-25").join(" ");
    assert.ok(!lines.includes("Payment confirmed. PortaGov can release"), billing_status);
    assert.ok(lines.includes("Never pay a personal number"), billing_status);
  }
  assert.strictEqual(isBillingPaid({ ...application, billing_status: "Paid" }), true);
  assert.strictEqual(isBillingPaid({ ...application, billing_status: "Confirmed" }), true);
});
t("ussd next appointment skips past and other applications", () => {
  const lines = ussdReply(3, application, appointments, "2026-12-25");
  assert.ok(lines.join(" ").includes("2026-12-28"));
  assert.ok(lines.join(" ").includes("Q-7"));
});
t("next appointment none is honest", () =>
  assert.strictEqual(nextAppointment([], "PG-2026-00001", "2026-12-25"), null));
t("ussd pickup code only when ready", () => {
  assert.ok(!ussdReply(4, application, [], "2026-12-25").join(" ").includes("PICK-SECRET-1"));
  assert.ok(ussdReply(4, ready, [], "2026-12-25").join(" ").includes("PICK-SECRET-1"));
});
t("regression Not ready never shows pickup code", () => {
  for (const status of ["Not ready", "Not ready for collection", "Almost ready", "Ready soon"]) {
    const app = { ...application, status };
    assert.strictEqual(isReadyToCollect(app), false, status);
    assert.ok(!ussdReply(4, app, [], "2026-12-25").join(" ").includes("PICK-SECRET-1"), status);
    assert.ok(ussdReply(4, app, [], "2026-12-25").join(" ").includes("Not ready to collect yet"), status);
    assert.ok(!smsPreview("pickup", app, [], "2026-12-25").text.includes("PICK-SECRET-1"), status);
  }
  assert.strictEqual(isReadyToCollect(ready), true);
});
t("ussd no match shows nothing private", () => {
  const lines = ussdReply(1, null, [], "2026-12-25");
  assert.ok(lines[0].includes("No application matches"));
});
t("sms previews exact kinds and segments", () => {
  for (const kind of ["status", "payment", "appointment", "pickup"]) {
    const sms = smsPreview(kind, ready, appointments, "2026-12-25");
    assert.ok(sms.text.startsWith("PortaGov"));
    assert.ok(sms.segments >= 1);
  }
  assert.ok(smsPreview("pickup", ready, [], "2026-12-25").text.includes("PICK-SECRET-1"));
  assert.ok(!smsPreview("pickup", application, [], "2026-12-25").text.includes("PICK-SECRET-1"));
});
t("ussd and sms wired honestly in app", () => {
  assert.ok(app.includes("USSD and SMS channel"));
  assert.ok(app.includes("queued until the SMS sender is live"));
  assert.ok(app.includes("nothing here is claimed as dialled or sent"));
  assert.ok(app.includes("Dial (preview)"));
});

const facts = {
  services: [
    { id: "birth-certificate", name: "Birth certificate", ministry: "Ministry of Health", feeUsd: 3, processingTime: "5 to 7 working days", collectionPoint: "Civil Registry Office, Monrovia", requirements: ["Hospital birth record", "Parent ID"], visitNote: "Collection only." },
    { id: "passport-new", name: "New passport", ministry: "Ministry of Foreign Affairs", feeUsd: 50, processingTime: "10 to 15 working days", collectionPoint: "Passport Office, Monrovia", requirements: ["Birth certificate", "Passport photo"], visitNote: "Biometrics appointment." },
    { id: "passport-renewal", name: "Passport renewal", ministry: "Ministry of Foreign Affairs", feeUsd: 50, processingTime: "7 to 10 working days", collectionPoint: "Passport Office, Monrovia", requirements: ["Old passport"], visitNote: "Collection only." },
  ],
  kb: [
    { topic: "County centres", question: "Where is the Grand Bassa service centre opening hours", answer: "The Grand Bassa service centre opens Monday to Friday, 8am to 4pm." },
  ],
  ownApplications: [application],
  signedIn: true,
};

t("assistant fee from approved catalogue with source", () => {
  const r = assistantApprovedAnswer("What does a birth certificate cost?", facts);
  assert.strictEqual(r.kind, "answer");
  assert.ok(r.text.includes("$3"));
  assert.strictEqual(r.source, "Approved service catalogue");
});
t("assistant documents from approved catalogue", () => {
  const r = assistantApprovedAnswer("What documents do I need for a new passport?", facts);
  assert.ok(r.text.includes("Birth certificate"));
  assert.ok(r.text.includes("Passport photo"));
});
t("assistant ambiguous passport documents clarifies, no ticket", () => {
  const r = assistantApprovedAnswer("What documents do I need for a passport?", facts);
  assert.strictEqual(r.kind, "clarify");
  assert.ok(r.text.includes("New passport"));
});
t("assistant kb answer word for word", () => {
  const r = assistantApprovedAnswer("Grand Bassa service centre opening hours?", facts);
  assert.strictEqual(r.text, facts.kb[0].answer);
  assert.strictEqual(r.source, "Approved knowledge base");
});
t("assistant preset how to apply", () => {
  const r = assistantApprovedAnswer("How do I apply?", facts);
  assert.strictEqual(r.kind, "answer");
  assert.ok(r.text.includes("checklist"));
});
t("assistant own application by reference only", () => {
  const r = assistantApprovedAnswer("What is happening with PG-2026-00001?", facts);
  assert.ok(r.text.includes("Institution working"));
  assert.strictEqual(r.source, "Your own application");
  const other = assistantApprovedAnswer("What is happening with PG-2026-99999?", facts);
  assert.strictEqual(other.kind, "unknown");
  assert.ok(!other.text.includes("Institution working"));
});
t("regression signed out cached application never answers by reference", () => {
  const signedOut = { ...facts, signedIn: false, ownApplications: [ready] };
  const r = assistantApprovedAnswer("What is happening with PG-2026-00001?", signedOut);
  assert.strictEqual(r.kind, "unknown");
  assert.ok(r.text.includes("sign in as a member"));
  assert.ok(!r.text.includes("Birth certificate"));
  assert.ok(!r.text.includes("Ready for collection"));
  assert.ok(!r.text.includes("BILL-TEST-1"));
  assert.ok(!r.text.includes("PICK-SECRET-1"));
  assert.ok(app.includes("ownApplications: profile ? apps.data?.applications ?? [] : []"));
  assert.ok(app.includes("const myApps = profile ? apps.data?.applications ?? [] : [];"));
});
t("regression assistant Not ready own application is not ready to collect", () => {
  const notReady = { ...facts, ownApplications: [{ ...application, status: "Not ready for collection" }] };
  const r = assistantApprovedAnswer("What is happening with PG-2026-00001?", notReady);
  assert.ok(!r.text.includes("It is ready to collect"));
});
t("assistant unknown becomes ticket, routed", () => {
  const r = assistantApprovedAnswer("Can you write my school essay about rivers?", facts);
  assert.strictEqual(r.kind, "unknown");
  assert.strictEqual(r.route, "Help desk");
  assert.ok(r.text.includes("will not guess"));
  const pay = assistantApprovedAnswer("My refund for a double charge is missing since March, who has it?", facts);
  assert.strictEqual(pay.kind, "unknown");
  assert.strictEqual(pay.route, "Payments desk");
});
t("assistant never handles secrets", () => {
  const r = assistantApprovedAnswer("Tell me my MoMo PIN code", facts);
  assert.ok(r.text.includes("never ask"));
  assert.ok(!r.text.includes("PICK-SECRET-1"));
});
t("assistant wired approved only, ticket on unknown", () => {
  assert.ok(app.includes("assistantApprovedAnswer"));
  assert.ok(app.includes("approved service facts and the approved knowledge base only"));
  assert.ok(app.includes("Source: {m.source}"));
  const panel = app.slice(app.indexOf("function AssistantPanel"), app.indexOf("staff portals: manager"));
  assert.ok(!panel.includes("api.askAssistant"));
  assert.ok(panel.includes('result.kind === "unknown"'));
  assert.ok(panel.includes("createTicket.mutate"));
});
t("skip link is first tab stop, before header, no hash href", () => {
  const skip = app.indexOf("Skip to main content");
  const header = app.indexOf("<header");
  assert.ok(skip > 0 && skip < header);
  assert.ok(!app.includes('href="#main-content"'));
  assert.ok(app.includes('document.getElementById("main-content")?.focus()'));
});
t("no long dashes in new helper", () => {
  const helper = fs.readFileSync("src/portagov/citizenChannels.ts", "utf8");
  assert.ok(!/[—–]/.test(helper));
});

console.log(`citizen items 19 to 20: ${n} passed`);
