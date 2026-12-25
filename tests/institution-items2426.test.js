const assert = require("assert");
const fs = require("fs");
const app = fs.readFileSync("src/portagov/App.tsx", "utf8").replace(/\r\n/g, "\n");
const {
  canBookDiarySlot,
  citizenFeeHistory,
  currentFeeUsd,
  decideFeeChange,
  diaryConfigProblems,
  diaryDay,
  emptyStudioDraft,
  officeKind,
  parseDiaryConfigs,
  parseFeeEntries,
  parseStudioDrafts,
  proposeFeeChange,
  runSandboxTest,
  reviseStudioDraft,
  studioPreviewLines,
  studioProblems,
  studioReadiness,
  studioTransition,
} = require("../src/portagov/institutionStudio.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };

const TODAY = "2026-12-25";
const built = {
  ...emptyStudioDraft("Ministry of Health", "Officer One"),
  id: "studio-test-1",
  name: "Community clinic card",
  blurb: "A card that keeps your clinic visits in one place.",
  feeUsd: 2,
  processingTime: "2 to 3 working days",
  requirements: ["Birth certificate or national ID"],
  formFields: [{ label: "Clinic name", kind: "text" }],
};

/* item 24: service studio */
t("studio validation needs name fee documents and form", () => {
  assert.deepStrictEqual(studioProblems(built), []);
  const empty = emptyStudioDraft("Ministry of Health", "Officer One");
  assert.ok(studioProblems(empty).length >= 4);
  const dup = { ...built, formFields: [{ label: "Clinic name", kind: "text" }, { label: "clinic name", kind: "text" }] };
  assert.ok(studioProblems(dup).some((p) => p.includes("repeated")));
  assert.ok(studioProblems({ ...built, feeUsd: 2.5 }).some((p) => p.includes("whole number")));
  assert.ok(studioProblems({ ...built, feeUsd: -1 }).length > 0);
});
t("studio preview and sandbox come before approval request", () => {
  assert.strictEqual(studioTransition(built, "sandbox").ok, false);
  assert.strictEqual(studioTransition(built, "requestApproval").ok, false);
  const previewed = studioTransition(built, "preview", { previewConfirmed: true }).draft;
  assert.strictEqual(previewed.previewed, true);
  assert.strictEqual(previewed.status, "Sandbox preview");
  assert.strictEqual(studioTransition(previewed, "requestApproval").ok, false);
  const tested = studioTransition(previewed, "sandbox", { sandboxAnswers: { "Clinic name": "Made up clinic" } }).draft;
  assert.strictEqual(tested.sandboxTested, true);
  const asked = studioTransition(tested, "requestApproval");
  assert.strictEqual(asked.ok, true);
  assert.strictEqual(asked.draft.status, "Pending PortaGov approval");
});
t("guard publish without PortaGov approval is blocked", () => {
  const previewed = studioTransition(built, "preview", { previewConfirmed: true }).draft;
  const tested = studioTransition(previewed, "sandbox", { sandboxAnswers: { "Clinic name": "Made up clinic" } }).draft;
  const blocked = studioTransition(tested, "publish", { todayIso: TODAY });
  assert.strictEqual(blocked.ok, false);
  assert.ok(blocked.message.includes("PortaGov approval is required"));
  assert.notStrictEqual(blocked.draft.status, "Published in studio record");
  const asked = studioTransition(tested, "requestApproval").draft;
  assert.strictEqual(studioTransition(asked, "publish", { todayIso: TODAY }).ok, false);
});
t("studio approval needs a named different approver, then publish works", () => {
  const asked = studioTransition(
    studioTransition(studioTransition(built, "preview", { previewConfirmed: true }).draft, "sandbox", { sandboxAnswers: { "Clinic name": "Made up clinic" } }).draft,
    "requestApproval",
  ).draft;
  assert.strictEqual(studioTransition(asked, "approve", { actor: "", todayIso: TODAY }).ok, false);
  const self = studioTransition(asked, "approve", { actor: "officer one", todayIso: TODAY });
  assert.strictEqual(self.ok, false);
  assert.ok(self.message.includes("different person"));
  const approved = studioTransition(asked, "approve", { actor: "PortaGov Approver", todayIso: TODAY, attested: true });
  assert.strictEqual(approved.ok, true);
  assert.strictEqual(approved.draft.status, "Approval recorded on this device");
  const published = studioTransition(approved.draft, "publish", { todayIso: TODAY });
  assert.strictEqual(published.ok, true);
  assert.strictEqual(published.draft.status, "Published in studio record");
  assert.ok(published.message.includes("Citizens do not see it until PortaGov puts it live"));
});
t("studio edit after approval clears approval and blocks publish", () => {
  const asked = studioTransition(
    studioTransition(studioTransition(built, "preview", { previewConfirmed: true }).draft, "sandbox", { sandboxAnswers: { "Clinic name": "Made up clinic" } }).draft,
    "requestApproval",
  ).draft;
  const approved = studioTransition(asked, "approve", { actor: "PortaGov Approver", todayIso: TODAY, attested: true }).draft;
  const edited = reviseStudioDraft(approved, { feeUsd: 5 });
  assert.strictEqual(edited.status, "Draft");
  assert.strictEqual(edited.approvedBy, "");
  assert.strictEqual(edited.previewed, false);
  assert.strictEqual(studioTransition(edited, "publish", { todayIso: TODAY }).ok, false);
  const untouched = reviseStudioDraft(approved, { feeUsd: approved.feeUsd });
  assert.strictEqual(untouched.status, "Approval recorded on this device");
});
t("studio return for changes needs a reason and clears approval", () => {
  const asked = studioTransition(
    studioTransition(studioTransition(built, "preview", { previewConfirmed: true }).draft, "sandbox", { sandboxAnswers: { "Clinic name": "Made up clinic" } }).draft,
    "requestApproval",
  ).draft;
  assert.strictEqual(studioTransition(asked, "returnForChanges", { note: "no" }).ok, false);
  const returned = studioTransition(asked, "returnForChanges", { note: "The fee needs a written reason.", attested: true });
  assert.strictEqual(returned.ok, true);
  assert.strictEqual(returned.draft.status, "Returned for changes");
  assert.strictEqual(returned.draft.approvedBy, "");
});
t("studio preview lines are labelled not live and readiness is honest", () => {
  const lines = studioPreviewLines(built).join(" ");
  assert.ok(lines.includes("Preview only, not live"));
  assert.ok(lines.includes("Fee: $2"));
  const steps = studioReadiness(built);
  assert.strictEqual(steps[0].ok, true);
  assert.strictEqual(steps[3].ok, false);
  assert.ok(steps[3].detail.includes("Publishing is blocked"));
});
t("studio storage claiming approval without approver is pulled back", () => {
  const raw = JSON.stringify([{ ...built, status: "Published in studio record", previewed: true, sandboxTested: true }]);
  const parsed = parseStudioDrafts(raw);
  assert.strictEqual(parsed[0].status, "Pending PortaGov approval");
  assert.strictEqual(parsed[0].publishedAt, "");
  assert.deepStrictEqual(parseStudioDrafts("not json"), []);
  assert.deepStrictEqual(parseStudioDrafts(null), []);
});
t("service studio wired in institution desk with honest local wording", () => {
  assert.ok(app.includes("Institution service studio"));
  assert.ok(app.includes("Build services, fees, documents and forms"));
  assert.ok(app.includes("studioTransition("));
  assert.ok(app.includes("kept on this device only"));
  assert.ok(app.includes("Publish after PortaGov approval"));
});

/* item 25: fee and price history */
const proposal = proposeFeeChange({
  id: "fee-test-1",
  serviceId: "birth-certificate",
  serviceName: "Birth certificate",
  institution: "Ministry of Health",
  feeUsd: 5,
  currentFeeUsd: 3,
  effectiveDate: "2027-01-15",
  reason: "Printing and registry costs have risen this year.",
  proposedBy: "Officer One",
  todayIso: TODAY,
});
t("fee proposal starts pending with date reason and previous fee", () => {
  assert.strictEqual(proposal.ok, true);
  assert.strictEqual(proposal.entry.status, "Pending PortaGov approval");
  assert.strictEqual(proposal.entry.previousFeeUsd, 3);
  assert.strictEqual(proposal.entry.recordedAt, TODAY);
  assert.strictEqual(proposal.entry.approvedBy, "");
});
t("fee proposal validation same fee past date short reason bad fee", () => {
  const base = {
    id: "x", serviceId: "birth-certificate", serviceName: "Birth certificate",
    institution: "Ministry of Health", feeUsd: 5, currentFeeUsd: 3,
    effectiveDate: "2027-01-15", reason: "Printing costs have risen this year.",
    proposedBy: "Officer One", todayIso: TODAY,
  };
  assert.strictEqual(proposeFeeChange({ ...base, feeUsd: 3 }).ok, false);
  assert.strictEqual(proposeFeeChange({ ...base, effectiveDate: "2026-12-01" }).ok, false);
  assert.strictEqual(proposeFeeChange({ ...base, reason: "costs" }).ok, false);
  assert.strictEqual(proposeFeeChange({ ...base, feeUsd: 4.5 }).ok, false);
  assert.strictEqual(proposeFeeChange({ ...base, effectiveDate: "2027-02-30" }).ok, false);
});
t("guard unapproved fee change is never the current fee", () => {
  assert.strictEqual(currentFeeUsd([proposal.entry], "Ministry of Health", "birth-certificate", 3, TODAY), 3);
  assert.strictEqual(currentFeeUsd([proposal.entry], "Ministry of Health", "birth-certificate", 3, "2027-02-01"), 3);
  const lines = citizenFeeHistory([proposal.entry], "Ministry of Health", "birth-certificate", "Birth certificate", 3, TODAY);
  assert.strictEqual(lines[0].label, "You pay $3 today");
  assert.ok(lines.some((l) => l.label.includes("waiting for PortaGov approval")));
  assert.ok(lines.some((l) => l.detail.includes("This is not the fee you pay")));
});
t("fee approval needs named different approver and future fee waits", () => {
  assert.strictEqual(decideFeeChange(proposal.entry, "approve", { actor: "", todayIso: TODAY }).ok, false);
  assert.strictEqual(decideFeeChange(proposal.entry, "approve", { actor: "Officer One", todayIso: TODAY }).ok, false);
  const approved = decideFeeChange(proposal.entry, "approve", { actor: "PortaGov Approver", todayIso: TODAY, attested: true });
  assert.strictEqual(approved.ok, true);
  assert.strictEqual(currentFeeUsd([approved.entry], "Ministry of Health", "birth-certificate", 3, TODAY), 3);
  assert.strictEqual(currentFeeUsd([approved.entry], "Ministry of Health", "birth-certificate", 3, "2027-01-15"), 5);
  const lines = citizenFeeHistory([approved.entry], "Ministry of Health", "birth-certificate", "Birth certificate", 3, TODAY);
  assert.ok(lines.some((l) => l.label.includes("not started yet")));
  assert.ok(lines.some((l) => l.detail.includes("Approval recorded on this device for PortaGov Approver")));
});
t("fee return keeps current fee and storage cannot invent approval", () => {
  const returned = decideFeeChange(proposal.entry, "return", {
    actor: "PortaGov Approver", todayIso: TODAY, note: "The reason does not cover the rise.", attested: true,
  });
  assert.strictEqual(returned.ok, true);
  assert.strictEqual(currentFeeUsd([returned.entry], "Ministry of Health", "birth-certificate", 3, "2027-02-01"), 3);
  const raw = JSON.stringify([{ ...proposal.entry, status: "Approval recorded on this device", approvedBy: "PortaGov Approver", approvedAt: TODAY }]);
  assert.strictEqual(parseFeeEntries(raw)[0].status, "Pending PortaGov approval");
  assert.deepStrictEqual(parseFeeEntries("[]"), []);
});
t("fee history wired citizen side before payment and officer side", () => {
  assert.ok(app.includes("Fee and price history"));
  assert.ok(app.includes("citizenFeeHistory("));
  assert.ok(app.includes("proposeFeeChange("));
  assert.ok(app.includes("Citizens still pay the current fee"));
  assert.ok(app.includes("before you pay"));
});

/* item 26: appointment diary */
const SLOTS = ["08:00 to 09:00", "09:00 to 10:00", "10:00 to 11:00"];
const config = {
  office: "County Service Centre, Buchanan, Grand Bassa County",
  capacityPerSlot: 3,
  holidays: [{ date: "2026-12-28", label: "Boxing Day observance" }],
};
const appts = [
  { office: "Buchanan", date: "2026-12-29", time_slot: "09:00 to 10:00", status: "Booked", group_size: 2 },
  { office: "County Service Centre, Buchanan, Grand Bassa County", date: "2026-12-29", time_slot: "09:00 to 10:00", status: "Cancelled", group_size: 5 },
  { office: "County Service Centre, Buchanan, Grand Bassa County", date: "2026-12-29", time_slot: "10:00 to 11:00", status: "Booked", group_size: 3 },
];
t("diary office kinds county centre monrovia embassy", () => {
  assert.strictEqual(officeKind(config.office), "County centre");
  assert.strictEqual(officeKind("PortaGov Service Centre, Capitol Hill, Monrovia"), "Monrovia office");
  assert.strictEqual(officeKind("Embassy of Liberia, London, United Kingdom"), "Embassy");
  assert.strictEqual(officeKind("Consulate of Liberia, New York, United States"), "Embassy");
});
t("diary day counts booked groups aliases and cancelled frees space", () => {
  const day = diaryDay(config, appts, "2026-12-29", SLOTS, true);
  const nine = day.find((s) => s.timeSlot === "09:00 to 10:00");
  assert.strictEqual(nine.booked, 2);
  assert.strictEqual(nine.remaining, 1);
  assert.strictEqual(nine.full, false);
  const ten = day.find((s) => s.timeSlot === "10:00 to 11:00");
  assert.strictEqual(ten.booked, 3);
  assert.strictEqual(ten.full, true);
});
t("guard diary overcapacity booking is blocked", () => {
  const over = canBookDiarySlot({
    config, appointments: appts, appointmentsLoaded: true, date: "2026-12-29",
    timeSlot: "09:00 to 10:00", groupSize: 2, timeSlots: SLOTS, todayIso: TODAY,
  });
  assert.strictEqual(over.ok, false);
  assert.ok(over.message.includes("That slot is full"));
  const fits = canBookDiarySlot({
    config, appointments: appts, appointmentsLoaded: true, date: "2026-12-29",
    timeSlot: "09:00 to 10:00", groupSize: 1, timeSlots: SLOTS, todayIso: TODAY,
  });
  assert.strictEqual(fits.ok, true);
  const full = canBookDiarySlot({
    config, appointments: appts, appointmentsLoaded: true, date: "2026-12-29",
    timeSlot: "10:00 to 11:00", groupSize: 1, timeSlots: SLOTS, todayIso: TODAY,
  });
  assert.strictEqual(full.ok, false);
});
t("diary holidays weekends past dates and unset capacity block booking", () => {
  const base = { config, appointments: appts, appointmentsLoaded: true, timeSlot: "09:00 to 10:00", groupSize: 1, timeSlots: SLOTS, todayIso: TODAY };
  const holiday = canBookDiarySlot({ ...base, date: "2026-12-28" });
  assert.strictEqual(holiday.ok, false);
  assert.ok(holiday.message.includes("Boxing Day observance"));
  const saturday = canBookDiarySlot({ ...base, date: "2026-12-26" });
  assert.strictEqual(saturday.ok, false);
  assert.ok(saturday.message.includes("Saturday and Sunday"));
  assert.strictEqual(canBookDiarySlot({ ...base, date: "2026-12-24" }).ok, false);
  const unset = canBookDiarySlot({ ...base, config: { ...config, capacityPerSlot: null }, date: "2026-12-29" });
  assert.strictEqual(unset.ok, false);
  assert.ok(unset.message.includes("Capacity is not set"));
  assert.strictEqual(canBookDiarySlot({ ...base, date: "2026-12-29", groupSize: 0 }).ok, false);
  assert.strictEqual(canBookDiarySlot({ ...base, date: "2026-12-29", timeSlot: "23:00 to 24:00" }).ok, false);
});
t("diary config validation and storage parsing fail closed", () => {
  assert.deepStrictEqual(diaryConfigProblems(config), []);
  assert.ok(diaryConfigProblems({ ...config, capacityPerSlot: 0 }).length > 0);
  assert.ok(diaryConfigProblems({ ...config, holidays: [{ date: "2026-12-28", label: "" }] }).length > 0);
  const parsed = parseDiaryConfigs(JSON.stringify([{ office: config.office, capacityPerSlot: -4, holidays: [{ date: "bad", label: "X" }] }]));
  assert.strictEqual(parsed[0].capacityPerSlot, null);
  assert.deepStrictEqual(parsed[0].holidays, []);
  assert.deepStrictEqual(parseDiaryConfigs("nope"), []);
});
t("appointment diary wired with capacity holidays county and embassy", () => {
  assert.ok(app.includes("Appointment diary"));
  assert.ok(app.includes("canBookDiarySlot("));
  assert.ok(app.includes("Capacity per slot"));
  assert.ok(app.includes("County centres"));
  assert.ok(app.includes("Embassy slots"));
  assert.ok(app.includes("Check space in this slot"));
});
t("no long dashes in new helper", () => {
  const helper = fs.readFileSync("src/portagov/institutionStudio.ts", "utf8");
  assert.ok(!/[—–]/.test(helper));
});

/* FIX1 regression tests, Rocky GATE FLAG Relay 7083 */
t("regression cross institution fee leak is blocked officer and citizen side", () => {
  const other = proposeFeeChange({
    id: "fee-leak-1", serviceId: "birth-certificate", serviceName: "Birth certificate",
    institution: "Ministry of Health", feeUsd: 9, currentFeeUsd: 3,
    effectiveDate: TODAY, reason: "Printing and registry costs have risen this year.",
    proposedBy: "Officer One", todayIso: TODAY,
  }).entry;
  const approvedOther = decideFeeChange(other, "approve", {
    actor: "PortaGov Approver", todayIso: TODAY, attested: true,
  }).entry;
  assert.strictEqual(approvedOther.status, "Approval recorded on this device");
  /* The proven leak: approved $9 for one institution became current
     for another institution whose base fee is $3, same service. */
  assert.strictEqual(
    currentFeeUsd([approvedOther], "Ministry of Health", "birth-certificate", 3, TODAY), 9);
  assert.strictEqual(
    currentFeeUsd([approvedOther], "Ministry of Education", "birth-certificate", 3, TODAY), 3);
  const citizenOther = citizenFeeHistory(
    [approvedOther], "Ministry of Education", "birth-certificate", "Birth certificate", 3, TODAY);
  assert.strictEqual(citizenOther[0].label, "You pay $3 today");
  assert.ok(!citizenOther.some((l) => l.label.includes("$9")));
  const citizenMine = citizenFeeHistory(
    [approvedOther], "Ministry of Health", "birth-certificate", "Birth certificate", 3, TODAY);
  assert.strictEqual(citizenMine[0].label, "You pay $9 today");
  /* Editor passes all entries, so scoping must hold with mixed lists. */
  assert.ok(app.includes("currentFeeUsd(\n      entries,\n      institution,"));
  assert.ok(app.includes("currentFeeUsd(entries, institution, s.id,"));
});
t("regression diary fails closed while appointments load or fail", () => {
  const empty = canBookDiarySlot({
    config, appointments: [], date: "2026-12-29",
    timeSlot: "09:00 to 10:00", groupSize: 1, timeSlots: SLOTS, todayIso: TODAY,
  });
  assert.strictEqual(empty.ok, false);
  assert.ok(empty.message.includes("have not loaded successfully yet"));
  assert.ok(!empty.message.includes("Space available"));
  const loading = canBookDiarySlot({
    config, appointments: [], appointmentsLoaded: false, date: "2026-12-29",
    timeSlot: "09:00 to 10:00", groupSize: 1, timeSlots: SLOTS, todayIso: TODAY,
  });
  assert.strictEqual(loading.ok, false);
  const dayUnloaded = diaryDay(config, [], "2026-12-29", SLOTS, false);
  assert.ok(dayUnloaded.every((slot) => slot.appointmentsLoaded === false));
  assert.ok(dayUnloaded.every((slot) => slot.remaining === null && slot.full === false));
  const dayDefault = diaryDay(config, appts, "2026-12-29", SLOTS);
  assert.ok(dayDefault.every((slot) => slot.appointmentsLoaded === false));
  /* Both diary paths wire the loaded flag, and the check is disabled. */
  assert.ok(app.includes("appointmentsLoaded={appts.isSuccess}"));
  assert.ok(app.includes("fetched.isSuccess"));
  assert.ok(app.includes("disabled={!loaded}"));
  assert.ok(app.includes("appointmentsLoaded: loaded"));
  assert.ok(app.includes("Nothing is claimed as available"));
});
t("approval needs attestation tick and honest device wording studio and fees", () => {
  const asked = studioTransition(
    studioTransition(studioTransition(built, "preview", { previewConfirmed: true }).draft,
      "sandbox", { sandboxAnswers: { "Clinic name": "Made up clinic" } }).draft,
    "requestApproval",
  ).draft;
  const noTick = studioTransition(asked, "approve", { actor: "PortaGov Approver", todayIso: TODAY });
  assert.strictEqual(noTick.ok, false);
  assert.ok(noTick.message.includes("not a PortaGov sign in"));
  const approved = studioTransition(asked, "approve", {
    actor: "PortaGov Approver", todayIso: TODAY, attested: true,
  });
  assert.strictEqual(approved.ok, true);
  assert.ok(approved.message.includes("Approval recorded on this device"));
  assert.ok(approved.message.includes("not a PortaGov sign in"));
  const feeNoTick = decideFeeChange(proposal.entry, "approve", {
    actor: "PortaGov Approver", todayIso: TODAY,
  });
  assert.strictEqual(feeNoTick.ok, false);
  assert.ok(feeNoTick.message.includes("attestation"));
  assert.ok(app.includes("I attest that the named PortaGov approver"));
  assert.ok(app.includes("typed here, not a PortaGov sign in"));
  assert.ok(!app.includes("visible\n          to citizens before payment"));
});
t("sandbox runs the built form with made up details, preview is officer confirmed", () => {
  const previewed = studioTransition(built, "preview", { previewConfirmed: true }).draft;
  const bareClick = studioTransition(previewed, "sandbox");
  assert.strictEqual(bareClick.ok, false);
  assert.ok(bareClick.message.includes("made up answer"));
  const emptyAnswer = studioTransition(previewed, "sandbox", { sandboxAnswers: { "Clinic name": "  " } });
  assert.strictEqual(emptyAnswer.ok, false);
  const run = studioTransition(previewed, "sandbox", {
    sandboxAnswers: { "Clinic name": "Made up clinic" },
  });
  assert.strictEqual(run.ok, true);
  assert.ok(run.message.includes("made up details you entered"));
  assert.ok(run.message.includes("Clinic name: Made up clinic"));
  assert.strictEqual(run.draft.sandboxSummary, "Clinic name: Made up clinic");
  const typed = { ...built, formFields: [
    { label: "Date of birth", kind: "date" }, { label: "Children", kind: "number" },
  ] };
  assert.strictEqual(runSandboxTest(typed, { "Date of birth": "not a date", Children: "two" }).ok, false);
  assert.strictEqual(runSandboxTest(typed, { "Date of birth": "2000-01-02", Children: "2" }).ok, true);
  const unconfirmed = studioTransition(built, "preview");
  assert.strictEqual(unconfirmed.ok, false);
  assert.ok(unconfirmed.message.includes("button click alone does not count"));
  assert.ok(app.includes("Run sandbox test with made up details"));
  assert.ok(app.includes("I opened the citizen preview and read it as a citizen would"));
});
t("citizen fee history uses portal fee source and honest visibility wording", () => {
  const portalLines = citizenFeeHistory(
    [], "Ministry of Health", "birth-certificate", "Birth certificate", 7, TODAY, "portal");
  assert.strictEqual(portalLines[0].label, "You pay $7 today");
  assert.ok(portalLines[0].detail.includes("set in its PortaGov portal"));
  const catalogueLines = citizenFeeHistory(
    [], "Ministry of Health", "birth-certificate", "Birth certificate", 3, TODAY, "catalogue");
  assert.ok(catalogueLines[0].detail.includes("catalogue fee"));
  assert.ok(app.includes("api.listInstitutionServices({ institution })"));
  assert.ok(app.includes("portalFee ?? d.feeUsd"));
  assert.ok(app.includes("the fee you pay today is not claimed here"));
  assert.ok(app.includes("citizens do not see these"));
  assert.ok(proposal.message.includes("Citizens do not see this record"));
});
t("stored approval without attestation is pulled back studio and fees", () => {
  const feeRaw = JSON.stringify([{ ...proposal.entry,
    status: "Approval recorded on this device",
    approvedBy: "PortaGov Approver", approvedAt: TODAY, approvalAttested: false }]);
  assert.strictEqual(parseFeeEntries(feeRaw)[0].status, "Pending PortaGov approval");
  const legacyFee = JSON.stringify([{ ...proposal.entry,
    status: "Approved by PortaGov", approvedBy: "PortaGov Approver", approvedAt: TODAY }]);
  assert.strictEqual(parseFeeEntries(legacyFee)[0].status, "Pending PortaGov approval");
  const studioRaw = JSON.stringify([{ ...built,
    status: "Approval recorded on this device", previewed: true, sandboxTested: true,
    approvedBy: "PortaGov Approver", approvedAt: TODAY, approvalAttested: false }]);
  assert.strictEqual(parseStudioDrafts(studioRaw)[0].status, "Pending PortaGov approval");
});

console.log(`institution items 24 to 26: ${n} passed`);
