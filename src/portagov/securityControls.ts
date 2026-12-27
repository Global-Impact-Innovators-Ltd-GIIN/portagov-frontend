/* PortaGov security items 61 to 65: two step sign in, role and
   permission matrix, tenant isolation proof, document encryption
   readiness and upload scanning.

   Pure decision helpers, tested without a browser.

   Honesty rules for every helper in this file:
   1. Fail closed. Missing, unknown or stale evidence is a refusal,
      never a pass.
   2. These helpers decide. They do not enforce. The server must run
      the same rules on every request, because a browser check alone
      can be bypassed. Nothing here claims a live backend control
      until the server wiring and its abuse tests are proved.
   3. A status word is not evidence. A scan is only clean when the
      scanner result, engine and file hash are recorded. Encryption
      is only ready when every recorded control is present.
   4. Government owns decisions. No platform role in the matrix can
      approve or reject a citizen case.
   5. No helper returns a code, key, token or document content. */

export type SecurityWiring = "backend still needed" | "partial";

export interface SecurityItem {
  item: number;
  title: string;
  wiring: SecurityWiring;
  note: string;
}

export const SECURITY_ITEMS_61_65: SecurityItem[] = [
  {
    item: 61,
    title: "Two step sign in",
    wiring: "backend still needed",
    note: "Checker wired in the Console Control Centre. Privileged accounts must present a second factor. Device list and sign out everywhere need server sessions, so backend enforcement is still needed.",
  },
  {
    item: 62,
    title: "Role and permission matrix",
    wiring: "backend still needed",
    note: "Checker wired in the Console Control Centre. Least privilege by role, temporary elevation only with a different approver and a short expiry. Server enforcement on every request is still needed.",
  },
  {
    item: 63,
    title: "Tenant isolation proof",
    wiring: "backend still needed",
    note: "Checker wired in the Console Control Centre. Proof needs fresh recorded cross institution probes from the server, with actor role and run identity. Missing probes are not a pass.",
  },
  {
    item: 64,
    title: "Document encryption",
    wiring: "backend still needed",
    note: "Checker wired in the Console Control Centre. Private storage, keys outside the database and short lived signed viewing links must still be proved on the server.",
  },
  {
    item: 65,
    title: "Upload scanning",
    wiring: "backend still needed",
    note: "Checker wired in the Console Control Centre. Every upload is quarantined until the scanner records a clean result. Server scanning and viewer headers are still needed.",
  },
];

/* ---------- Item 61: two step sign in ---------- */

export type AccountKind =
  | "citizen"
  | "officer"
  | "institution_admin"
  | "platform_admin"
  | "help_desk"
  | "agent"
  | "auditor";

export type SecondFactorMethod =
  | "authenticator"
  | "passkey"
  | "security_key"
  | "sms_code"
  | "email_code"
  | "recovery_code";

const PRIVILEGED: ReadonlySet<string> = new Set([
  "officer",
  "institution_admin",
  "platform_admin",
  "help_desk",
  "agent",
  "auditor",
]);

const KNOWN_METHODS: ReadonlySet<string> = new Set([
  "authenticator",
  "passkey",
  "security_key",
  "sms_code",
  "email_code",
  "recovery_code",
]);

/* SMS and email codes are weaker than an authenticator, passkey or
   security key, so they never satisfy a platform administrator. */
const STRONG_METHODS: ReadonlySet<string> = new Set([
  "authenticator",
  "passkey",
  "security_key",
]);

export interface TwoStepInput {
  accountKind: string;
  passwordVerified: boolean;
  enrolledMethods: string[];
  presentedMethod: string | null;
  recoveryCodeAlreadyUsed?: boolean;
  /* Minutes since the last successful second factor on this device.
     Null means never on this device. */
  minutesSinceStepUp: number | null;
  /* Which method the fresh step up used. Freshness alone is not
     evidence: the method must still be enrolled, strong enough for
     the account, and a recovery code must still be single use. */
  stepUpMethod?: string | null;
  stepUpRecoveryCodeAlreadyUsed?: boolean;
  sensitiveAction?: boolean;
}

export interface TwoStepDecision {
  allowed: boolean;
  stepUpRequired: boolean;
  enrolmentRequired: boolean;
  blockers: string[];
}

const STEP_UP_FRESH_MINUTES = 15;

export function twoStepSignInDecision(input: TwoStepInput): TwoStepDecision {
  if (!input || typeof input !== "object") {
    return { allowed: false, stepUpRequired: true, enrolmentRequired: false, blockers: ["Sign in not recorded"] };
  }
  const blockers: string[] = [];
  const privileged = PRIVILEGED.has(input.accountKind);
  const enrolled = (Array.isArray(input.enrolledMethods) ? input.enrolledMethods : []).filter((m) =>
    KNOWN_METHODS.has(m),
  );
  let enrolmentRequired = false;

  if (!input.passwordVerified) {
    blockers.push("Password not verified");
  }
  if (input.accountKind !== "citizen" && !privileged) {
    blockers.push("Unknown account kind");
  }
  if (privileged && enrolled.length === 0) {
    enrolmentRequired = true;
    blockers.push("Privileged account has no second factor enrolled");
  }

  const fresh =
    typeof input.minutesSinceStepUp === "number" &&
    Number.isFinite(input.minutesSinceStepUp) &&
    input.minutesSinceStepUp >= 0 &&
    input.minutesSinceStepUp <= STEP_UP_FRESH_MINUTES;

  /* A citizen who enrolled a second factor is held to it. A citizen
     who never enrolled may sign in with the password alone, unless
     the action is sensitive. */
  const secondFactorOwed =
    privileged || enrolled.length > 0 || input.sensitiveAction === true;
  let freshMethodOk = false;
  if (fresh && secondFactorOwed) {
    const method = input.stepUpMethod;
    if (!method || !KNOWN_METHODS.has(method)) {
      blockers.push("Fresh step up method not recorded");
    } else if (!enrolled.includes(method)) {
      blockers.push("Fresh step up method is not enrolled on this account");
    } else if (input.accountKind === "platform_admin" && !STRONG_METHODS.has(method)) {
      blockers.push(
        "Platform administrator needs an authenticator, passkey or security key",
      );
    } else if (
      method === "recovery_code" &&
      (input.stepUpRecoveryCodeAlreadyUsed === true ||
        input.recoveryCodeAlreadyUsed === true)
    ) {
      blockers.push("Recovery code already used");
    } else {
      freshMethodOk = true;
    }
  }
  const stepUpRequired = secondFactorOwed && !(fresh && freshMethodOk);

  if (stepUpRequired && !fresh) {
    const presented = input.presentedMethod;
    if (!presented || !KNOWN_METHODS.has(presented)) {
      blockers.push("Second factor not presented");
    } else if (!enrolled.includes(presented)) {
      blockers.push("Presented second factor is not enrolled on this account");
    } else if (
      input.accountKind === "platform_admin" &&
      !STRONG_METHODS.has(presented)
    ) {
      blockers.push(
        "Platform administrator needs an authenticator, passkey or security key",
      );
    } else if (
      presented === "recovery_code" &&
      input.recoveryCodeAlreadyUsed === true
    ) {
      blockers.push("Recovery code already used");
    }
  }

  return {
    allowed: blockers.length === 0,
    stepUpRequired,
    enrolmentRequired,
    blockers,
  };
}

export interface DeviceSession {
  id: string;
  label: string;
  lastSeenAt: string;
  revoked?: boolean;
}

export interface SignOutEverywherePlan {
  revokeSessionIds: string[];
  keepSessionId: string | null;
  blockers: string[];
}

/* Sign out everywhere revokes every other live session and keeps the
   current one only when the person asked to stay signed in here.
   An unknown current session refuses the whole plan, so a stale
   screen can never revoke sessions blind. */
export function signOutEverywherePlan(
  sessions: DeviceSession[],
  currentSessionId: string,
  keepCurrent: boolean,
): SignOutEverywherePlan {
  const live = (Array.isArray(sessions) ? sessions : []).filter((s) => s && validId(s.id) && !s.revoked);
  if (!validId(currentSessionId) || !live.some((s) => s.id === currentSessionId)) {
    return {
      revokeSessionIds: [],
      keepSessionId: null,
      blockers: ["Current session not found"],
    };
  }
  return {
    revokeSessionIds: live
      .filter((s) => !(keepCurrent && s.id === currentSessionId))
      .map((s) => s.id),
    keepSessionId: keepCurrent ? currentSessionId : null,
    blockers: [],
  };
}

/* ---------- Item 62: role and permission matrix ---------- */

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  citizen: [
    "case.create",
    "case.read_own",
    "case.message_own",
    "document.upload_own",
    "document.view_own",
    "payment.pay_own",
    "complaint.create_own",
  ],
  officer: [
    "case.read_tenant",
    "case.request_correction",
    "case.approve",
    "case.reject",
    "document.view_tenant",
    "appointment.manage_tenant",
    "message.send_tenant",
  ],
  institution_admin: [
    "case.read_tenant",
    "case.request_correction",
    "document.view_tenant",
    "service.draft_tenant",
    "fee.propose_tenant",
    "officer.manage_tenant",
    "report.read_tenant",
    "message.send_tenant",
  ],
  platform_admin: [
    "institution.onboard",
    "service.publish",
    "feature.switch",
    "payment.reconcile",
    "payment.refund_approve",
    "content.publish",
    "report.read_platform",
    "audit.read",
  ],
  help_desk: ["ticket.read", "ticket.reply", "ticket.escalate"],
  agent: ["case.create_assisted", "receipt.issue_assisted"],
  auditor: ["audit.read", "report.read_platform"],
};

/* Canonical allowlists first. A permission, role or identifier is
   only ever its exact recorded form: surrounding space, case
   changes, newlines, tabs, NUL, zero width marks, unknown names
   and non strings are refusals, never trimmed or folded into a
   match. Role lookup is own property only, so inherited names
   such as constructor and __proto__ refuse instead of crashing. */
export const ALL_PERMISSIONS: ReadonlySet<string> = new Set(
  Object.values(ROLE_PERMISSIONS).flat(),
);
const ownRolePermissions = (role: unknown): string[] | null =>
  typeof role === "string" &&
  Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, role)
    ? ROLE_PERMISSIONS[role]
    : null;
const validId = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v === v.trim() &&
  !/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060\ufeff]/.test(v);
const validOptionalId = (v: unknown): boolean =>
  v === null || v === undefined || validId(v);

/* Permissions that change money, identity or records always need a
   recorded second person, even inside the matrix. */
const SECOND_PERSON_PERMISSIONS: ReadonlySet<string> = new Set([
  "case.approve",
  "case.reject",
  "payment.refund_approve",
  "service.publish",
]);

const MAX_ELEVATION_MINUTES = 8 * 60;

export interface TemporaryGrant {
  permission: string;
  grantedTo: string;
  approvedBy: string;
  startsAt: string;
  expiresAt: string;
}

export interface PermissionInput {
  role: string;
  actorId: string;
  permission: string;
  actorTenantId: string | null;
  resourceTenantId: string | null;
  /* Owner of an own bound resource. Own means this actor, proved by
     comparing ids, never assumed from the permission name. */
  resourceOwnerId?: string | null;
  secondPersonId?: string | null;
  temporaryGrant?: TemporaryGrant | null;
  now: number;
}

export interface PermissionDecision {
  allowed: boolean;
  via: "matrix" | "temporary grant" | "none";
  blockers: string[];
}

export function rolePermissionDecision(
  input: PermissionInput,
): PermissionDecision {
  const blockers: string[] = [];
  if (!input || typeof input !== "object") {
    return { allowed: false, via: "none", blockers: ["Permission request not recorded"] };
  }
  const matrix = ownRolePermissions(input.role);
  if (!matrix) blockers.push("Unknown role");
  const canonical = typeof input.permission === "string" &&
    ALL_PERMISSIONS.has(input.permission);
  if (!canonical) blockers.push("Unknown permission");
  if (!validId(input.actorId)) blockers.push("Actor not identified");
  if (!validOptionalId(input.actorTenantId) ||
      !validOptionalId(input.resourceTenantId) ||
      !validOptionalId(input.resourceOwnerId) ||
      !validOptionalId(input.secondPersonId)) {
    blockers.push("Identifier not recorded in exact form");
  }
  if (!Number.isFinite(input.now)) blockers.push("Current time not known");
  const permission = canonical ? input.permission : "";

  const tenantBound =
    permission.endsWith("_tenant") ||
    permission === "case.approve" ||
    permission === "case.reject";
  const ownBound = permission.endsWith("_own");
  if (tenantBound && !ownBound) {
    if (!validId(input.actorTenantId) || !validId(input.resourceTenantId)) {
      blockers.push("Tenant not identified");
    } else if (input.actorTenantId !== input.resourceTenantId) {
      blockers.push("Resource belongs to another institution");
    }
  }
  if (ownBound) {
    if (!validId(input.resourceOwnerId)) {
      blockers.push("Resource owner not identified");
    } else if (input.resourceOwnerId !== input.actorId) {
      blockers.push("Resource belongs to another person");
    }
    if (
      (input.actorTenantId || input.resourceTenantId) &&
      input.actorTenantId !== input.resourceTenantId
    ) {
      blockers.push(
        !validId(input.actorTenantId) || !validId(input.resourceTenantId)
          ? "Tenant not identified"
          : "Resource belongs to another institution",
      );
    }
  }

  let via: PermissionDecision["via"] = "none";
  if (canonical && matrix && matrix.includes(permission)) {
    via = "matrix";
  } else if (input.temporaryGrant) {
    const grant = input.temporaryGrant;
    const grantOk = !!grant && typeof grant === "object" &&
      typeof grant.permission === "string" &&
      ALL_PERMISSIONS.has(grant.permission) &&
      validId(grant.grantedTo) && validId(grant.approvedBy) &&
      typeof grant.startsAt === "string" && grant.startsAt === grant.startsAt.trim() &&
      typeof grant.expiresAt === "string" && grant.expiresAt === grant.expiresAt.trim();
    const starts = grantOk ? Date.parse(grant.startsAt) : NaN;
    const expires = grantOk ? Date.parse(grant.expiresAt) : NaN;
    const neverElevatable = new Set([
      "case.approve",
      "case.reject",
      "payment.refund_approve",
      "payment.reconcile",
      "service.publish",
      "content.publish",
      "feature.switch",
      "institution.onboard",
    ]);
    if (!canonical || !grantOk) {
      blockers.push("Temporary grant is not recorded in exact form");
    } else if (grant.permission !== permission) {
      blockers.push("Temporary grant is for a different permission");
    } else if (neverElevatable.has(permission)) {
      blockers.push(
        permission.startsWith("payment.")
          ? "Money approval cannot be granted by elevation to a non finance role"
          : "This permission cannot be granted by elevation",
      );
    } else if (grant.grantedTo !== input.actorId) {
      blockers.push("Temporary grant was given to someone else");
    } else if (grant.approvedBy === input.actorId) {
      blockers.push("Temporary grant needs a different approver");
    } else if (!Number.isFinite(starts)) {
      blockers.push("Temporary grant start time not recorded");
    } else if (starts > input.now) {
      blockers.push("Temporary grant has not started");
    } else if (!Number.isFinite(expires) || expires <= input.now) {
      blockers.push("Temporary grant has expired");
    } else if (expires <= starts) {
      blockers.push("Temporary grant ends before it starts");
    } else if (expires - starts > MAX_ELEVATION_MINUTES * 60000) {
      blockers.push("Temporary grant lasts longer than eight hours in total");
    } else if (expires - input.now > MAX_ELEVATION_MINUTES * 60000) {
      blockers.push("Temporary grant lasts longer than eight hours");
    } else if (
      SECOND_PERSON_PERMISSIONS.has(permission) &&
      validId(input.secondPersonId) &&
      input.secondPersonId === grant.approvedBy
    ) {
      blockers.push("Second person must be different from the grant approver");
    } else {
      via = "temporary grant";
    }
  } else if (matrix && canonical) {
    blockers.push("Role does not hold this permission");
  }

  if (SECOND_PERSON_PERMISSIONS.has(permission)) {
    if (!validId(input.secondPersonId)) {
      blockers.push("Second person required");
    } else if (input.secondPersonId === input.actorId) {
      blockers.push("Second person must be different from the actor");
    }
  }

  return { allowed: blockers.length === 0 && via !== "none", via, blockers };
}

/* ---------- Item 63: tenant isolation proof ---------- */

export interface TenantProbe {
  action: string;
  actorTenantId: string;
  resourceTenantId: string;
  /* Role the probe acted as. A citizen probe cannot prove officer
     isolation, so the role must hold the action in the matrix. */
  actorRole: string;
  /* Identity of the server run that recorded the probe. One proof
     is one run, never a mix of old records. */
  serverRunId: string;
  /* What the server actually did when the probe ran. */
  serverAllowed: boolean;
  recordedAt: string;
}

export interface TenantIsolationProof {
  proven: boolean;
  blockers: string[];
  crossTenantProbes: number;
  sameTenantProbes: number;
}

const REQUIRED_PROBE_ACTIONS = [
  "case.read_tenant",
  "case.approve",
  "document.view_tenant",
  "report.read_tenant",
  "message.send_tenant",
];

/* Proof is a record of server probes, not a claim. Every required
   action needs at least one cross institution probe that the server
   refused, and at least one same institution probe that the server
   allowed, so a server refusing everybody cannot pass as isolation.
   One allowed cross institution probe fails the whole proof. */
const PROBE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function tenantIsolationProof(
  probes: TenantProbe[],
  now: number,
): TenantIsolationProof {
  const blockers: string[] = [];
  if (!Number.isFinite(now)) {
    blockers.push("Current time not known, so probe freshness cannot be checked");
  }
  const rows = (Array.isArray(probes) ? probes : []).filter(
    (p) =>
      p &&
      typeof p === "object" &&
      typeof p.action === "string" &&
      ALL_PERMISSIONS.has(p.action) &&
      validId(p.actorTenantId) &&
      validId(p.resourceTenantId) &&
      validId(p.serverRunId) &&
      typeof p.serverAllowed === "boolean" &&
      typeof p.recordedAt === "string" &&
      p.recordedAt === p.recordedAt.trim() &&
      Number.isFinite(Date.parse(p.recordedAt)),
  );
  const runIds = new Set(rows.map((p) => (p.serverRunId ?? "").trim()));
  if (rows.length > 0 && (runIds.has("") || runIds.size !== 1)) {
    blockers.push("Probes must carry one server run identity");
  }
  for (const p of rows) {
    const recorded = Date.parse(p.recordedAt);
    if (Number.isFinite(now) && recorded > now) {
      blockers.push("Probe for " + p.action + " is recorded in the future");
    } else if (Number.isFinite(now) && now - recorded > PROBE_MAX_AGE_MS) {
      blockers.push("Probe for " + p.action + " is stale, older than thirty days");
    }
    const rolePermissions = ownRolePermissions(p.actorRole);
    if (!rolePermissions || !rolePermissions.includes(p.action)) {
      blockers.push(
        "Probe for " + p.action + " was not run as a role that holds that permission",
      );
    }
  }
  const cross = rows.filter((p) => p.actorTenantId !== p.resourceTenantId);
  const same = rows.filter((p) => p.actorTenantId === p.resourceTenantId);

  for (const action of REQUIRED_PROBE_ACTIONS) {
    if (!cross.some((p) => p.action === action)) {
      blockers.push("No cross institution probe recorded for " + action);
    }
    if (!same.some((p) => p.action === action && p.serverAllowed)) {
      blockers.push("No same institution success recorded for " + action);
    }
  }
  const leaked = cross.filter((p) => p.serverAllowed);
  for (const p of leaked) {
    blockers.push(
      "Cross institution access was allowed for " + p.action,
    );
  }

  return {
    proven: blockers.length === 0,
    blockers,
    crossTenantProbes: cross.length,
    sameTenantProbes: same.length,
  };
}

/* ---------- Item 64: document encryption and signed links ---------- */

const APPROVED_ALGORITHMS: ReadonlySet<string> = new Set([
  "AES-256-GCM",
  "XChaCha20-Poly1305",
]);

export const MAX_SIGNED_LINK_MINUTES = 15;

export interface DocumentEncryptionEvidence {
  algorithm: string;
  keyHeldOutsideDatabase: boolean;
  privateStorage: boolean;
  publicUrlExists: boolean;
  viewerRequiresSignIn: boolean;
  signedLinkMinutes: number;
  viewAuditRecorded: boolean;
}

export interface DocumentEncryptionReadiness {
  ready: boolean;
  blockers: string[];
}

export function documentEncryptionReadiness(
  evidence: DocumentEncryptionEvidence,
): DocumentEncryptionReadiness {
  if (!evidence || typeof evidence !== "object") {
    return { ready: false, blockers: ["Encryption evidence not recorded"] };
  }
  const blockers: string[] = [];
  if (!APPROVED_ALGORITHMS.has(evidence.algorithm)) {
    blockers.push("Encryption algorithm not approved or not recorded");
  }
  if (evidence.keyHeldOutsideDatabase !== true) {
    blockers.push("Encryption key must be held outside the database");
  }
  if (evidence.privateStorage !== true) {
    blockers.push("Document storage is not private");
  }
  if (evidence.publicUrlExists !== false) {
    blockers.push("A public document address exists");
  }
  if (evidence.viewerRequiresSignIn !== true) {
    blockers.push("Document viewer does not require sign in");
  }
  if (
    !Number.isFinite(evidence.signedLinkMinutes) ||
    !Number.isInteger(evidence.signedLinkMinutes) ||
    evidence.signedLinkMinutes <= 0 ||
    evidence.signedLinkMinutes > MAX_SIGNED_LINK_MINUTES
  ) {
    blockers.push("Signed viewing link must live fifteen minutes or less");
  }
  if (evidence.viewAuditRecorded !== true) {
    blockers.push("Document viewing is not audit recorded");
  }
  return { ready: blockers.length === 0, blockers };
}

export interface SignedLinkInput {
  expiresAt: string;
  now: number;
  purpose: string;
  linkPurpose: string;
  actorTenantId: string | null;
  documentTenantId: string | null;
  actorIsOwner: boolean;
}

export function signedLinkDecision(input: SignedLinkInput): {
  allowed: boolean;
  blockers: string[];
} {
  const blockers: string[] = [];
  if (!input || typeof input !== "object") {
    return { allowed: false, blockers: ["Signed link not recorded"] };
  }
  const expires = typeof input.expiresAt === "string" ? Date.parse(input.expiresAt) : NaN;
  if (!Number.isFinite(input.now)) blockers.push("Current time not known");
  if (!Number.isFinite(expires)) {
    blockers.push("Link expiry not recorded");
  } else if (Number.isFinite(input.now)) {
    if (expires <= input.now) blockers.push("Signed link has expired");
    if (expires - input.now > MAX_SIGNED_LINK_MINUTES * 60000) {
      blockers.push("Signed link lives longer than fifteen minutes");
    }
  }
  if (!input.purpose || input.purpose !== input.linkPurpose) {
    blockers.push("Signed link was issued for a different purpose");
  }
  const sameTenant =
    validId(input.actorTenantId) &&
    validId(input.documentTenantId) &&
    input.actorTenantId === input.documentTenantId;
  if (input.actorIsOwner !== true && !sameTenant) {
    blockers.push("Viewer is neither the owner nor the owning institution");
  }
  return { allowed: blockers.length === 0, blockers };
}

/* ---------- Item 65: upload scanning and the viewer ---------- */

const ALLOWED_TYPES: Record<string, string[]> = {
  "application/pdf": ["pdf"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface UploadInput {
  fileName: string;
  declaredType: string;
  /* Type read from the file bytes on the server, never the name. */
  sniffedType: string;
  sizeBytes: number;
  scanStatus: string;
  scanEngine: string;
  fileHashRecorded: boolean;
}

export interface UploadDecision {
  state: "accepted" | "quarantined" | "refused";
  blockers: string[];
}

export function uploadScanDecision(input: UploadInput): UploadDecision {
  const refused: string[] = [];
  if (!input || typeof input !== "object") {
    return { state: "refused", blockers: ["Upload not recorded"] };
  }
  const name = typeof input.fileName === "string" ? input.fileName.trim() : "";

  if (
    !name ||
    name.includes("/") ||
    name.includes("\\") ||
    name.includes("\0") ||
    /[\u0000-\u001f\u007f]/.test(name) ||
    name.length > 180
  ) {
    refused.push("File name is not safe");
  }
  const parts = name.toLowerCase().split(".");
  const extension = parts.length > 1 ? parts[parts.length - 1] : "";
  if (parts.length < 2 || !parts[0].trim()) {
    refused.push("File name must have a real name before its extension");
  }
  if (parts.length > 2) {
    refused.push("File name carries more than one extension");
  }
  const allowedExtensions = Object.prototype.hasOwnProperty.call(ALLOWED_TYPES, input.sniffedType) ? ALLOWED_TYPES[input.sniffedType] : undefined;
  if (!allowedExtensions) {
    refused.push("File type is not accepted");
  } else if (!allowedExtensions.includes(extension)) {
    refused.push("File extension does not match the file contents");
  }
  if (!input.declaredType || !input.declaredType.trim()) {
    refused.push("Declared file type is required");
  } else if (input.declaredType !== input.sniffedType) {
    refused.push("Declared type does not match the file contents");
  }
  if (
    !Number.isFinite(input.sizeBytes) ||
    !Number.isInteger(input.sizeBytes) ||
    input.sizeBytes <= 0 ||
    input.sizeBytes > MAX_UPLOAD_BYTES
  ) {
    refused.push("File size is empty or over the limit");
  }
  if (refused.length > 0) return { state: "refused", blockers: refused };

  /* A clean word alone is not a scan. The engine and the file hash
     must be recorded, and anything short of clean stays in
     quarantine, away from officers, until a person or a rescan
     settles it. An unavailable scanner never waves a file through. */
  const quarantined: string[] = [];
  if (input.scanStatus !== "clean") {
    quarantined.push("Scan is not recorded clean");
  }
  if (typeof input.scanEngine !== "string" || !input.scanEngine.trim()) quarantined.push("Scan engine not recorded");
  if (input.fileHashRecorded !== true) quarantined.push("File hash not recorded");
  if (quarantined.length > 0) {
    return { state: "quarantined", blockers: quarantined };
  }
  return { state: "accepted", blockers: [] };
}

/* Headers the server must send with every document view, so a
   crafted document cannot run script in the PortaGov origin or be
   sniffed into another type. */
export function documentViewerHeaders(): Record<string, string> {
  return {
    "Content-Security-Policy": "sandbox",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "private, no-store",
  };
}
