/* PortaGov Console items 33 to 45: the Console Control Centre.
   Pure helpers, tested without a browser.

   Honesty rules for every helper in this file:
   1. Fail closed. Missing evidence is a blocker, never a pass.
   2. Status words alone are never evidence. Release needs a recorded
      document check and a confirmed payment record. Go live needs
      recorded verification. Certification needs a recorded date.
   3. Nothing is invented. Settlement, delivery and satisfaction are
      only claimed when a record proving them is passed in.
   4. Fraud signals are review flags for a person. No helper here
      punishes, blocks or accuses anybody automatically.
   5. Public reporting suppresses small counts and never carries a
      citizen name, reference, phone or code.
   Where the live backend has no endpoint for a control, the screen
   using these helpers must say the draft stays on this device. */

/* Same secret rule as institution messaging, kept local so this pure
   module loads standalone in tests: templates and banners never carry
   a code, PIN or password, in words or as a placeholder. */
function squashDigitSeparators(value: string): string {
  return value.replace(/(\d)[^A-Za-z0-9]+(?=\d)/g, "$1");
}

function messageSecretProblems(body: string): string[] {
  const problems: string[] = [];
  const textBody = body.trim();
  /* Separators between digit groups are removed first, so a code
     written 482 913, 482-913 or 482.913 is still the code. */
  const squashed = squashDigitSeparators(textBody);
  if (/\{\s*(pickup_?code|proxy_?code|consent_?code|code|otp|password|pin)\s*\}/i.test(textBody)) {
    problems.push("This asks for a code or password to be inserted. Templates never carry codes or passwords.");
  }
  /* A secret label followed by a value is refused with or without
     "is", a colon or an equals sign: pickup code 482913, Password
     482913, OTP 482913 and code is 482913 all refuse. Telling the
     citizen to bring their pickup code, with no value after the
     label, stays allowed. */
  const secretLabel =
    "(?:pickup|proxy|consent|verification|security|access)[\s\-]?code|password|passcode|one[\s\-]?time[\s\-]?code|otp(?:\s+code)?|pin(?:\s+code)?|code";
  const labelledValue = new RegExp(
    "\\b(?:" + secretLabel + ")\\b\\s*(?:is\\s*[:=]?|[:=#\\-])\\s*(?!(?:needed|required)\\b)\\S",
    "i",
  );
  const labelledBareValue = new RegExp(
    "\\b(?:" + secretLabel + ")\\b\\s+(?!(?:needed|required|when|for|at|on|to|is)\\b)[A-Za-z0-9]*\\d[A-Za-z0-9]*\\b",
    "i",
  );
  if (labelledValue.test(squashed) || labelledBareValue.test(squashed)) {
    problems.push("This looks like it shares a password, PIN or one time code. Remove it before sending.");
    return problems;
  }
  /* Intervening words and bare alphabetic values refuse too:
     "Your pickup code for you is 482913", "Your PIN for today is
     482913" and "Password sunshine please keep it safe" all share
     a secret. Telling the citizen to bring their pickup code, or
     that a password is needed, carries no value and stays allowed. */
  const filler = new Set([
    "for", "you", "your", "today", "now", "the", "a", "an", "please",
    "here", "below", "above", "to", "use", "using", "enter", "entering",
    "type", "typing", "input", "provide", "provided", "given", "assigned",
    "temporary", "temp", "new", "one", "time", "office", "visit", "this",
    "that", "it", "its", "is", "was", "will", "be", "are",
  ]);
  const noValue = new Set([
    "needed", "required", "when", "for", "at", "on", "to", "will",
    "must", "can", "should", "please", "bring", "check", "reset",
    "change", "forgotten", "policy", "help", "valid", "expired",
    "ready", "available", "not", "only", "never", "safely", "safe",
    "secret", "private", "secure", "strong", "unique", "different",
    "same", "each", "every", "any", "no", "without", "with", "and",
    "or", "if", "before", "after", "again", "once", "twice",
    "missing", "incorrect", "wrong", "correct", "accepted", "changed",
    "updated", "set", "created", "locked", "unlocked", "active",
    "inactive", "enabled", "disabled", "protected", "encrypted",
    "strict", "long", "short", "kept", "stored", "shared", "yours",
    "mine", "theirs", "ours", "his", "hers", "the", "a", "an",
  ]);
  const labelScan = new RegExp("\\b(?:" + secretLabel + ")\\b", "gi");
  for (const match of squashed.matchAll(labelScan)) {
    const rest = squashed.slice((match.index ?? 0) + match[0].length).trim();
    const tokens = (rest.match(/[A-Za-z0-9]+/g) ?? []).map((t) => t.toLowerCase()).slice(0, 8);
    if (tokens.length === 0) continue;
    const first = tokens[0];
    /* A value right after the label, alphabetic or numeric. */
    if (!noValue.has(first) && !filler.has(first)) {
      problems.push("This looks like it shares a password, PIN or one time code. Remove it before sending.");
      return problems;
    }
    /* Any intervening words, then "is" or "was", then a value:
       "your password for the portal is sunshine today" and the
       comma form "your password, for the portal, is sunshine"
       share a secret just as "your password is sunshine" does.
       The intervening phrase may name the place or purpose, so it
       is not limited to filler words. A descriptive value stays
       allowed: a password is needed, ready, valid or expired
       carries no secret. A sentence break before the copula ends
       the scan, so a later sentence is not read as the value. */
    const copulaAt = tokens.findIndex((t) => t === "is" || t === "was");
    if (copulaAt >= 0 && copulaAt <= 6) {
      const beforeCopula = rest.split(/\b(?:is|was)\b/i)[0] ?? "";
      if (!/[.!?;]/.test(beforeCopula)) {
        let valueAt = copulaAt + 1;
        while (["the", "a", "an"].includes(tokens[valueAt])) valueAt += 1;
        const value = tokens[valueAt];
        if (value && !noValue.has(value)) {
          problems.push("This looks like it shares a password, PIN or one time code. Remove it before sending.");
          return problems;
        }
      }
    }
    /* A separator after an intervening phrase, then a value:
       "your password for the portal: sunshine" shares a secret
       just as the copula form does. */
    const separator = rest.slice(0, 60).match(/[:=]/);
    if (separator && separator.index !== undefined && !/[.!?;]/.test(rest.slice(0, separator.index))) {
      const after = rest.slice(separator.index + 1).trim();
      const value = (after.match(/[A-Za-z0-9]+/) ?? [""])[0].toLowerCase();
      const continuation = new Set([
        "when", "if", "please", "and", "or", "before", "after", "at",
        "on", "for", "to", "bring", "check", "keep", "use", "enter",
        "needed", "required", "today", "tomorrow", "now",
      ]);
      if (value && !continuation.has(value) && !noValue.has(value)) {
        problems.push("This looks like it shares a password, PIN or one time code. Remove it before sending.");
        return problems;
      }
    }
    /* Filler words, then a digit value with no "is". */
    for (let i = 0; i < Math.min(tokens.length, 6); i += 1) {
      if (/\d/.test(tokens[i]) && tokens.slice(0, i).every((t) => filler.has(t))) {
        problems.push("This looks like it shares a password, PIN or one time code. Remove it before sending.");
        return problems;
      }
      if (!filler.has(tokens[i])) break;
    }
  }
  return problems;
}

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? v : NaN;
const timeOf = (v: unknown): number => {
  const t = typeof v === "string" && v.trim() ? new Date(v).getTime() : NaN;
  return Number.isFinite(t) ? t : NaN;
};
const DAY = 86400000;
const HOUR = 3600000;

export interface ConsoleItemMeta {
  item: number;
  title: string;
  section: string;
  href: string;
  wiring: "live" | "partial" | "device draft";
  note: string;
}

export const CONSOLE_ITEMS: ConsoleItemMeta[] = [
  { item: 33, title: "Institution onboarding and go live", section: "Institutions", href: "#/reports/institutions", wiring: "partial", note: "Institution list and status are live. Verification evidence is recorded by the approver, not assumed." },
  { item: 34, title: "Release control", section: "Queues", href: "#/reports/queues", wiring: "partial", note: "Release mode and queues are live. The readiness check reads document and payment evidence before any release." },
  { item: 35, title: "Feature switches by scope", section: "System", href: "#/reports/system", wiring: "partial", note: "Platform switches are live. County and institution scopes are a device draft preview until the backend stores them." },
  { item: 36, title: "Service catalogue lifecycle", section: "Services and fees", href: "#/reports/services", wiring: "device draft", note: "Publish, pause, retire and version rules are checked here. Saving a lifecycle change needs a backend endpoint." },
  { item: 37, title: "Payment control room", section: "Payments", href: "#/reports/payments", wiring: "partial", note: "Payments and applications are live. Settlement is only claimed with a settlement record." },
  { item: 38, title: "Help desk queues and deadlines", section: "Help desk", href: "#/reports/helpdesk", wiring: "device draft", note: "Deadline and escalation rules are checked here. Ticket feeds stay with the existing help desk panels." },
  { item: 39, title: "Email and message centre", section: "Mail", href: "#/reports/mail", wiring: "partial", note: "Platform mail is live for Super Admins. Template safety and delivery proof rules are checked here." },
  { item: 40, title: "Automation builder", section: "System", href: "#/reports/system", wiring: "device draft", note: "Rules are validated and due times previewed on this device. Nothing sends from a draft rule." },
  { item: 41, title: "Government and public reporting", section: "Reports", href: "#/reports/reports", wiring: "live", note: "Built from loaded applications and payments, with small counts hidden and no private data." },
  { item: 42, title: "County care board", section: "Reports", href: "#/reports/reports", wiring: "live", note: "Counties in name order with a minimum sample. Care and completion, never shaming by raw volume." },
  { item: 43, title: "Fraud and abuse review flags", section: "Payments", href: "#/reports/payments", wiring: "live", note: "Flags from loaded records for human review. No automatic punishment." },
  { item: 44, title: "Announcements and emergency banners", section: "Announcements", href: "#/reports/announcements", wiring: "partial", note: "Posting notices is live. Scheduling and expiry are a device draft preview until the backend stores them." },
  { item: 45, title: "Training and certification gate", section: "Officers", href: "#/reports/officers", wiring: "device draft", note: "Guides are live on the training page. Test scores and certification records need a backend endpoint." },
];

/* ---------- shared record shapes ---------- */

export interface ControlApplication {
  id?: number;
  reference: string;
  profile_id?: number;
  applicant_name?: string;
  service_id?: string;
  service_name: string;
  institution: string;
  status: string;
  released?: boolean;
  channel?: string;
  diaspora_country?: string;
  agent_name?: string;
  billing_number?: string;
  billing_status?: string;
  amount_paid?: number;
  total_due?: number;
  document_ids?: string | number[];
  details?: string;
  county?: string;
  rating?: number | null;
  satisfaction?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ControlPayment {
  id?: number;
  application_ref: string;
  billing_number?: string;
  method?: string;
  amount: number;
  transaction_ref: string;
  status: string;
  created_at?: string;
}

export function countyOfApplication(app: ControlApplication): string {
  if (text(app.county)) return text(app.county);
  if (text(app.channel) === "Diaspora") return "Diaspora";
  try {
    const v: unknown = JSON.parse(app.details || "[]");
    if (Array.isArray(v)) {
      for (const row of v) {
        if (row && typeof row === "object") {
          const label = text((row as { label?: unknown }).label).toLowerCase();
          const value = text((row as { value?: unknown }).value);
          if (label === "county" && value) return value;
        }
      }
    }
    if (v && typeof v === "object") {
      const value = text((v as { county?: unknown }).county);
      if (value) return value;
    }
  } catch {
    /* Details that do not parse carry no county. */
  }
  return "Not recorded";
}

function documentIdList(app: ControlApplication): number[] {
  if (Array.isArray(app.document_ids)) {
    return app.document_ids.filter((n) => Number.isFinite(n));
  }
  try {
    const v: unknown = JSON.parse(app.document_ids || "[]");
    return Array.isArray(v) ? v.filter((n) => Number.isFinite(n as number)) : [];
  } catch {
    return [];
  }
}

const isCompleted = (app: ControlApplication) => text(app.status) === "Completed";

/* ---------- item 33: institution onboarding and go live ---------- */

export interface OnboardingInstitution {
  name: string;
  status: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  color?: string;
  monogram?: string;
  about?: string;
  services_count?: number;
}

export interface OnboardingEvidence {
  identityVerified?: boolean;
  officersVerified?: boolean;
  logoChecked?: boolean;
  servicesChecked?: boolean;
  feesChecked?: boolean;
  sandboxTested?: boolean;
  trainingCertified?: boolean;
}

export interface ReadinessCheck {
  key: string;
  label: string;
  pass: boolean;
  detail: string;
}

export function institutionGoLiveReadiness(
  inst: OnboardingInstitution | null | undefined,
  evidence: OnboardingEvidence | null | undefined,
): {
  stage: string;
  checks: ReadinessCheck[];
  passed: number;
  total: number;
  readyForGoLive: boolean;
  blockers: string[];
} {
  const ev = evidence ?? {};
  const i = inst ?? { name: "", status: "" };
  const email = text(i.contact_email);
  const phoneDigits = text(i.contact_phone).replace(/\D/g, "");
  const monogram = text(i.monogram);
  const checks: ReadinessCheck[] = [
    {
      key: "identity",
      label: "Institution identity verified",
      pass: ev.identityVerified === true && text(i.name).length >= 3,
      detail: ev.identityVerified === true ? "Verification recorded by PortaGov." : "No verification record yet. A name alone is not verification.",
    },
    {
      key: "officers",
      label: "Named officers verified",
      pass: ev.officersVerified === true && text(i.contact_name).length >= 3,
      detail: ev.officersVerified === true ? "Officer verification recorded." : "Named officers still need verification.",
    },
    {
      key: "contact",
      label: "Working contact on record",
      pass: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && phoneDigits.length >= 7,
      detail: "A valid contact email and phone must both be on record.",
    },
    {
      key: "logo",
      label: "Logo and colours checked",
      pass: ev.logoChecked === true && monogram.length >= 1 && monogram.length <= 4 && /^#[0-9a-f]{6}$/i.test(text(i.color)),
      detail: ev.logoChecked === true ? "Logo checked against the real institution mark." : "Logo still needs a check against the real institution mark.",
    },
    {
      key: "about",
      label: "About text citizens can trust",
      pass: text(i.about).length >= 20,
      detail: "The public about text needs at least a short plain paragraph.",
    },
    {
      key: "services",
      label: "Services listed and checked",
      pass: ev.servicesChecked === true && num(i.services_count) >= 1,
      detail: num(i.services_count) >= 1 ? `${i.services_count} service(s) listed.` : "No service is listed yet.",
    },
    {
      key: "fees",
      label: "Fees checked",
      pass: ev.feesChecked === true,
      detail: ev.feesChecked === true ? "Fee check recorded." : "Fees still need a check. A listed fee is not a checked fee.",
    },
    {
      key: "sandbox",
      label: "Sandbox tested end to end",
      pass: ev.sandboxTested === true,
      detail: ev.sandboxTested === true ? "Sandbox test recorded." : "The sandbox journey still needs a recorded test.",
    },
    {
      key: "training",
      label: "Officers trained and certified",
      pass: ev.trainingCertified === true,
      detail: ev.trainingCertified === true ? "Certification recorded." : "No certification record yet. See the training gate.",
    },
    {
      key: "approval",
      label: "Approved by PortaGov",
      pass: text(i.status) === "Approved" || text(i.status) === "Live",
      detail: text(i.status) ? `Current status: ${text(i.status)}.` : "No status on record.",
    },
  ];
  const blockers = checks.filter((c) => !c.pass).map((c) => c.label);
  const stage =
    text(i.status) === "Live"
      ? "Live"
      : text(i.status) === "Approved"
        ? "Approved, waiting for go live"
        : text(i.status) === "Pending approval"
          ? "Waiting for approval"
          : text(i.status) === "Sandbox"
            ? "In sandbox"
            : "Status not recognised, held closed";
  return {
    stage,
    checks,
    passed: checks.filter((c) => c.pass).length,
    total: checks.length,
    readyForGoLive: blockers.length === 0 && text(i.status) === "Approved",
    blockers,
  };
}

/* ---------- item 34: release control ---------- */

export function releaseReadiness(
  app: ControlApplication | null | undefined,
  payments: ControlPayment[] | null | undefined,
  mode: string,
  evidence?: { documentsChecked?: boolean } | null,
): {
  decision: "already released" | "auto release" | "ready for manual release" | "hold";
  blockers: string[];
  documents: string;
  payment: string;
} {
  if (!app || !text(app.reference)) {
    return { decision: "hold", blockers: ["No application record loaded."], documents: "Not loaded.", payment: "Not loaded." };
  }
  if (app.released === true) {
    return { decision: "already released", blockers: [], documents: "Already with the institution.", payment: "Already with the institution." };
  }
  const blockers: string[] = [];
  /* Allowlist only: a rejected, cancelled, completed or unknown
     status can never release, whatever the documents and payment
     evidence say. */
  const RELEASABLE_STATUSES = ["Submitted to PortaGov", "Pending PortaGov approval"];
  if (!RELEASABLE_STATUSES.includes(text(app.status))) {
    blockers.push(
      text(app.status) === "More information needed"
        ? "More information is still needed from the citizen."
        : `Status ${text(app.status) || "not recorded"} is not releasable. Only an application submitted to PortaGov and waiting for release can release.`,
    );
  }

  const docs = documentIdList(app);
  let documents: string;
  if (docs.length === 0) {
    documents = "No documents are attached to this application.";
    blockers.push("Documents are missing.");
  } else if (evidence?.documentsChecked !== true) {
    documents = `${docs.length} document(s) attached. No document check is recorded yet.`;
    blockers.push("Document check not recorded. Attached documents are not checked documents.");
  } else {
    documents = `${docs.length} document(s) attached and the check is recorded.`;
  }

  const due = num(app.total_due);
  let payment: string;
  if (!Number.isFinite(due) || due < 0) {
    /* A missing or negative fee is not a free service. Free must be
       recorded as an explicit zero fee. */
    payment = "No recorded fee is loaded for this application, so payment cannot be confirmed here.";
    blockers.push("Recorded fee is missing or invalid. A missing fee is not a free service.");
  } else if (due === 0) {
    payment = "No fee is due for this application. The zero fee is recorded.";
  } else if (!payments) {
    payment = "Payments have not loaded, so payment cannot be confirmed here.";
    blockers.push("Payment evidence not loaded.");
  } else {
    const confirmedAll = payments.filter(
      (p) => text(p.application_ref) === text(app.reference) && text(p.status) === "Confirmed",
    );
    /* Only positive confirmed payments with a transaction reference
       count. A zero, negative or unrecorded amount is an invalid
       record to review, never netted against a real payment. */
    const invalid = confirmedAll.filter(
      (p) => !(num(p.amount) > 0) || text(p.transaction_ref).length === 0,
    );
    const confirmed = confirmedAll.filter(
      (p) => num(p.amount) > 0 && text(p.transaction_ref).length > 0,
    );
    const paidTotal = confirmed.reduce((sum, p) => sum + num(p.amount), 0);
    if (invalid.length > 0) {
      blockers.push("A confirmed payment record has no positive amount or no transaction reference. Review it before release.");
    }
    if (confirmed.length === 0) {
      payment =
        text(app.billing_status) === "Paid"
          ? "Billing says Paid, but no confirmed payment record with a transaction reference is loaded. Status words alone do not release."
          : "No confirmed payment record is loaded for this application.";
      blockers.push("Confirmed payment evidence is missing.");
    } else if (Number.isFinite(due) && paidTotal < due) {
      payment = `Confirmed payments total ${paidTotal} of ${due} due.`;
      blockers.push("Payment is part paid, not paid in full.");
    } else {
      payment = `Confirmed payment evidence loaded, ${paidTotal} against ${due} due.`;
    }
  }

  if (blockers.length > 0) return { decision: "hold", blockers, documents, payment };
  return {
    decision: text(mode) === "automatic" ? "auto release" : "ready for manual release",
    blockers: [],
    documents,
    payment,
  };
}

/* ---------- item 35: feature switches by scope ---------- */

export interface FeatureSwitchScopes {
  platform?: boolean;
  county?: boolean;
  institution?: boolean;
  killSwitch?: boolean;
}

export function resolveFeatureSwitch(scopes: FeatureSwitchScopes | null | undefined): {
  enabled: boolean;
  source: "kill switch" | "institution" | "county" | "platform" | "default";
  reason: string;
} {
  const s = scopes ?? {};
  if (s.killSwitch === true) {
    return { enabled: false, source: "kill switch", reason: "The platform kill switch is on. It wins over every scope." };
  }
  if (typeof s.institution === "boolean") {
    return { enabled: s.institution, source: "institution", reason: "The institution setting is the most specific, so it decides." };
  }
  if (typeof s.county === "boolean") {
    return { enabled: s.county, source: "county", reason: "No institution setting, so the county setting decides." };
  }
  if (typeof s.platform === "boolean") {
    return { enabled: s.platform, source: "platform", reason: "No county or institution setting, so the platform setting decides." };
  }
  return { enabled: false, source: "default", reason: "No setting at any scope. Scoped switches start off until somebody turns one on." };
}

export function featureSwitchProblems(input: {
  featureKey?: string;
  scope?: string;
  scopeName?: string;
  reason?: string;
}): string[] {
  const problems: string[] = [];
  if (!/^[a-z][a-z0-9_]{2,60}$/.test(text(input.featureKey))) {
    problems.push("Name the feature with a simple key, letters, numbers and underscores.");
  }
  const scope = text(input.scope);
  if (!["platform", "county", "institution"].includes(scope)) {
    problems.push("Choose a scope: platform, county or institution.");
  }
  if ((scope === "county" || scope === "institution") && text(input.scopeName).length < 2) {
    problems.push(`Name the ${scope} this switch applies to.`);
  }
  if (text(input.reason).length < 8) {
    problems.push("Write the reason for this switch change, so the next person understands it.");
  }
  return problems;
}

/* ---------- item 36: service catalogue lifecycle ---------- */

export type ServiceState = "draft" | "published" | "paused" | "retired";
export type ServiceAction = "publish" | "pause" | "resume" | "retire" | "revise";

export function serviceLifecycleTransition(input: {
  state: string;
  action: string;
  version: number;
  expectedVersion: number;
  name?: string;
  feeUsd?: number;
  checklistCount?: number;
  processingTime?: string;
}): { ok: boolean; from: string; to: string; nextVersion: number; problems: string[] } {
  const from = text(input.state);
  const action = text(input.action);
  const problems: string[] = [];
  const version = num(input.version);
  if (!Number.isFinite(version) || version < 1) problems.push("The current version is not recorded.");
  if (num(input.expectedVersion) !== version) {
    problems.push("This service changed since you opened it. Reload before saving, so nobody overwrites a newer version.");
  }
  const routes: Record<string, { from: ServiceState[]; to: ServiceState }> = {
    publish: { from: ["draft"], to: "published" },
    pause: { from: ["published"], to: "paused" },
    resume: { from: ["paused"], to: "published" },
    retire: { from: ["draft", "published", "paused"], to: "retired" },
    revise: { from: ["published", "paused", "retired"], to: "draft" },
  };
  const route = routes[action];
  if (!route) problems.push("Choose an action: publish, pause, resume, retire or revise.");
  else if (!route.from.includes(from as ServiceState)) {
    problems.push(
      from === "retired" && action !== "revise"
        ? "A retired service cannot go back live directly. Revise it into a new draft version first."
        : `A ${from || "unknown"} service cannot ${action}.`,
    );
  }
  if (action === "publish" || action === "resume") {
    if (text(input.name).length < 3) problems.push("Give the service a clear name before publishing.");
    const fee = num(input.feeUsd);
    if (!Number.isFinite(fee) || fee < 0) problems.push("Set the fee before publishing. Free is allowed, blank is not.");
    if (!(num(input.checklistCount) >= 1)) problems.push("List at least one document the citizen must bring, or say none are needed in the checklist.");
    if (text(input.processingTime).length < 3) problems.push("State the processing time before publishing.");
  }
  const ok = problems.length === 0 && Boolean(route);
  return {
    ok,
    from,
    to: ok && route ? route.to : from,
    nextVersion: ok ? version + 1 : version,
    problems,
  };
}

/* ---------- item 37: payment control room ---------- */

export function paymentReconciliation(
  payments: ControlPayment[] | null | undefined,
  applications: ControlApplication[] | null | undefined,
  loaded: boolean,
  settlementEvidence?: { batchRef?: string; settledAt?: string } | null,
): null | {
  confirmed: number;
  confirmedTotal: number;
  recordedAwaiting: number;
  refundRequested: number;
  refunded: number;
  refundedTotal: number;
  failedOrUnknown: number;
  missingTransactionRef: number;
  duplicateTransactionRefs: number;
  unmatchedPayments: number;
  billingUnpaid: number;
  billingPartPaid: number;
  flags: { reference: string; kind: string; detail: string }[];
  settlement: string;
} {
  if (!loaded || !payments || !applications) return null;
  const byRef = new Map(applications.map((a) => [text(a.reference), a]));
  const txnCounts = new Map<string, number>();
  for (const p of payments) {
    const txn = text(p.transaction_ref);
    if (txn) txnCounts.set(txn, (txnCounts.get(txn) ?? 0) + 1);
  }
  const flags: { reference: string; kind: string; detail: string }[] = [];
  let confirmed = 0;
  let confirmedTotal = 0;
  let recordedAwaiting = 0;
  let refundRequested = 0;
  let refunded = 0;
  let refundedTotal = 0;
  let failedOrUnknown = 0;
  let missingTransactionRef = 0;
  let unmatchedPayments = 0;
  const confirmedByApp = new Map<string, number>();
  for (const p of payments) {
    const status = text(p.status);
    const amount = Number.isFinite(num(p.amount)) ? num(p.amount) : 0;
    if (!text(p.transaction_ref)) missingTransactionRef++;
    if (!byRef.has(text(p.application_ref))) unmatchedPayments++;
    if (status === "Confirmed") {
      confirmed++;
      confirmedTotal += amount;
      confirmedByApp.set(text(p.application_ref), (confirmedByApp.get(text(p.application_ref)) ?? 0) + amount);
    } else if (status === "Recorded") recordedAwaiting++;
    else if (status === "Refund requested") refundRequested++;
    else if (status === "Refunded") {
      refunded++;
      refundedTotal += amount;
    } else failedOrUnknown++;
  }
  let billingUnpaid = 0;
  let billingPartPaid = 0;
  for (const app of applications) {
    const ref = text(app.reference);
    if (text(app.billing_status) === "Unpaid") billingUnpaid++;
    if (text(app.billing_status) === "Part paid") billingPartPaid++;
    const due = num(app.total_due);
    const paid = confirmedByApp.get(ref) ?? 0;
    if (text(app.billing_status) === "Paid" && Number.isFinite(due) && due > 0 && paid === 0) {
      flags.push({ reference: ref, kind: "paid without evidence", detail: "Billing says Paid but no confirmed payment is loaded. Check before trusting the status." });
    }
    if (Number.isFinite(due) && due > 0 && paid > due) {
      flags.push({ reference: ref, kind: "overpaid", detail: `Confirmed ${paid} against ${due} due. A refund review may be needed.` });
    }
    if (Number.isFinite(due) && due > 0 && paid > 0 && paid < due && text(app.billing_status) === "Paid") {
      flags.push({ reference: ref, kind: "part paid marked paid", detail: `Confirmed ${paid} of ${due} due, but billing says Paid.` });
    }
  }
  const duplicateTransactionRefs = [...txnCounts.values()].filter((c) => c > 1).length;
  const settled =
    text(settlementEvidence?.batchRef).length > 0 && Number.isFinite(timeOf(settlementEvidence?.settledAt));
  return {
    confirmed,
    confirmedTotal,
    recordedAwaiting,
    refundRequested,
    refunded,
    refundedTotal,
    failedOrUnknown,
    missingTransactionRef,
    duplicateTransactionRefs,
    unmatchedPayments,
    billingUnpaid,
    billingPartPaid,
    flags,
    settlement: settled
      ? `Settlement batch ${text(settlementEvidence?.batchRef)} recorded.`
      : "No settlement record is loaded, so no settlement is claimed here. Confirmed means recorded as paid, not settled to a bank.",
  };
}

/* ---------- item 38: help desk queues, deadlines, escalation ---------- */

export interface HelpTicket {
  id: number;
  queue?: string;
  role?: string;
  priority?: string;
  status: string;
  created_at: string;
  due_at?: string;
  satisfaction?: number | null;
}

export const HELP_SLA_HOURS: Record<string, number> = {
  Emergency: 4,
  Urgent: 24,
  High: 24,
  Normal: 72,
  Standard: 72,
  Low: 120,
};

export function helpDeskQueue(
  tickets: HelpTicket[] | null | undefined,
  nowMs: number,
  loaded: boolean,
): null | {
  open: number;
  overdue: number;
  dueSoon: number;
  deadlineUnknown: number;
  queues: { queue: string; open: number; overdue: number }[];
  escalations: { id: number; queue: string; priority: string; level: number; label: string }[];
  satisfaction: { responses: number; average: number | null; label: string };
} {
  if (!loaded || !tickets) return null;
  const openTickets = tickets.filter((t) => !["Resolved", "Closed", "Completed"].includes(text(t.status)));
  const queueMap = new Map<string, { queue: string; open: number; overdue: number }>();
  const escalations: { id: number; queue: string; priority: string; level: number; label: string }[] = [];
  let overdue = 0;
  let dueSoon = 0;
  let deadlineUnknown = 0;
  for (const t of openTickets) {
    const queue = text(t.queue) || text(t.role) || "Unassigned queue";
    const priority = text(t.priority) || "Normal";
    const sla = HELP_SLA_HOURS[priority] ?? 72;
    const created = timeOf(t.created_at);
    const due = Number.isFinite(timeOf(t.due_at))
      ? timeOf(t.due_at)
      : Number.isFinite(created)
        ? created + sla * HOUR
        : NaN;
    const row = queueMap.get(queue) ?? { queue, open: 0, overdue: 0 };
    row.open++;
    if (!Number.isFinite(due)) {
      deadlineUnknown++;
    } else if (nowMs > due) {
      overdue++;
      row.overdue++;
      const level = nowMs > due + sla * HOUR ? 3 : 2;
      escalations.push({
        id: t.id,
        queue,
        priority,
        level,
        label: level === 3 ? "Escalate to the platform admin now." : "Escalate to the queue supervisor.",
      });
    } else if (due - nowMs <= Math.max(4 * HOUR, sla * HOUR * 0.25)) {
      dueSoon++;
      escalations.push({ id: t.id, queue, priority, level: 1, label: "Due soon. The queue lead should check it today." });
    }
    queueMap.set(queue, row);
  }
  const scores = tickets
    .map((t) => num(t.satisfaction))
    .filter((s) => Number.isFinite(s) && s >= 1 && s <= 5);
  return {
    open: openTickets.length,
    overdue,
    dueSoon,
    deadlineUnknown,
    queues: [...queueMap.values()].sort((a, b) => a.queue.localeCompare(b.queue)),
    escalations: escalations.sort((a, b) => b.level - a.level || a.id - b.id),
    satisfaction: {
      responses: scores.length,
      average:
        scores.length >= PUBLIC_MIN_COUNT
          ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
          : null,
      label:
        scores.length === 0
          ? "No satisfaction answers recorded yet, so no score is claimed."
          : scores.length < 5
            ? "Too few answers yet to judge fairly."
            : "Average of recorded answers only.",
    },
  };
}

/* ---------- item 39: message centre templates and delivery proof ---------- */

export const ALLOWED_TEMPLATE_FIELDS = ["name", "reference", "service", "institution"];

export function messageTemplateProblems(title: string, body: string): string[] {
  const problems: string[] = [];
  if (text(title).length < 3) problems.push("Give the template a clear name.");
  if (text(body).length < 10) problems.push("Write the message in plain words, at least a short sentence.");
  if (text(body).length > 1000) problems.push("Keep the template under 1000 characters, so citizens actually read it.");
  problems.push(...messageSecretProblems(body));
  /* Every brace group must be exactly one allowed field. Variants
     like {name123} or {pickup-code} refuse, and so does a stray
     unmatched brace. */
  const braceGroups = [...text(body).matchAll(/\{([^{}]*)\}/g)].map((m) => (m[1] ?? "").trim().toLowerCase());
  for (const f of braceGroups) {
    if (!ALLOWED_TEMPLATE_FIELDS.includes(f)) {
      problems.push(`The field {${f}} is not allowed. Templates may only use name, reference, service and institution.`);
    }
  }
  if (text(body).replace(/\{[^{}]*\}/g, "").includes("{") || text(body).replace(/\{[^{}]*\}/g, "").includes("}")) {
    problems.push("This template has an unmatched brace. Fix the field before saving.");
  }
  return problems;
}

export interface DeliveryRecord {
  direction?: string;
  channel?: string;
  sent_at?: string;
  delivered_at?: string;
  read_at?: string;
  failed_at?: string;
  provider_ref?: string;
}

export function deliveryProofState(record: DeliveryRecord | null | undefined): {
  state: "draft" | "sent, no proof" | "delivered" | "read" | "failed" | "proof not trusted";
  label: string;
} {
  const r = record ?? {};
  const sent = timeOf(r.sent_at);
  const delivered = timeOf(r.delivered_at);
  const read = timeOf(r.read_at);
  const failed = timeOf(r.failed_at);
  if (!Number.isFinite(sent) && !Number.isFinite(delivered) && !Number.isFinite(read) && !Number.isFinite(failed)) {
    return { state: "draft", label: "Draft only. Nothing has been sent." };
  }
  /* The full ordered chain is required: sent, then delivered, then
     read, each with provider proof. A delivered or read time with
     no sent record invents proof and is not trusted. */
  if ((Number.isFinite(delivered) || Number.isFinite(read)) && !Number.isFinite(sent)) {
    return { state: "proof not trusted", label: "Delivery or read is claimed with no sent record, so this proof is not trusted." };
  }
  if (Number.isFinite(read) && !Number.isFinite(delivered)) {
    return { state: "proof not trusted", label: "Read is claimed with no delivery record, so this proof is not trusted." };
  }
  if (Number.isFinite(failed) && Number.isFinite(sent) && failed < sent) {
    return { state: "proof not trusted", label: "The failure time is before the sent time, so this proof is not trusted." };
  }
  if (Number.isFinite(failed)) return { state: "failed", label: "Delivery failed. The citizen has not received this." };
  if (!text(r.provider_ref)) {
    return { state: "sent, no proof", label: "Sending is claimed but no provider proof is recorded, so delivery is not claimed." };
  }
  if (Number.isFinite(delivered) && delivered < sent) {
    return { state: "proof not trusted", label: "The delivery time is before the sent time, so this proof is not trusted." };
  }
  if (Number.isFinite(read) && Number.isFinite(delivered) && read < delivered) {
    return { state: "proof not trusted", label: "The read time is before the delivery time, so this proof is not trusted." };
  }
  if (Number.isFinite(read)) return { state: "read", label: "Provider proof shows it was read." };
  if (Number.isFinite(delivered)) return { state: "delivered", label: "Provider proof shows it was delivered. Read is not claimed." };
  return { state: "sent, no proof", label: "Sent with a provider reference. Delivery proof has not come back yet." };
}

export function messageCentreSummary(
  records: DeliveryRecord[] | null | undefined,
  loaded: boolean,
): null | { inbox: number; sent: number; delivered: number; read: number; failed: number; noProof: number } {
  if (!loaded || !records) return null;
  const out = { inbox: 0, sent: 0, delivered: 0, read: 0, failed: 0, noProof: 0 };
  for (const r of records) {
    if (text(r.direction) === "inbox") out.inbox++;
    else out.sent++;
    const s = deliveryProofState(r).state;
    if (s === "delivered") out.delivered++;
    else if (s === "read") out.read++;
    else if (s === "failed") out.failed++;
    else if (s === "sent, no proof" || s === "proof not trusted") out.noProof++;
  }
  return out;
}

/* ---------- item 40: automation builder ---------- */

export interface AutomationRule {
  kind: string;
  enabled?: boolean;
  delayHours: number;
  channel: string;
  templateBody: string;
  maxReminders?: number;
}

export const AUTOMATION_KINDS = ["incomplete_reminder", "appointment_reminder", "bring_documents"];

export function automationRuleProblems(rule: AutomationRule | null | undefined): string[] {
  const r = rule ?? { kind: "", delayHours: NaN, channel: "", templateBody: "" };
  const problems: string[] = [];
  if (!AUTOMATION_KINDS.includes(text(r.kind))) {
    problems.push("Choose a rule kind: incomplete reminder, appointment reminder, or bring your documents.");
  }
  const delay = num(r.delayHours);
  if (!Number.isFinite(delay) || delay < 1 || delay > 720) {
    problems.push("Set the timing between 1 hour and 30 days.");
  }
  if (!["in_app", "email", "sms"].includes(text(r.channel))) {
    problems.push("Choose a channel that is wired: in app, email or SMS. Other channels are not claimed as working.");
  }
  const max = num(r.maxReminders ?? 3);
  if (!Number.isFinite(max) || max < 1 || max > 5) {
    problems.push("Cap reminders between 1 and 5, so citizens are never spammed.");
  }
  problems.push(...messageTemplateProblems("Automation message", r.templateBody));
  if (text(r.kind) === "bring_documents" && !/\bdocument/i.test(text(r.templateBody))) {
    problems.push("A bring your documents rule must say which documents to bring, in plain words.");
  }
  return problems;
}

export function automationDue(
  rule: AutomationRule,
  app: ControlApplication,
  nowMs: number,
  context?: { appointmentAt?: string; appointmentStatus?: string; remindersSent?: number; documentsMissing?: number } | null,
): { due: boolean; dueAt: string; reason: string } {
  const problems = automationRuleProblems(rule);
  if (problems.length > 0) return { due: false, dueAt: "", reason: `Rule is not valid: ${problems[0]}` };
  if (rule.enabled !== true) return { due: false, dueAt: "", reason: "Rule is switched off. A draft rule never sends." };
  if (!Number.isFinite(nowMs)) return { due: false, dueAt: "", reason: "The current time is not recorded, so nothing is due." };
  const sent = num(context?.remindersSent ?? 0);
  if (!Number.isFinite(sent) || sent < 0) {
    return { due: false, dueAt: "", reason: "The reminders already sent count is not recorded, so the cap cannot be checked and nothing sends." };
  }
  if (sent >= (rule.maxReminders ?? 3)) {
    return { due: false, dueAt: "", reason: "The reminder cap for this citizen is reached." };
  }
  if (isCompleted(app)) return { due: false, dueAt: "", reason: "The application is completed." };
  const delayMs = rule.delayHours * HOUR;
  if (rule.kind === "incomplete_reminder") {
    if (text(app.status) !== "More information needed") {
      return { due: false, dueAt: "", reason: "Only applications waiting for more information get this reminder." };
    }
    const since = timeOf(app.updated_at);
    if (!Number.isFinite(since)) return { due: false, dueAt: "", reason: "The waiting start time is not recorded." };
    const dueAt = since + delayMs;
    return {
      due: nowMs >= dueAt,
      dueAt: new Date(dueAt).toISOString(),
      reason: nowMs >= dueAt ? "Waiting longer than the rule timing." : "Not waiting long enough yet.",
    };
  }
  const appt = timeOf(context?.appointmentAt);
  if (!Number.isFinite(appt)) return { due: false, dueAt: "", reason: "No appointment time is recorded." };
  if (text(context?.appointmentStatus) && text(context?.appointmentStatus) !== "Booked") {
    return { due: false, dueAt: "", reason: "The appointment is not booked." };
  }
  if (rule.kind === "bring_documents" && !(num(context?.documentsMissing) > 0)) {
    return { due: false, dueAt: "", reason: "No missing documents are recorded, so no bring documents reminder." };
  }
  const dueAt = appt - delayMs;
  return {
    due: nowMs >= dueAt && nowMs < appt,
    dueAt: new Date(dueAt).toISOString(),
    reason: nowMs >= appt ? "The appointment time has passed." : nowMs >= dueAt ? "Inside the reminder window." : "Too early for this reminder.",
  };
}

/* ---------- items 41 and 42: public reporting and county care board ---------- */

export const PUBLIC_MIN_COUNT = 5;
export const COUNTY_MIN_SAMPLE = 10;

function suppressed(count: number): { count: number | null; label: string } {
  return count < PUBLIC_MIN_COUNT
    ? { count: null, label: `Fewer than ${PUBLIC_MIN_COUNT}, hidden to protect privacy` }
    : { count, label: String(count) };
}

function groupCounts(values: string[]): { label: string; count: number | null; display: string }[] {
  const map = new Map<string, number>();
  for (const v of values) map.set(v, (map.get(v) ?? 0) + 1);
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, count]) => {
      const s = suppressed(count);
      return { label, count: s.count, display: s.label };
    });
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const v = sorted.length % 2 ? sorted[mid] : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  return Math.round((v ?? 0) * 10) / 10;
}

export function publicReport(
  applications: ControlApplication[] | null | undefined,
  payments: ControlPayment[] | null | undefined,
  loaded: boolean,
  nowMs: number,
): null | {
  totalApplications: string;
  completed: string;
  backlogOpen: string;
  oldestBacklogDays: number | null;
  medianDaysToComplete: number | null;
  confirmedRevenue: number | null;
  byCounty: { label: string; count: number | null; display: string }[];
  byInstitution: { label: string; count: number | null; display: string }[];
  byService: { label: string; count: number | null; display: string }[];
  byStatus: { label: string; count: number | null; display: string }[];
  privacy: string;
} {
  if (!loaded || !applications || !payments) return null;
  const completed = applications.filter(isCompleted);
  const open = applications.filter((a) => !isCompleted(a));
  const completeDays = completed
    .map((a) => (timeOf(a.updated_at) - timeOf(a.created_at)) / DAY)
    .filter((d) => Number.isFinite(d) && d >= 0);
  const oldest = open
    .map((a) => (nowMs - timeOf(a.created_at)) / DAY)
    .filter((d) => Number.isFinite(d) && d >= 0);
  return {
    totalApplications: suppressed(applications.length).label,
    completed: suppressed(completed.length).label,
    backlogOpen: suppressed(open.length).label,
    oldestBacklogDays: oldest.length && open.length >= PUBLIC_MIN_COUNT ? Math.floor(Math.max(...oldest)) : null,
    medianDaysToComplete: completeDays.length >= PUBLIC_MIN_COUNT ? median(completeDays) : null,
    /* Revenue is suppressed in the data, not only the label, when
       the sample is small enough to identify one citizen payment. */
    confirmedRevenue:
      applications.length >= PUBLIC_MIN_COUNT &&
      payments.filter((p) => text(p.status) === "Confirmed" && num(p.amount) > 0).length >= PUBLIC_MIN_COUNT
        ? payments
            .filter((p) => text(p.status) === "Confirmed" && num(p.amount) > 0)
            .reduce((sum, p) => sum + num(p.amount), 0)
        : null,
    byCounty: groupCounts(applications.map(countyOfApplication)),
    byInstitution: groupCounts(applications.map((a) => text(a.institution) || "Not recorded")),
    byService: groupCounts(applications.map((a) => text(a.service_name) || "Not recorded")),
    byStatus: groupCounts(applications.map((a) => text(a.status) || "Not recorded")),
    privacy: `Counts under ${PUBLIC_MIN_COUNT} are hidden, and revenue is hidden until at least ${PUBLIC_MIN_COUNT} applications and ${PUBLIC_MIN_COUNT} confirmed payments are loaded. No citizen name, reference, phone or code is in this report.`,
  };
}

export function countyCareBoard(
  applications: ControlApplication[] | null | undefined,
  loaded: boolean,
): null | {
  minimumSample: number;
  excluded: number | null;
  rows: {
    county: string;
    total: number | null;
    completed: number | null;
    completionShare: number | null;
    medianDaysToComplete: number | null;
    ratingAverage: number | null;
    ratingResponses: number | null;
    eligible: boolean;
    label: string;
  }[];
  note: string;
} {
  if (!loaded || !applications) return null;
  const map = new Map<string, ControlApplication[]>();
  let excluded = 0;
  for (const app of applications) {
    const county = countyOfApplication(app);
    if (county === "Diaspora" || county === "Not recorded") {
      excluded++;
      continue;
    }
    map.set(county, [...(map.get(county) ?? []), app]);
  }
  const rows = [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([county, apps]) => {
      const completed = apps.filter(isCompleted);
      const ratings = apps
        .map((a) => num(a.rating ?? a.satisfaction))
        .filter((r) => Number.isFinite(r) && r >= 1 && r <= 5);
      const eligible = apps.length >= COUNTY_MIN_SAMPLE;
      const days = completed
        .map((a) => (timeOf(a.updated_at) - timeOf(a.created_at)) / DAY)
        .filter((d) => Number.isFinite(d) && d >= 0);
      return {
        county,
        /* Small county totals are suppressed in the data itself. */
        total: eligible ? apps.length : null,
        completed: eligible ? completed.length : null,
        completionShare: eligible ? Math.round((completed.length / apps.length) * 100) : null,
        medianDaysToComplete: eligible ? median(days) : null,
        ratingAverage:
          eligible && ratings.length >= PUBLIC_MIN_COUNT
            ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
            : null,
        ratingResponses: ratings.length >= PUBLIC_MIN_COUNT ? ratings.length : null,
        eligible,
        label: eligible
          ? "Care shown as completion, time and rating together."
          : `Too few applications yet to judge fairly. Needs ${COUNTY_MIN_SAMPLE}.`,
      };
    });
  return {
    minimumSample: COUNTY_MIN_SAMPLE,
    excluded: excluded >= PUBLIC_MIN_COUNT ? excluded : null,
    rows,
    note: "Counties are in name order, never ranked and never shamed by raw volume. Small counties are labelled, not scored.",
  };
}

/* ---------- item 43: fraud and abuse review flags ---------- */

export function fraudReviewFlags(
  applications: ControlApplication[] | null | undefined,
  payments: ControlPayment[] | null | undefined,
  loaded: boolean,
): null | {
  autoAction: "none";
  flags: { kind: string; references: string[]; detail: string; action: string }[];
  note: string;
} {
  if (!loaded || !applications || !payments) return null;
  const action = "Review by a person. No automatic punishment, block or accusation.";
  const flags: { kind: string; references: string[]; detail: string; action: string }[] = [];

  const openByPersonService = new Map<string, ControlApplication[]>();
  for (const app of applications) {
    if (isCompleted(app) || !Number.isFinite(num(app.profile_id))) continue;
    const key = `${app.profile_id}|${text(app.service_id) || text(app.service_name)}`;
    openByPersonService.set(key, [...(openByPersonService.get(key) ?? []), app]);
  }
  for (const group of openByPersonService.values()) {
    if (group.length > 1) {
      flags.push({
        kind: "possible duplicate application",
        references: group.map((a) => text(a.reference)),
        detail: "Same citizen and same service, more than one open application. It may be a restart, not abuse.",
        action,
      });
    }
  }

  const docOwners = new Map<number, Set<number>>();
  const docRefs = new Map<number, string[]>();
  for (const app of applications) {
    for (const id of documentIdList(app)) {
      const owners = docOwners.get(id) ?? new Set<number>();
      if (Number.isFinite(num(app.profile_id))) owners.add(num(app.profile_id));
      docOwners.set(id, owners);
      docRefs.set(id, [...(docRefs.get(id) ?? []), text(app.reference)]);
    }
    if (documentIdList(app).length === 0 && ["Ready for collection", "Completed"].includes(text(app.status))) {
      flags.push({
        kind: "finished without documents",
        references: [text(app.reference)],
        detail: "Status says finished but no document is attached. Check the record before trusting it.",
        action,
      });
    }
  }
  for (const [id, owners] of docOwners.entries()) {
    if (owners.size > 1) {
      flags.push({
        kind: "same document, different citizens",
        references: docRefs.get(id) ?? [],
        detail: "One document record appears under different citizens. It may be a family document or a filing mistake.",
        action,
      });
    }
  }

  const txnGroups = new Map<string, ControlPayment[]>();
  for (const p of payments) {
    const txn = text(p.transaction_ref);
    if (txn) txnGroups.set(txn, [...(txnGroups.get(txn) ?? []), p]);
  }
  for (const group of txnGroups.values()) {
    if (group.length > 1) {
      flags.push({
        kind: "same transaction reference twice",
        references: group.map((p) => text(p.application_ref)),
        detail: "One transaction reference is recorded more than once. Check for a double entry before any refund.",
        action,
      });
    }
  }

  const agentGroups = new Map<string, ControlApplication[]>();
  for (const app of applications) {
    const agent = text(app.agent_name);
    if (agent) agentGroups.set(agent, [...(agentGroups.get(agent) ?? []), app]);
  }
  for (const group of agentGroups.values()) {
    const refundRefs = new Set(
      payments.filter((p) => text(p.status) === "Refund requested").map((p) => text(p.application_ref)),
    );
    const refundCount = group.filter((a) => refundRefs.has(text(a.reference))).length;
    if (group.length >= 20 && refundCount >= 3) {
      flags.push({
        kind: "agent pattern to review",
        references: group.slice(0, 5).map((a) => text(a.reference)),
        detail: `One agent assisted ${group.length} loaded applications with ${refundCount} refund requests. Volume alone is not abuse, the pattern is what a person reviews.`,
        action,
      });
    }
  }

  const recon = paymentReconciliation(payments, applications, true);
  for (const f of recon?.flags ?? []) {
    flags.push({ kind: `payment mismatch: ${f.kind}`, references: [f.reference], detail: f.detail, action });
  }

  return {
    autoAction: "none",
    flags,
    note: "Every flag is a question for a person, with the citizen given a chance to explain. Nothing here blocks, fines or accuses automatically.",
  };
}

/* ---------- item 44: announcements, closures, emergency banners ---------- */

export interface BannerDraft {
  kind: string;
  title: string;
  body: string;
  startsAt?: string;
  endsAt?: string;
  adminConfirmed?: boolean;
  confirmWording?: string;
}

export function bannerProblems(banner: BannerDraft | null | undefined): string[] {
  const b = banner ?? { kind: "", title: "", body: "" };
  const problems: string[] = [];
  if (!["notice", "closure", "emergency"].includes(text(b.kind))) {
    problems.push("Choose a kind: notice, closure or emergency.");
  }
  if (text(b.title).length < 5) problems.push("Give the banner a clear title citizens understand at once.");
  if (text(b.body).length < 10) problems.push("Write what happened, who it affects and what citizens should do.");
  problems.push(...messageSecretProblems(b.body));
  const start = timeOf(b.startsAt);
  const end = timeOf(b.endsAt);
  if (text(b.startsAt) && !Number.isFinite(start)) problems.push("The start time is not a real date and time.");
  if (text(b.endsAt) && !Number.isFinite(end)) problems.push("The end time is not a real date and time.");
  if (Number.isFinite(start) && Number.isFinite(end) && end <= start) {
    problems.push("The end must be after the start.");
  }
  if (!Number.isFinite(end)) {
    problems.push("Every banner must have an end time, so no banner stays up past its cap.");
  }
  if (text(b.kind) === "emergency") {
    if (b.adminConfirmed !== true || text(b.confirmWording) !== "EMERGENCY") {
      problems.push("An emergency banner needs a Super Admin to confirm by typing EMERGENCY. It never goes live by accident.");
    }
    if (!Number.isFinite(start)) problems.push("An emergency banner must have a start time, so the 72 hour cap can be checked.");
    if (!Number.isFinite(end)) problems.push("An emergency banner must have an end time, so it cannot stay up forever.");
    if (Number.isFinite(start) && Number.isFinite(end) && end - start > 72 * HOUR) {
      problems.push("An emergency banner runs at most 72 hours. Post a fresh one if the emergency continues.");
    }
  }
  if (Number.isFinite(start) && Number.isFinite(end) && end - start > 90 * DAY) {
    problems.push("A banner runs at most 90 days. Post a fresh notice after that.");
  }
  return problems;
}

export function bannerState(
  banner: BannerDraft,
  nowMs: number,
): { state: "draft" | "scheduled" | "live" | "expired"; problems: string[]; label: string } {
  const problems = bannerProblems(banner);
  if (!Number.isFinite(nowMs)) {
    problems.push("The current time is not known, so this banner cannot go live.");
  }
  /* Caps also run from now, so a banner with no start, or a start
     long past, cannot stay live past its cap. */
  const endCap = timeOf(banner.endsAt);
  if (Number.isFinite(endCap) && Number.isFinite(nowMs)) {
    if (text(banner.kind) === "emergency" && endCap - nowMs > 72 * HOUR) {
      problems.push("An emergency banner runs at most 72 hours from now. Post a fresh one if the emergency continues.");
    }
    if (endCap - nowMs > 90 * DAY) {
      problems.push("A banner runs at most 90 days from now. Post a fresh notice after that.");
    }
  }
  if (problems.length > 0) return { state: "draft", problems, label: "Draft only. Fix the problems before this can show." };
  const start = timeOf(banner.startsAt);
  const end = timeOf(banner.endsAt);
  if (Number.isFinite(end) && nowMs >= end) return { state: "expired", problems: [], label: "Expired. Citizens no longer see it." };
  if (Number.isFinite(start) && nowMs < start) return { state: "scheduled", problems: [], label: "Scheduled. Citizens see it from the start time." };
  return { state: "live", problems: [], label: "Live in its window." };
}

/* ---------- item 45: training, tests, certification gate ---------- */

export interface TrainingRecord {
  lessonsCompleted?: number;
  lessonsTotal?: number;
  testScore?: number | null;
  passMark?: number;
  certifiedAt?: string;
  expiresAt?: string;
  guideVersion?: string;
  currentGuideVersion?: string;
}

export function trainingGate(
  record: TrainingRecord | null | undefined,
  nowMs: number,
): {
  state: "not started" | "in training" | "test not passed" | "certified" | "expired" | "refresher needed";
  canAccessLive: boolean;
  blockers: string[];
  expiresAt: string;
} {
  const r = record ?? {};
  const blockers: string[] = [];
  if (!Number.isFinite(nowMs)) {
    blockers.push("The current time is not known, so certification is not claimed.");
  }
  const total = num(r.lessonsTotal);
  const done = num(r.lessonsCompleted);
  const passMark = Number.isFinite(num(r.passMark)) ? num(r.passMark) : 80;
  if (passMark < 50 || passMark > 100) {
    blockers.push("The pass mark is not a sane percentage between 50 and 100, so certification is not claimed.");
  }
  const score = num(r.testScore);
  const certifiedAt = timeOf(r.certifiedAt);
  const explicitExpiry = timeOf(r.expiresAt);
  const expiresAtMs = Number.isFinite(explicitExpiry)
    ? explicitExpiry
    : text(r.expiresAt)
      ? NaN
      : Number.isFinite(certifiedAt)
        ? certifiedAt + 365 * DAY
        : NaN;
  const expiresAt = Number.isFinite(expiresAtMs) ? new Date(expiresAtMs).toISOString() : "";

  if (!Number.isFinite(total) || total < 1) blockers.push("The guide lesson count is not recorded.");
  else if (!Number.isFinite(done) || done < total) {
    blockers.push(`Lessons finished: ${Number.isFinite(done) ? done : 0} of ${total}. Finish every guide lesson first.`);
  }
  if (!Number.isFinite(score)) blockers.push("No test score is recorded. Watching guides alone is not certification.");
  else if (score < 0 || score > 100) blockers.push("The test score is not a real percentage.");
  else if (score < passMark) blockers.push(`Test score ${score} is under the pass mark ${passMark}. Study and retake.`);
  if (!Number.isFinite(certifiedAt)) {
    blockers.push("No certification date is recorded, so certification is not claimed.");
  } else if (certifiedAt > nowMs) {
    blockers.push("The certification date is in the future, so certification is not claimed.");
  }
  if (text(r.expiresAt) && !Number.isFinite(explicitExpiry)) {
    blockers.push("The expiry date is not a real date, so certification is not claimed.");
  } else if (Number.isFinite(explicitExpiry) && Number.isFinite(certifiedAt) && explicitExpiry <= certifiedAt) {
    blockers.push("The expiry date is not after the certification date, so certification is not claimed.");
  }
  if (Number.isFinite(done) && Number.isFinite(total) && done > total) {
    blockers.push("Lessons finished is more than the guide lesson count, so the record is not trusted.");
  }
  if (text(r.currentGuideVersion) && text(r.guideVersion) !== text(r.currentGuideVersion)) {
    blockers.push("The guides changed since this certification. A short refresher is needed.");
  }
  const expired = Number.isFinite(expiresAtMs) && nowMs >= expiresAtMs;
  if (expired) blockers.push("Certification has expired. Retake the test to renew.");

  let state: ReturnType<typeof trainingGate>["state"];
  if (blockers.length === 0) state = "certified";
  else if (expired && Number.isFinite(certifiedAt)) state = "expired";
  else if (text(r.currentGuideVersion) && Number.isFinite(certifiedAt) && text(r.guideVersion) !== text(r.currentGuideVersion)) state = "refresher needed";
  else if (Number.isFinite(score) && score < passMark) state = "test not passed";
  else if (Number.isFinite(done) && done > 0) state = "in training";
  else state = "not started";
  return { state, canAccessLive: blockers.length === 0, blockers, expiresAt };
}
