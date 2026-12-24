const assert = require("assert");
const fs = require("fs");
const app = fs.readFileSync("src/portagov/App.tsx", "utf8");
const css = fs.readFileSync("src/app/globals.css", "utf8");
const {
  ACCESS_OPTIONS,
  certificateDownloadName,
  certificateDownloadText,
  certificateShareText,
  certificateState,
  duplicateSubmitMessage,
  offlineDraftMessage,
  offlineSubmitMessage,
  parseDigests,
  pruneDigests,
  submitDigest,
} = require("../src/portagov/citizenVault.ts");
let n = 0;
const pending = [];
const t = (name, fn) => { pending.push(Promise.resolve().then(fn).then(() => { n++; console.log("ok", name); })); };
const cert = {
  cert_number: "PGC-2026-00001",
  holder_name: "TEST Citizen",
  service_name: "Birth certificate",
  institution: "Ministry of Health",
  reference: "PG-TEST-1",
  issued_at: "2026-12-01T00:00:00Z",
};

t("no certificate is honest", () =>
  assert.strictEqual(certificateState(null, null, "2026-12-25").state, "none"));
t("unchecked certificate says no expiry recorded", () => {
  const s = certificateState(cert, null, "2026-12-25");
  assert.strictEqual(s.state, "unchecked");
  assert.ok(s.meaning.includes("No expiry date is recorded"));
});
t("live verify real", () =>
  assert.strictEqual(certificateState(cert, true, "2026-12-25").state, "real"));
t("live verify false is not valid", () =>
  assert.strictEqual(certificateState(cert, false, "2026-12-25").state, "not valid"));
t("revoked wins over verify", () =>
  assert.strictEqual(
    certificateState({ ...cert, revoked: true }, true, "2026-12-25").state,
    "not valid",
  ));
t("expired certificate", () =>
  assert.strictEqual(
    certificateState({ ...cert, expires_on: "2026-12-24" }, true, "2026-12-25").state,
    "expired",
  ));
t("expiring soon within 30 days", () => {
  const s = certificateState({ ...cert, expires_on: "2027-01-10" }, true, "2026-12-25");
  assert.strictEqual(s.state, "expiring soon");
  assert.ok(s.meaning.includes("16 days"));
});
t("far expiry stays real", () =>
  assert.strictEqual(
    certificateState({ ...cert, expires_on: "2028-01-01" }, true, "2026-12-25").state,
    "real",
  ));
t("share needs consent", () => {
  assert.strictEqual(certificateShareText(cert, false), "");
  assert.ok(certificateShareText(cert, true).includes("Verify page"));
});
t("download text and name", () => {
  assert.ok(certificateDownloadText(cert).includes(cert.cert_number));
  assert.ok(certificateDownloadText(cert).includes("no expiry date is recorded"));
  assert.strictEqual(
    certificateDownloadName(cert),
    "portagov-certificate-PGC-2026-00001.txt",
  );
});
t("vault wired in wallet and certificate page", () => {
  assert.ok(app.includes("Certificate vault"));
  assert.ok(app.includes("Open certificate"));
  assert.ok(app.includes("Check this certificate now"));
  assert.ok(app.includes("Download certificate"));
  assert.ok(app.includes("Share with my consent"));
  assert.ok(app.includes("PortaGov shares nothing until I tick this box"));
});
t("accessibility pack options complete", () =>
  assert.deepStrictEqual(
    ACCESS_OPTIONS.map((o) => o.label),
    ["Large text", "High contrast", "Low data", "Reduce movement"],
  ));
t("accessibility wired skip link voice liberian low data", () => {
  assert.ok(app.includes("Skip to main content"));
  assert.ok(app.includes('id="main-content"'));
  assert.ok(!app.includes('href="#main-content"'), "skip link must not disturb hash routing");
  assert.ok(app.includes('getElementById("main-content")'));
  assert.ok(app.includes("Voice help and listen"));
  assert.ok(app.includes("Liberian English: use the gold button"));
  assert.ok(app.includes("portagov-reduce-motion"));
  assert.ok(css.includes('html[data-motion="reduce"]'));
});
t("offline messages honest", () => {
  assert.ok(offlineDraftMessage(false, false).includes("You are offline"));
  assert.ok(offlineDraftMessage(true, true).includes("back online"));
  assert.ok(offlineSubmitMessage(false).includes("nothing was submitted"));
  assert.strictEqual(offlineSubmitMessage(true), "");
});
const digestParts = { serviceId: "passport", fieldValues: { fullName: "TEST Citizen", dob: "1990-01-01" }, pickedDocs: [3, 1], notes: "private note text" };
let digestA = "";
t("digest is salted one way hex with no plain text", async () => {
  digestA = await submitDigest(digestParts, "salt-one");
  assert.ok(/^[0-9a-f]{64}$/.test(digestA));
  assert.ok(!digestA.includes("TEST"));
  assert.ok(!digestA.includes("1990"));
  assert.ok(!digestA.includes("private"));
  const otherSalt = await submitDigest(digestParts, "salt-two");
  assert.notStrictEqual(digestA, otherSalt);
});
t("digest stable for same form, changed form differs", async () => {
  const again = await submitDigest({ ...digestParts, fieldValues: { dob: "1990-01-01", fullName: "TEST Citizen" }, pickedDocs: [1, 3] }, "salt-one");
  assert.strictEqual(again, digestA);
  const changed = await submitDigest({ ...digestParts, notes: "different" }, "salt-one");
  assert.notStrictEqual(changed, digestA);
});
t("duplicate blocked after intervening submit, changed allowed", async () => {
  const intervening = await submitDigest({ ...digestParts, serviceId: "birth-certificate" }, "salt-one");
  const stored = pruneDigests([
    { d: intervening, at: "2026-12-25T00:00:00Z" },
    { d: digestA, at: "2026-12-24T00:00:00Z" },
  ], "2026-12-25");
  assert.ok(duplicateSubmitMessage(digestA, stored).includes("already submitted"));
  const changed = await submitDigest({ ...digestParts, notes: "new application" }, "salt-one");
  assert.strictEqual(duplicateSubmitMessage(changed, stored), "");
  assert.strictEqual(duplicateSubmitMessage(digestA, []), "");
});
t("digest list capped, old and raw entries dropped", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ d: String(i).padStart(64, "0").replace(/[^0-9a-f]/g, "a"), at: "2026-12-25T00:00:00Z" }));
  assert.strictEqual(pruneDigests(many, "2026-12-25").length, 20);
  const mixed = pruneDigests([
    { d: digestA, at: "2026-01-01T00:00:00Z" },
    { d: "TEST Citizen 1990-01-01 private note", at: "2026-12-25T00:00:00Z" },
  ], "2026-12-25");
  assert.deepStrictEqual(mixed, []);
  assert.deepStrictEqual(parseDigests("not json"), []);
  assert.deepStrictEqual(parseDigests(JSON.stringify([{ d: digestA, at: "2026-12-25" }])).length, 1);
});
t("offline guard wired in apply submit", () => {
  assert.ok(app.includes("offlineSubmitMessage(false)"));
  assert.ok(app.includes("duplicateSubmitMessage("));
  assert.ok(app.includes("portagov-submitted-"));
  assert.ok(app.includes('window.addEventListener("online"'));
  assert.ok(app.includes('window.addEventListener("offline"'));
  assert.ok(app.includes("offlineDraftMessage(online, queued)"));
});
t("citizen copy carries no long dashes", () => {
  const copy = [
    certificateState(cert, null, "2026-12-25").meaning,
    certificateShareText(cert, true),
    offlineDraftMessage(false, false),
    offlineSubmitMessage(false),
    duplicateSubmitMessage(digestA, [{ d: digestA, at: "2026-12-25" }]),
    ACCESS_OPTIONS.map((o) => o.label + o.meaning).join(" "),
  ].join(" ");
  assert.ok(!/[\u2010-\u2015]/.test(copy), copy);
});

Promise.all(pending).then(() => console.log(`citizen-items1618: ${n} passed`));
