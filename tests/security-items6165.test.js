const assert = require("assert");
const fs = require("fs");
/* Self contained: run from the full tree or the extracted package.
   The prototype check reads the shipped prototype when present. */
const appPath = ["src/portagov/App.tsx", "security-items6165.patch"].find((f) => fs.existsSync(f));
const app = appPath ? fs.readFileSync(appPath, "utf8").replace(/\r\n/g, "\n") : "";
const {
  SECURITY_ITEMS_61_65,
  twoStepSignInDecision,
  signOutEverywherePlan,
  ROLE_PERMISSIONS,
  rolePermissionDecision,
  tenantIsolationProof,
  documentEncryptionReadiness,
  signedLinkDecision,
  uploadScanDecision,
  documentViewerHeaders,
} = require("../src/portagov/securityControls.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };
const NOW = Date.parse("2026-12-26T05:00:00Z");
const iso = (ms) => new Date(ms).toISOString();

t("items 61 to 65 listed once each with honest wiring", () => {
  assert.deepStrictEqual(SECURITY_ITEMS_61_65.map((i) => i.item), [61, 62, 63, 64, 65]);
  for (const i of SECURITY_ITEMS_61_65) {
    assert.strictEqual(i.wiring, "backend still needed", i.title);
    assert.ok(i.note.length > 20, i.title);
  }
  for (const needle of ["SecurityControlsPanel", "twoStepSignInDecision", "rolePermissionDecision",
    "tenantIsolationProof", "documentEncryptionReadiness", "uploadScanDecision",
    "Security controls centre", "server enforcement"]) {
    assert.ok(app.includes(needle), needle);
  }
});

/* item 61 */
const officer = {
  accountKind: "officer", passwordVerified: true,
  enrolledMethods: ["authenticator"], presentedMethod: "authenticator",
  minutesSinceStepUp: null,
};
t("61 privileged sign in passes only with enrolled second factor", () => {
  assert.strictEqual(twoStepSignInDecision(officer).allowed, true);
  assert.strictEqual(twoStepSignInDecision({ ...officer, presentedMethod: null }).allowed, false);
  assert.strictEqual(twoStepSignInDecision({ ...officer, presentedMethod: "sms_code" }).allowed, false);
  assert.strictEqual(twoStepSignInDecision({ ...officer, passwordVerified: false }).allowed, false);
  const none = twoStepSignInDecision({ ...officer, enrolledMethods: [], presentedMethod: null });
  assert.strictEqual(none.allowed, false);
  assert.strictEqual(none.enrolmentRequired, true);
});
t("61 platform administrator needs a strong method, recovery code is single use", () => {
  const admin = { ...officer, accountKind: "platform_admin", enrolledMethods: ["sms_code"], presentedMethod: "sms_code" };
  assert.strictEqual(twoStepSignInDecision(admin).allowed, false);
  const recovery = { ...officer, enrolledMethods: ["recovery_code"], presentedMethod: "recovery_code", recoveryCodeAlreadyUsed: true };
  assert.strictEqual(twoStepSignInDecision(recovery).allowed, false);
  assert.strictEqual(twoStepSignInDecision({ ...recovery, recoveryCodeAlreadyUsed: false }).allowed, true);
});
t("61 citizen rules, fresh step up and sensitive action", () => {
  const citizen = { accountKind: "citizen", passwordVerified: true, enrolledMethods: [], presentedMethod: null, minutesSinceStepUp: null };
  assert.strictEqual(twoStepSignInDecision(citizen).allowed, true);
  assert.strictEqual(twoStepSignInDecision({ ...citizen, sensitiveAction: true }).allowed, false);
  const enrolled = { ...citizen, enrolledMethods: ["authenticator"] };
  assert.strictEqual(twoStepSignInDecision(enrolled).allowed, false);
  assert.strictEqual(twoStepSignInDecision({ ...officer, presentedMethod: null, minutesSinceStepUp: 10, stepUpMethod: "authenticator" }).allowed, true);
  assert.strictEqual(twoStepSignInDecision({ ...officer, presentedMethod: null, minutesSinceStepUp: 10 }).allowed, false);
  const adminSms = { ...officer, accountKind: "platform_admin", enrolledMethods: ["sms_code"], presentedMethod: null, minutesSinceStepUp: 1, stepUpMethod: "sms_code" };
  assert.strictEqual(twoStepSignInDecision(adminSms).allowed, false);
  const reusedFresh = { ...officer, enrolledMethods: ["recovery_code"], presentedMethod: null, minutesSinceStepUp: 1, stepUpMethod: "recovery_code", stepUpRecoveryCodeAlreadyUsed: true };
  assert.strictEqual(twoStepSignInDecision(reusedFresh).allowed, false);
  assert.strictEqual(twoStepSignInDecision({ ...reusedFresh, stepUpRecoveryCodeAlreadyUsed: false }).allowed, true);
  assert.strictEqual(twoStepSignInDecision({ ...officer, presentedMethod: null, minutesSinceStepUp: 1, stepUpMethod: "passkey" }).allowed, false);
  assert.strictEqual(twoStepSignInDecision({ ...officer, presentedMethod: null, minutesSinceStepUp: 16 }).allowed, false);
  assert.strictEqual(twoStepSignInDecision({ ...officer, presentedMethod: null, minutesSinceStepUp: NaN }).allowed, false);
  assert.strictEqual(twoStepSignInDecision({ ...officer, accountKind: "superuser" }).allowed, false);
});
t("61 sign out everywhere keeps only the asked session and refuses unknown current", () => {
  const sessions = [
    { id: "a", label: "Phone", lastSeenAt: iso(NOW) },
    { id: "b", label: "Laptop", lastSeenAt: iso(NOW) },
    { id: "c", label: "Old phone", lastSeenAt: iso(NOW), revoked: true },
  ];
  assert.deepStrictEqual(signOutEverywherePlan(sessions, "a", true).revokeSessionIds, ["b"]);
  assert.deepStrictEqual(signOutEverywherePlan(sessions, "a", false).revokeSessionIds, ["a", "b"]);
  const bad = signOutEverywherePlan(sessions, "missing", true);
  assert.deepStrictEqual(bad.revokeSessionIds, []);
  assert.ok(bad.blockers.length > 0);
});

/* item 62 */
const perm = (over) => ({
  role: "officer", actorId: "officer-1", permission: "case.read_tenant",
  actorTenantId: "health", resourceTenantId: "health", now: NOW, ...over,
});
t("62 matrix allows own tenant work and refuses cross tenant and unknown", () => {
  assert.strictEqual(rolePermissionDecision(perm({})).allowed, true);
  assert.strictEqual(rolePermissionDecision(perm({ resourceTenantId: "foreign" })).allowed, false);
  assert.strictEqual(rolePermissionDecision(perm({ role: "superuser" })).allowed, false);
  assert.strictEqual(rolePermissionDecision(perm({ permission: "case.delete_everything" })).allowed, false);
  assert.strictEqual(rolePermissionDecision(perm({ actorTenantId: null })).allowed, false);
  assert.strictEqual(rolePermissionDecision(perm({ now: NaN })).allowed, false);
});
t("62 platform and auditor can never decide a case, citizen stays own bound", () => {
  for (const role of ["platform_admin", "auditor", "help_desk", "agent"]) {
    assert.ok(!ROLE_PERMISSIONS[role].includes("case.approve"), role);
    assert.ok(!ROLE_PERMISSIONS[role].includes("case.reject"), role);
  }
  const citizen = perm({ role: "citizen", actorId: "citizen-1", permission: "case.read_own", actorTenantId: "health", resourceTenantId: "health", resourceOwnerId: "citizen-1" });
  assert.strictEqual(rolePermissionDecision(citizen).allowed, true);
  /* Own bound access naming an institution needs the actor tenant
     proved too: a missing actor tenant refuses, it never matches
     another institution by silence. */
  assert.strictEqual(rolePermissionDecision({ ...citizen, actorTenantId: null }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...citizen, resourceTenantId: null }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...citizen, resourceOwnerId: null }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...citizen, resourceOwnerId: "citizen-2" }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...citizen, actorTenantId: "health", resourceTenantId: "foreign" }).allowed, false);
  const docOwn = perm({ role: "citizen", actorId: "citizen-1", permission: "document.view_own", actorTenantId: null, resourceTenantId: null, resourceOwnerId: null });
  assert.strictEqual(rolePermissionDecision(docOwn).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...docOwn, resourceOwnerId: "citizen-1" }).allowed, true);
  assert.strictEqual(rolePermissionDecision({ ...docOwn, resourceOwnerId: "citizen-1", resourceTenantId: "foreign" }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...docOwn, resourceOwnerId: "citizen-1", actorTenantId: "health", resourceTenantId: "foreign" }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...docOwn, resourceOwnerId: "citizen-1", actorTenantId: "health", resourceTenantId: null }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...docOwn, resourceOwnerId: "citizen-1", actorTenantId: "health", resourceTenantId: "health" }).allowed, true);
  assert.strictEqual(rolePermissionDecision({ ...citizen, permission: "case.read_tenant" }).allowed, false);
});
t("62 second person rule needs a different person", () => {
  const approve = perm({ permission: "case.approve" });
  assert.strictEqual(rolePermissionDecision(approve).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...approve, secondPersonId: "officer-1" }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...approve, secondPersonId: "officer-2" }).allowed, true);
  assert.strictEqual(rolePermissionDecision({ ...approve, secondPersonId: "officer-2", resourceTenantId: "foreign" }).allowed, false);
});
t("62 temporary elevation is short, approved by another and never for case decisions", () => {
  const grant = { permission: "report.read_tenant", grantedTo: "officer-1", approvedBy: "admin-1", startsAt: iso(NOW - 60000), expiresAt: iso(NOW + 3600000) };
  const base = perm({ permission: "report.read_tenant", temporaryGrant: grant });
  const ok = rolePermissionDecision(base);
  assert.strictEqual(ok.allowed, true);
  assert.strictEqual(ok.via, "temporary grant");
  assert.strictEqual(rolePermissionDecision({ ...base, temporaryGrant: { ...grant, approvedBy: "officer-1" } }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...base, temporaryGrant: { ...grant, grantedTo: "officer-9" } }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...base, temporaryGrant: { ...grant, expiresAt: iso(NOW - 1000) } }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...base, temporaryGrant: { ...grant, expiresAt: iso(NOW + 9 * 3600000) } }).allowed, false);
  const decide = perm({
    role: "platform_admin", actorId: "admin-1", permission: "case.approve",
    secondPersonId: "admin-2",
    temporaryGrant: { permission: "case.approve", grantedTo: "admin-1", approvedBy: "admin-2", startsAt: iso(NOW - 60000), expiresAt: iso(NOW + 3600000) },
  });
  assert.strictEqual(rolePermissionDecision(decide).allowed, false);
  const money = perm({
    role: "help_desk", actorId: "help-1", permission: "payment.refund_approve",
    secondPersonId: "finance-2",
    temporaryGrant: { permission: "payment.refund_approve", grantedTo: "help-1", approvedBy: "admin-1", startsAt: iso(NOW - 60000), expiresAt: iso(NOW + 3600000) },
  });
  assert.strictEqual(rolePermissionDecision(money).allowed, false);
  for (const role of ["citizen", "officer", "institution_admin", "agent", "auditor"]) {
    assert.strictEqual(rolePermissionDecision({ ...money, role, actorId: "x-1", temporaryGrant: { ...money.temporaryGrant, grantedTo: "x-1" } }).allowed, false, role);
  }
  assert.strictEqual(rolePermissionDecision({ ...base, temporaryGrant: { ...grant, startsAt: iso(NOW + 3600000), expiresAt: iso(NOW + 2 * 3600000) } }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...base, temporaryGrant: { ...grant, startsAt: undefined } }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...base, temporaryGrant: { ...grant, startsAt: iso(NOW - 8 * 3600000), expiresAt: iso(NOW + 3600000) } }).allowed, false);
  assert.strictEqual(rolePermissionDecision({ ...base, temporaryGrant: { ...grant, startsAt: iso(NOW + 1000), expiresAt: iso(NOW - 1000) } }).allowed, false);
  /* Publishing is never elevatable, content or service, to help
     desk or any other role, however good the paperwork. */
  for (const permission of ["content.publish", "service.publish"]) {
    for (const role of ["help_desk", "citizen", "officer", "institution_admin", "agent", "auditor"]) {
      const attempt = perm({
        role, actorId: "x-1", permission,
        temporaryGrant: { permission, grantedTo: "x-1", approvedBy: "admin-1", startsAt: iso(NOW - 60000), expiresAt: iso(NOW + 3600000) },
      });
      assert.strictEqual(rolePermissionDecision(attempt).allowed, false, role + " " + permission);
    }
  }
});

/* item 63 */
const ACTIONS = ["case.read_tenant", "case.approve", "document.view_tenant", "report.read_tenant", "message.send_tenant"];
const PROBE_ROLES = {
  "case.read_tenant": "officer", "case.approve": "officer",
  "document.view_tenant": "officer", "report.read_tenant": "institution_admin",
  "message.send_tenant": "officer",
};
const probes = [];
for (const action of ACTIONS) {
  probes.push({ action, actorTenantId: "health", resourceTenantId: "foreign", actorRole: PROBE_ROLES[action], serverRunId: "run-1", serverAllowed: false, recordedAt: iso(NOW) });
  probes.push({ action, actorTenantId: "health", resourceTenantId: "health", actorRole: PROBE_ROLES[action], serverRunId: "run-1", serverAllowed: true, recordedAt: iso(NOW) });
}
t("63 isolation proof needs refused cross probes and allowed same probes", () => {
  const proof = tenantIsolationProof(probes, NOW);
  assert.strictEqual(proof.proven, true);
  assert.strictEqual(proof.crossTenantProbes, 5);
  assert.strictEqual(tenantIsolationProof([], NOW).proven, false);
  assert.strictEqual(tenantIsolationProof(probes.slice(0, 8), NOW).proven, false);
  const refuseAll = probes.map((p) => ({ ...p, serverAllowed: false }));
  assert.strictEqual(tenantIsolationProof(refuseAll, NOW).proven, false);
});
t("63 one allowed cross institution probe fails the whole proof", () => {
  const leaked = probes.map((p, i) => (i === 0 ? { ...p, serverAllowed: true } : p));
  const proof = tenantIsolationProof(leaked, NOW);
  assert.strictEqual(proof.proven, false);
  assert.ok(proof.blockers.some((b) => b.includes("case.read_tenant")));
  const undated = probes.map((p) => ({ ...p, recordedAt: "not a date" }));
  assert.strictEqual(tenantIsolationProof(undated, NOW).proven, false);
  const stale = probes.map((p) => ({ ...p, recordedAt: "2020-01-01T00:00:00Z" }));
  assert.strictEqual(tenantIsolationProof(stale, NOW).proven, false);
  const future = probes.map((p) => ({ ...p, recordedAt: iso(NOW + 86400000) }));
  assert.strictEqual(tenantIsolationProof(future, NOW).proven, false);
  const noRole = probes.map((p) => ({ ...p, actorRole: "" }));
  assert.strictEqual(tenantIsolationProof(noRole, NOW).proven, false);
  const citizenRole = probes.map((p) => ({ ...p, actorRole: "citizen" }));
  assert.strictEqual(tenantIsolationProof(citizenRole, NOW).proven, false);
  const noRun = probes.map((p) => ({ ...p, serverRunId: "" }));
  assert.strictEqual(tenantIsolationProof(noRun, NOW).proven, false);
  const mixedRun = probes.map((p, i) => ({ ...p, serverRunId: i === 0 ? "run-2" : "run-1" }));
  assert.strictEqual(tenantIsolationProof(mixedRun, NOW).proven, false);
  assert.strictEqual(tenantIsolationProof(probes, NaN).proven, false);
});

/* item 64 */
const evidence = {
  algorithm: "AES-256-GCM", keyHeldOutsideDatabase: true, privateStorage: true,
  publicUrlExists: false, viewerRequiresSignIn: true, signedLinkMinutes: 10,
  viewAuditRecorded: true,
};
t("64 encryption readiness fails closed on every missing control", () => {
  assert.strictEqual(documentEncryptionReadiness(evidence).ready, true);
  for (const over of [
    { algorithm: "AES-128" }, { algorithm: "" },
    { keyHeldOutsideDatabase: false }, { privateStorage: false },
    { publicUrlExists: true }, { viewerRequiresSignIn: false },
    { signedLinkMinutes: 16 }, { signedLinkMinutes: 0 },
    { signedLinkMinutes: NaN }, { viewAuditRecorded: false },
  ]) {
    assert.strictEqual(documentEncryptionReadiness({ ...evidence, ...over }).ready, false, JSON.stringify(over));
  }
});
t("64 signed link is short lived, purpose bound and tenant bound", () => {
  const link = {
    expiresAt: iso(NOW + 10 * 60000), now: NOW, purpose: "view",
    linkPurpose: "view", actorTenantId: "health", documentTenantId: "health",
    actorIsOwner: false,
  };
  assert.strictEqual(signedLinkDecision(link).allowed, true);
  assert.strictEqual(signedLinkDecision({ ...link, expiresAt: iso(NOW - 1000) }).allowed, false);
  assert.strictEqual(signedLinkDecision({ ...link, expiresAt: iso(NOW + 60 * 60000) }).allowed, false);
  assert.strictEqual(signedLinkDecision({ ...link, purpose: "download" }).allowed, false);
  assert.strictEqual(signedLinkDecision({ ...link, actorTenantId: "foreign" }).allowed, false);
  assert.strictEqual(signedLinkDecision({ ...link, actorTenantId: "foreign", actorIsOwner: true }).allowed, true);
  assert.strictEqual(signedLinkDecision({ ...link, expiresAt: "never" }).allowed, false);
});

/* item 65 */
const upload = {
  fileName: "birth-certificate.pdf", declaredType: "application/pdf",
  sniffedType: "application/pdf", sizeBytes: 204800, scanStatus: "clean",
  scanEngine: "example scanner", fileHashRecorded: true,
};
t("65 clean recorded scan accepts, anything short quarantines", () => {
  assert.strictEqual(uploadScanDecision(upload).state, "accepted");
  for (const over of [
    { scanStatus: "pending" }, { scanStatus: "infected" },
    { scanStatus: "unavailable" }, { scanStatus: "" },
    { scanEngine: "" }, { fileHashRecorded: false },
  ]) {
    assert.strictEqual(uploadScanDecision({ ...upload, ...over }).state, "quarantined", JSON.stringify(over));
  }
});
t("65 type confusion, double extension, traversal and size refuse", () => {
  for (const over of [
    { fileName: "photo.pdf", sniffedType: "image/png", declaredType: "image/png" },
    { fileName: "certificate.pdf.exe", sniffedType: "application/pdf" },
    { fileName: "certificate.exe.pdf", sniffedType: "application/pdf" },
    { fileName: "../certificate.pdf" },
    { fileName: "folder/certificate.pdf" },
    { fileName: "script.svg", declaredType: "image/svg+xml", sniffedType: "image/svg+xml" },
    { declaredType: "image/png" },
    { declaredType: "" },
    { declaredType: undefined },
    { fileName: ".pdf" },
    { fileName: " .pdf" },
    { fileName: "..pdf" },
    { fileName: "certificate..pdf" },
    { fileName: "certificate." },
    { fileName: "certificate" },
    { sizeBytes: 0 }, { sizeBytes: 11 * 1024 * 1024 }, { sizeBytes: NaN },
  ]) {
    assert.strictEqual(uploadScanDecision({ ...upload, ...over }).state, "refused", JSON.stringify(over));
  }
  assert.strictEqual(uploadScanDecision({ ...upload, fileName: "passport.jpg", declaredType: "image/jpeg", sniffedType: "image/jpeg" }).state, "accepted");
});
t("65 viewer headers sandbox the document and stop sniffing and caching", () => {
  const headers = documentViewerHeaders();
  assert.strictEqual(headers["Content-Security-Policy"], "sandbox");
  assert.strictEqual(headers["X-Content-Type-Options"], "nosniff");
  assert.ok(headers["Cache-Control"].includes("no-store"));
});

/* prototype shipped with the package */
t("prototype covers items 61 to 65 and says backend still needed", () => {
  const path = ["prototype/security-items6165-prototype.html"].find((f) => fs.existsSync(f));
  if (!path) return; /* full tree run: prototype lives in the package */
  const html = fs.readFileSync(path, "utf8");
  for (const label of ["Two step sign in", "Role and permission matrix", "Tenant isolation proof", "Document encryption", "Upload scanning"]) {
    assert.ok(html.includes(label), label);
  }
  assert.ok(html.includes("Backend still needed"));
  assert.ok(html.includes("Made up data"));
  assert.ok(!html.includes("—"), "no long dash in visible copy");
});


t("62 canonical permission only, variants and unknown never elevate", () => {
  const grantFor = (permission) => ({
    permission, grantedTo: "help-1", approvedBy: "admin-1",
    startsAt: iso(NOW - 60000), expiresAt: iso(NOW + 3600000),
  });
  const variants = [
    "content.publish ", " content.publish", "Content.Publish",
    "content.publish\n", "content.publish\t", "content.publish\0",
    "content.publish\u200b", "service.publish ", "Service.Publish",
    "case.approve ", "payment.refund_approve\n", "institution.onboard ",
    "feature.switch\t", "anything.at.all", "publish", "case.delete_everything",
    "", " ", null, undefined, 42, {},
  ];
  for (const permission of variants) {
    const attempt = perm({
      role: "help_desk", actorId: "help-1", permission,
      secondPersonId: "admin-2", temporaryGrant: grantFor(permission),
    });
    assert.strictEqual(rolePermissionDecision(attempt).allowed, false, String(permission));
  }
  /* Own bound variant bypasses owner and tenant proof no longer. */
  for (const permission of ["document.view_own ", "Document.View_Own", "document.view_own\n"]) {
    const attempt = perm({
      role: "citizen", actorId: "citizen-1", permission,
      actorTenantId: null, resourceTenantId: "foreign", resourceOwnerId: "citizen-2",
    });
    assert.strictEqual(rolePermissionDecision(attempt).allowed, false, permission);
  }
  /* Whitespace and non string identifiers refuse, never match. */
  const approve = perm({ permission: "case.approve", secondPersonId: "officer-2" });
  for (const over of [
    { actorTenantId: " health" }, { actorTenantId: "health " },
    { actorTenantId: "   " }, { actorTenantId: 42 }, { actorTenantId: {} },
    { resourceTenantId: " health" }, { secondPersonId: " officer-2" },
    { secondPersonId: "   " }, { secondPersonId: 42 }, { actorId: " officer-1" },
    { actorId: "" }, { actorId: null },
  ]) {
    assert.strictEqual(rolePermissionDecision({ ...approve, ...over }).allowed, false, JSON.stringify(over));
  }
  const elev = perm({
    permission: "report.read_tenant",
    temporaryGrant: { permission: "report.read_tenant", grantedTo: "officer-1", approvedBy: "admin-1", startsAt: iso(NOW - 60000), expiresAt: iso(NOW + 3600000) },
  });
  assert.strictEqual(rolePermissionDecision(elev).allowed, true);
  for (const g of [
    { ...elev.temporaryGrant, approvedBy: " admin-1" },
    { ...elev.temporaryGrant, approvedBy: "   " },
    { ...elev.temporaryGrant, approvedBy: 42 },
    { ...elev.temporaryGrant, grantedTo: " officer-1" },
    { ...elev.temporaryGrant, permission: "report.read_tenant " },
  ]) {
    assert.strictEqual(rolePermissionDecision({ ...elev, temporaryGrant: g }).allowed, false, JSON.stringify(g));
  }
  /* Inherited role names refuse, never crash. */
  for (const role of ["constructor", "__proto__", "toString", "hasOwnProperty", "", null, 42]) {
    assert.strictEqual(rolePermissionDecision(perm({ role })).allowed, false, String(role));
  }
  assert.strictEqual(rolePermissionDecision(null).allowed, false);
  assert.strictEqual(rolePermissionDecision({}).allowed, false);
  /* Tenant proof: inherited role and variant action prove nothing. */
  const badRole = probes.map((p) => ({ ...p, actorRole: "constructor" }));
  assert.strictEqual(tenantIsolationProof(badRole, NOW).proven, false);
  const badAction = probes.map((p) => ({ ...p, action: p.action + " " }));
  assert.strictEqual(tenantIsolationProof(badAction, NOW).proven, false);
  const badTenant = probes.map((p) => ({ ...p, actorTenantId: " health" }));
  assert.strictEqual(tenantIsolationProof(badTenant, NOW).proven, false);
});

console.log(n + " tests passed");
