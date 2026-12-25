/* Institution items 27 to 29: pickup desk, institution messaging
   and the daily institution summary. Pure helpers, tested without a
   browser. Backend audit first: there is no backend endpoint for a
   pickup desk record, message templates, institution complaints or
   institution revenue. The real backend actions that exist are the
   status action (complete only from ready for collection), the
   direct message action and the request information action, so
   those carry the citizen facing record. Pickup attempts and
   templates stay on the officer device and the screens say so.
   Nothing here invents a number: where a feed does not exist, the
   summary says so instead of showing zero. */

export interface OpsApplication {
  id: number;
  reference: string;
  applicant_name: string;
  service_name: string;
  institution: string;
  status: string;
  released: boolean;
  pickup_code: string;
  proxy_name: string;
  proxy_code: string;
  billing_status: string;
  amount_paid: number;
  created_at: string;
  updated_at: string;
}

export const READY_STATUS = "Ready for collection";

/* ---------- item 27: pickup desk ---------- */

export type PickupLookup =
  | { ok: true; app: OpsApplication }
  | { ok: false; message: string };

/* A pickup code only ever opens a case that is exactly ready for
   collection at this institution. A code belonging to another
   institution, or to a case at any other status, gets the same
   plain refusal, so the desk never confirms what exists elsewhere.
   Until the real case list has loaded successfully, no code is
   checked at all. Two ready cases sharing one code block the desk
   instead of guessing which person is collecting. */
export function findPickupCase(
  apps: OpsApplication[],
  institution: string,
  enteredCode: string,
  loaded: boolean,
): PickupLookup {
  if (!loaded) {
    return {
      ok: false,
      message:
        "The institution case list has not loaded successfully yet, so no pickup code can be checked. Wait for the list, then scan again.",
    };
  }
  const code = enteredCode.trim();
  if (code.length < 4) {
    return { ok: false, message: "Scan or type the full pickup code first." };
  }
  const matches = apps.filter(
    (a) =>
      a.institution === institution &&
      a.released &&
      a.status === READY_STATUS &&
      a.pickup_code.trim() !== "" &&
      a.pickup_code.trim() === code,
  );
  if (matches.length === 0) {
    return {
      ok: false,
      message:
        "No case ready for collection at this institution matches that code. Do not hand anything over. Check the code with the citizen and record the failed pickup.",
    };
  }
  if (matches.length > 1) {
    return {
      ok: false,
      message:
        "More than one ready case at this institution carries that code, so collection is blocked. A supervisor must sort the duplicate codes before anything is handed over.",
    };
  }
  return { ok: true, app: matches[0] as OpsApplication };
}

export type CollectorKind = "citizen" | "proxy";

export interface PickupCheck {
  collectorKind: CollectorKind;
  collectorName: string;
  signatureName: string;
  idType: string;
  identityAttested: boolean;
  proxyCode: string;
}

function sameName(a: string, b: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  return norm(a) !== "" && norm(a) === norm(b);
}

/* Identity and signature here are officer attestation, honestly:
   the officer saw an ID and watched the collector sign by typing
   their full name. PortaGov does not claim a biometric check, and
   no ID number and no code is written into any record. A proxy
   collects only where the citizen recorded that proxy, with the
   consent code matching exactly. */
export function pickupCheckProblems(
  app: OpsApplication,
  check: PickupCheck,
): string[] {
  const problems: string[] = [];
  if (app.status !== READY_STATUS || !app.released) {
    problems.push(
      "This case is not exactly ready for collection at this institution, so it cannot be collected at the pickup desk.",
    );
  }
  if (!check.idType.trim()) {
    problems.push("Choose the ID type you saw.");
  }
  if (!check.identityAttested) {
    problems.push(
      "Tick the attestation only after you have seen the collector ID and matched the name yourself.",
    );
  }
  if (check.collectorKind === "proxy") {
    if (!app.proxy_name.trim()) {
      problems.push(
        "No proxy is recorded on this case, so only the citizen can collect. The citizen records a proxy on their application page first.",
      );
    } else {
      if (!sameName(check.collectorName, app.proxy_name)) {
        problems.push(
          "The collector name does not match the proxy the citizen recorded.",
        );
      }
      if (!app.proxy_code.trim() || check.proxyCode.trim() !== app.proxy_code.trim()) {
        problems.push("The proxy consent code does not match this case.");
      }
    }
  } else if (!sameName(check.collectorName, app.applicant_name)) {
    problems.push("The collector name does not match the applicant name on this case.");
  }
  if (!sameName(check.signatureName, check.collectorName)) {
    problems.push(
      "The collection signature must be the collector full name typed exactly as the collector name.",
    );
  }
  return problems;
}

/* The note that rides the real backend complete action. It records
   the attestation and never the pickup code, the proxy code or any
   ID number. */
export function pickupCompletionNote(
  app: OpsApplication,
  check: PickupCheck,
  officerName: string,
): string {
  const who =
    check.collectorKind === "proxy"
      ? `recorded proxy ${app.proxy_name.trim()}`
      : "the citizen";
  return (
    `Collected at the ${app.institution} pickup desk by ${who}. ` +
    `Officer ${officerName.trim() || "on duty"} attests the collector ID (${check.idType.trim()}) was seen and the name matched, ` +
    `and the collector signed by typed full name attestation. ` +
    `This is officer attestation, not a biometric check.`
  );
}

export const FAILED_PICKUP_REASONS = [
  "Pickup code did not match",
  "Collector ID did not match",
  "Proxy not recorded by the citizen",
  "Citizen came without ID",
  "Document not found at the desk",
  "Other",
] as const;

export function failedPickupProblems(
  reason: string,
  note: string,
  app?: Pick<OpsApplication, "pickup_code" | "proxy_code"> | null,
): string[] {
  const problems: string[] = [];
  if (!(FAILED_PICKUP_REASONS as readonly string[]).includes(reason)) {
    problems.push("Choose the reason this pickup failed.");
  }
  if (reason === "Other" && note.trim().length < 5) {
    problems.push("Write the failed pickup reason in plain words.");
  }
  /* The note rides the device log and the citizen message, so it is
     secret checked against the found case first: a note carrying
     the pickup code or proxy code is refused whole, and nothing is
     logged or sent. */
  problems.push(...messageSecretProblems(note, app));
  return problems;
}

/* Citizen facing failed pickup message for an identified case. It
   never repeats any code. */
export function failedPickupMessage(
  app: OpsApplication,
  reason: string,
  note: string,
): string {
  const detail = note.trim() ? ` ${note.trim()}` : "";
  return (
    `${app.institution}: collection for ${app.service_name} (${app.reference}) could not be completed today. ` +
    `Reason: ${reason.toLowerCase()}.${detail} ` +
    `Your document stays safe at the desk. Bring your ID and your pickup code when you come again.`
  );
}

export interface PickupAttempt {
  institution: string;
  reference: string;
  outcome: "collected" | "failed";
  reason: string;
  officer: string;
  at: string;
}

/* Device pickup log read back safely: only this institution rows,
   only the known fields. A stored row carrying a code field is
   dropped whole, so a code can never sit in the device log. */
export function parsePickupAttempts(
  raw: string | null,
  institution: string,
): PickupAttempt[] {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(v)) return [];
    return v
      .filter(
        (r): r is Record<string, unknown> =>
          !!r &&
          typeof r === "object" &&
          !("pickup_code" in r) &&
          !("proxy_code" in r) &&
          !("code" in r),
      )
      .map((r) => ({
        institution: String(r.institution ?? ""),
        reference: String(r.reference ?? ""),
        outcome: r.outcome === "collected" ? ("collected" as const) : ("failed" as const),
        reason: String(r.reason ?? ""),
        officer: String(r.officer ?? ""),
        at: String(r.at ?? ""),
      }))
      .filter((r) => r.institution === institution && r.reference !== "");
  } catch {
    return [];
  }
}

/* ---------- item 28: institution messaging ---------- */

/* No secret ever rides a template, a manual message or a correction
   request: not the case pickup code, not the proxy consent code,
   not a placeholder asking the system to insert one, and not a
   password or PIN. Telling the citizen to bring their pickup code
   is fine; writing the code itself is blocked. */
/* Any non alphanumeric separator between digits is removed before
   matching, so a code written with spaces, hyphens, dots, colons,
   semicolons or any other separator between digit groups, in any
   mix, is still the code and still refused. */
function squashDigitSeparators(text: string): string {
  return text.replace(/(\d)[^A-Za-z0-9]+(?=\d)/g, "$1");
}

export function messageSecretProblems(
  body: string,
  app?: Pick<OpsApplication, "pickup_code" | "proxy_code"> | null,
): string[] {
  const problems: string[] = [];
  const text = body.trim();
  const squashed = squashDigitSeparators(text);
  const pickup = app?.pickup_code.trim() ?? "";
  if (pickup && squashed.includes(squashDigitSeparators(pickup))) {
    problems.push("This message contains the pickup code. Remove it: codes are never sent in messages.");
  }
  const proxy = app?.proxy_code.trim() ?? "";
  if (proxy && squashed.includes(squashDigitSeparators(proxy))) {
    problems.push("This message contains the proxy consent code. Remove it: codes are never sent in messages.");
  }
  if (/\{\s*(pickup_?code|proxy_?code|consent_?code|code|otp|password|pin)\s*\}/i.test(text)) {
    problems.push("This message asks for a code or password to be inserted. Templates never carry codes or passwords.");
  }
  if (/\b(password|passcode|one[\s\-]?time[\s\-]?code|otp(?:\s+code)?|pin(?:\s+code)?)\b(?:[^.\n]{0,20}?\bis\b\s*[:=]?|\s*[:=\-])\s*\S/i.test(text) || /\b(pickup|proxy|consent|verification|security|access) code\b\s*(?:is|[:=\-])\s*(?!(?:needed|required)\b)\S/i.test(text)) {
    problems.push("This message looks like it shares a password, PIN or one time code. Remove it before sending.");
  }
  return problems;
}

export interface ReplyTemplate {
  id: number;
  institution: string;
  title: string;
  body: string;
}

const TEMPLATE_FIELDS: Record<string, (app: OpsApplication) => string> = {
  name: (app) => app.applicant_name,
  reference: (app) => app.reference,
  service: (app) => app.service_name,
  institution: (app) => app.institution,
};

/* A template only ever fills a case of its own institution, and
   only the four plain fields above are filled. Any other
   placeholder blocks the fill instead of reaching the citizen. */
export function fillTemplateForCase(
  template: ReplyTemplate,
  app: OpsApplication,
): { ok: true; body: string } | { ok: false; message: string } {
  if (template.institution !== app.institution) {
    return {
      ok: false,
      message: `That template belongs to ${template.institution}. Templates only fill cases of their own institution.`,
    };
  }
  const unknown = [...template.body.matchAll(/\{\s*([a-z_]+)\s*\}/gi)]
    .map((m) => (m[1] ?? "").toLowerCase())
    .filter((f) => !(f in TEMPLATE_FIELDS));
  if (unknown.length > 0) {
    return {
      ok: false,
      message: `That template carries a placeholder PortaGov will not fill: {${unknown[0]}}. Fix the template first.`,
    };
  }
  const body = template.body.replace(/\{\s*([a-z_]+)\s*\}/gi, (_m, f: string) =>
    (TEMPLATE_FIELDS[f.toLowerCase()] as (a: OpsApplication) => string)(app),
  );
  const secrets = messageSecretProblems(body, app);
  if (secrets.length > 0) return { ok: false, message: secrets[0] as string };
  return { ok: true, body };
}

export interface CorrectionDraft {
  ok: boolean;
  message: string;
  missing: string;
  deadline: string;
}

/* Automatic correction request: the officer ticks what is missing
   from the real service requirements and picks a deadline, and the
   exact citizen wording is composed from the case facts. Nothing
   is sent from here; the officer reads the draft and sends it
   through the existing request information action. A past deadline
   and an empty missing list both block. */
export function correctionRequestDraft(input: {
  app: OpsApplication;
  missingItems: string[];
  deadlineIso: string;
  todayIso: string;
}): CorrectionDraft {
  const items = [...new Set(input.missingItems.map((i) => i.trim()).filter(Boolean))];
  if (items.length === 0) {
    return {
      ok: false,
      message: "Tick at least one missing item from the service requirements first.",
      missing: "",
      deadline: input.deadlineIso,
    };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.deadlineIso) || input.deadlineIso < input.todayIso) {
    return {
      ok: false,
      message: "Pick a deadline date that is today or later.",
      missing: items.join("; "),
      deadline: input.deadlineIso,
    };
  }
  const missing = items.join("; ");
  /* Exactly the words the existing request information action
     sends the citizen, so the preview never promises more. */
  const message = `Missing: ${missing}. Deadline: ${input.deadlineIso}.`;
  const secrets = messageSecretProblems(message, input.app);
  if (secrets.length > 0) {
    return { ok: false, message: secrets[0] as string, missing, deadline: input.deadlineIso };
  }
  return { ok: true, message, missing, deadline: input.deadlineIso };
}

/* ---------- item 29: daily institution summary ---------- */

export interface DailyInstitutionSummary {
  institution: string;
  loadedCases: number;
  receivedToday: number;
  completedToday: number;
  stillWaiting: number;
  readyForCollection: number;
  overdueWaiting: number;
  readyUncollectedOver7Days: number;
  recordedPaidCompletedTodayUsd: number;
  recordedPaidLoadedUsd: number;
  complaints: null;
  complaintsNote: string;
}

const WAITING_STATUSES = [
  "Released to institution",
  "Received by institution",
  "In review at institution",
  "Appointment set",
  "More information needed",
] as const;

function sameLocalDay(iso: string, nowMs: number): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date(nowMs);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

/* Counted only from the real cases loaded on this desk for this
   institution. Until that list has loaded successfully there is no
   summary at all, never a row of zeros. Revenue is recorded paid
   money on those loaded cases only, billing status exactly Paid,
   and the completed today figure is the recorded paid value of
   cases completed today, because the case list carries no payment
   date and today revenue must not be invented. Complaints have no
   institution feed yet, so the count is null with the reason,
   never zero. Overdue means waiting over 48 hours, the same rule
   the officer queue uses for urgent. */
export function dailyInstitutionSummary(
  apps: OpsApplication[],
  institution: string,
  nowMs: number,
  loaded: boolean,
): DailyInstitutionSummary | null {
  if (!loaded) return null;
  const mine = apps.filter((a) => a.institution === institution && a.released);
  const waiting = mine.filter((a) =>
    (WAITING_STATUSES as readonly string[]).includes(a.status),
  );
  const completedToday = mine.filter(
    (a) => a.status === "Completed" && sameLocalDay(a.updated_at, nowMs),
  );
  const paid = (list: OpsApplication[]) =>
    list
      .filter((a) => a.billing_status.trim() === "Paid")
      .reduce((sum, a) => sum + (Number.isFinite(a.amount_paid) ? a.amount_paid : 0), 0);
  return {
    institution,
    loadedCases: mine.length,
    receivedToday: mine.filter((a) => sameLocalDay(a.created_at, nowMs)).length,
    completedToday: completedToday.length,
    stillWaiting: waiting.length,
    readyForCollection: mine.filter((a) => a.status === READY_STATUS).length,
    overdueWaiting: waiting.filter(
      (a) => nowMs - new Date(a.created_at).getTime() >= 48 * 3600000,
    ).length,
    readyUncollectedOver7Days: mine.filter(
      (a) =>
        a.status === READY_STATUS &&
        nowMs - new Date(a.updated_at).getTime() >= 7 * 24 * 3600000,
    ).length,
    recordedPaidCompletedTodayUsd: paid(completedToday),
    recordedPaidLoadedUsd: paid(mine),
    complaints: null,
    complaintsNote:
      "Complaints are held by PortaGov and this desk has no institution complaints feed yet, so no complaints number is shown rather than a made up zero.",
  };
}
