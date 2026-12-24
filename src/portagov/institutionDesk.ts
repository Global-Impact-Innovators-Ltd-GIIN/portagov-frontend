/* Institution items 21 to 23: officer queue, case workspace and the
   four eyes rule. Pure helpers, tested without a browser. Everything
   here reads only real application fields: waiting time from the
   submitted time, county from the application details where recorded,
   risk flags from duplicate, billing, proxy, channel and document
   facts. Nothing is invented: where a fact is not recorded, the
   wording says so plainly. */

export interface DeskApplication {
  id: number;
  reference: string;
  profile_id: number;
  applicant_name: string;
  service_id: string;
  service_name: string;
  institution: string;
  status: string;
  priority: string;
  billing_number: string;
  billing_status: string;
  amount_paid: number;
  total_due: number;
  channel: string;
  diaspora_country: string;
  collection_choice: string;
  embassy: string;
  proxy_name: string;
  proxy_code: string;
  agent_name: string;
  details: string;
  document_ids: string;
  created_at: string;
}

export const DESK_WAITING_STATUSES = [
  "Received by institution",
  "In review at institution",
] as const;

export function waitingHours(app: DeskApplication, nowMs: number): number {
  const t = new Date(app.created_at).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, (nowMs - t) / 3600000);
}

export function isUrgentCase(app: DeskApplication, nowMs: number): boolean {
  if (app.priority === "Emergency" || app.priority === "Fast-track") return true;
  return waitingHours(app, nowMs) >= 48;
}

export function documentCount(app: DeskApplication): number {
  try {
    const v: unknown = JSON.parse(app.document_ids || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "number").length : 0;
  } catch {
    return 0;
  }
}

/* County where the application recorded it. Diaspora cases show the
   country. Where nothing was recorded, say so: never guess a county. */
export function caseCounty(app: DeskApplication): string {
  if (app.channel === "Diaspora" && app.diaspora_country.trim()) {
    return app.diaspora_country.trim();
  }
  try {
    const v: unknown = JSON.parse(app.details || "[]");
    if (Array.isArray(v)) {
      for (const row of v) {
        if (
          row &&
          typeof row === "object" &&
          typeof (row as { label?: unknown }).label === "string" &&
          typeof (row as { value?: unknown }).value === "string"
        ) {
          const label = (row as { label: string }).label.trim().toLowerCase();
          const value = (row as { value: string }).value.trim();
          if ((label === "county" || label === "residence county") && value) {
            return value;
          }
        }
      }
    }
  } catch {
    /* fall through to the honest label */
  }
  return "County not recorded";
}

export interface RiskFlag {
  key: string;
  label: string;
}

/* Risk flags an officer must see before touching the case. Billing is
   exact: only the exact value Paid counts as paid, so Not confirmed
   and Part paid still flag. */
export function riskFlags(
  app: DeskApplication,
  siblings: DeskApplication[],
  nowMs: number,
): RiskFlag[] {
  const flags: RiskFlag[] = [];
  const duplicate = siblings.find(
    (a) =>
      a.id !== app.id &&
      a.profile_id === app.profile_id &&
      a.service_id === app.service_id &&
      a.status !== "Completed",
  );
  if (duplicate) {
    flags.push({
      key: "duplicate",
      label: `Duplicate open case ${duplicate.reference} for this citizen and service`,
    });
  }
  if (app.total_due > 0 && app.billing_status.trim() !== "Paid") {
    flags.push({
      key: "billing",
      label: `Billing not confirmed paid: ${app.billing_status || "no status recorded"}`,
    });
  }
  if (waitingHours(app, nowMs) >= 48) {
    flags.push({ key: "waiting", label: "Waiting over 48 hours" });
  }
  if (app.priority === "Emergency" || app.priority === "Fast-track") {
    flags.push({ key: "priority", label: `${app.priority} priority` });
  }
  if (app.proxy_name.trim()) {
    flags.push({
      key: "proxy",
      label: `Another person collects: ${app.proxy_name.trim()}`,
    });
  }
  if (app.channel === "Diaspora") {
    flags.push({
      key: "diaspora",
      label: app.diaspora_country.trim()
        ? `Diaspora case from ${app.diaspora_country.trim()}`
        : "Diaspora case",
    });
  }
  if (app.agent_name.trim()) {
    flags.push({
      key: "agent",
      label: `Agent assisted by ${app.agent_name.trim()}`,
    });
  }
  if (documentCount(app) === 0) {
    flags.push({ key: "documents", label: "No documents attached yet" });
  }
  if (app.status === "More information needed") {
    flags.push({
      key: "correction",
      label: "Correction already requested from the citizen",
    });
  }
  return flags;
}

export interface QueueFilter {
  county: string;
  service: string;
  risk: string;
  urgentOnly: boolean;
  search: string;
}

export const EMPTY_QUEUE_FILTER: QueueFilter = {
  county: "",
  service: "",
  risk: "",
  urgentOnly: false,
  search: "",
};

export function filterQueue<T extends DeskApplication>(
  apps: T[],
  filter: QueueFilter,
  nowMs: number,
): T[] {
  const search = filter.search.trim().toLowerCase();
  return apps.filter((app) => {
    if (filter.county && caseCounty(app) !== filter.county) return false;
    if (filter.service && app.service_name !== filter.service) return false;
    if (filter.urgentOnly && !isUrgentCase(app, nowMs)) return false;
    if (
      filter.risk &&
      !riskFlags(app, apps, nowMs).some((f) => f.key === filter.risk)
    ) {
      return false;
    }
    if (search) {
      const hay =
        `${app.reference} ${app.applicant_name} ${app.service_name} ${caseCounty(app)}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

/* Urgent first, then the person who has waited longest. */
export function sortQueue<T extends DeskApplication>(
  apps: T[],
  nowMs: number,
): T[] {
  return [...apps].sort((x, y) => {
    const ux = isUrgentCase(x, nowMs) ? 0 : 1;
    const uy = isUrgentCase(y, nowMs) ? 0 : 1;
    if (ux !== uy) return ux - uy;
    return x.created_at.localeCompare(y.created_at);
  });
}

export function queueSummary(
  apps: DeskApplication[],
  nowMs: number,
): { waiting: number; urgent: number; flagged: number; longestWaitHours: number } {
  return {
    waiting: apps.length,
    urgent: apps.filter((a) => isUrgentCase(a, nowMs)).length,
    flagged: apps.filter((a) => riskFlags(a, apps, nowMs).length > 0).length,
    longestWaitHours:
      apps.length > 0
        ? Math.floor(Math.max(...apps.map((a) => waitingHours(a, nowMs))))
        : 0,
  };
}

/* ---------- item 22: case workspace checklist and decisions ---------- */

export interface ChecklistItem {
  label: string;
  ok: boolean;
  detail: string;
}

export interface ChecklistOptions {
  siblingsLoaded: boolean;
  siblingsLimit: number;
  attestedRequirements: string[];
}

export function caseChecklist(
  app: DeskApplication,
  requirements: string[],
  siblings: DeskApplication[],
  nowMs: number,
  options: ChecklistOptions = {
    siblingsLoaded: true,
    siblingsLimit: 200,
    attestedRequirements: [],
  },
): ChecklistItem[] {
  const docs = documentCount(app);
  const flags = riskFlags(app, siblings, nowMs);
  const duplicate = flags.some((f) => f.key === "duplicate");
  const paid = app.total_due <= 0 || app.billing_status.trim() === "Paid";
  const unattested = requirements.filter(
    (r) => !options.attestedRequirements.includes(r),
  );
  const documentsOk = docs > 0 && unattested.length === 0;
  const siblingsCapped =
    options.siblingsLoaded && siblings.length >= options.siblingsLimit;
  return [
    {
      label: "Documents checked, every requirement",
      ok: documentsOk,
      detail:
        docs === 0
          ? "No documents attached yet. Request a correction instead of approving."
          : unattested.length > 0
            ? `${docs} document${docs === 1 ? "" : "s"} attached, but these requirements are not checked yet: ${unattested.join("; ")}. Open each document side by side and tick every requirement before approving. One document never covers a list of requirements by itself.`
            : `${docs} document${docs === 1 ? "" : "s"} attached and every listed requirement ticked as checked: ${requirements.join("; ") || "no listed requirements"}.`,
    },
    {
      label: "Billing confirmed paid",
      ok: paid,
      detail: paid
        ? app.total_due > 0
          ? `Billing ${app.billing_number} is Paid, $${app.amount_paid} of $${app.total_due}.`
          : "This service is free, so it counts as paid at once."
        : `Billing ${app.billing_number || "not issued yet"} is ${app.billing_status || "not recorded"}, $${app.amount_paid} of $${app.total_due}. Do not approve until it is confirmed paid.`,
    },
    {
      label: "Duplicate check done",
      ok: options.siblingsLoaded && !duplicate && !siblingsCapped,
      detail: !options.siblingsLoaded
        ? "The institution case list has not loaded successfully yet, so the duplicate check has not been done. Approval waits until it loads. Nothing is claimed as checked."
        : duplicate
          ? "This citizen already has another open case for this service among the cases loaded for this desk. Check it before processing twice."
          : siblingsCapped
            ? `Only the ${options.siblingsLimit} most recent institution cases loaded, so older cases were not checked for a duplicate. Approval is blocked until the duplicate check can cover the full list.`
            : `No other open case for this citizen and service among the ${siblings.length} institution cases loaded for this desk.`,
    },
    {
      label: "Collection plan clear",
      ok: !app.proxy_name.trim() || Boolean(app.proxy_code.trim()),
      detail: app.proxy_name.trim()
        ? app.proxy_code.trim()
          ? `Collected by ${app.proxy_name.trim()}. A consent code is recorded on the case. Check their identity and the code at pickup.`
          : `Collected by ${app.proxy_name.trim()}, but no consent code is recorded on the case. Do not approve until the citizen records one.`
        : app.channel === "Diaspora"
          ? `Diaspora collection${app.embassy.trim() ? ` through ${app.embassy.trim()}` : ""}. Keep the embassy space updated.`
          : "The citizen collects in person with ID and the pickup code.",
    },
  ];
}

export type CaseDecision = "approve" | "reject" | "correction";

/* A decision the citizen can act on: rejection always carries a
   reason, a correction always names exactly what is missing, and
   approval is refused while the checklist has a failing item. */
export function validateCaseDecision(input: {
  decision: CaseDecision;
  reason: string;
  missing: string;
  checklist: ChecklistItem[];
}): { ok: boolean; message: string } {
  if (input.decision === "reject" && input.reason.trim().length < 10) {
    return {
      ok: false,
      message:
        "Write the reason for refusing, in plain words the citizen can act on. A refusal with no reason is never sent.",
    };
  }
  if (input.decision === "correction" && input.missing.trim().length < 5) {
    return {
      ok: false,
      message:
        "Name exactly what is missing or wrong, so the citizen fixes it one time.",
    };
  }
  if (input.decision === "approve") {
    const failing = input.checklist.filter((item) => !item.ok);
    if (failing.length > 0) {
      return {
        ok: false,
        message: `Not ready to approve: ${failing.map((item) => item.label.toLowerCase()).join(", ")}. Fix that first, or request a correction.`,
      };
    }
  }
  return { ok: true, message: "" };
}

/* ---------- item 23: four eyes rule ---------- */

/* Sensitive approvals need a second officer: emergency and fast
   track priority, another person collecting, a duplicate open case,
   embassy delivery, or a high fee. The reason is shown to the
   officer, never hidden. */
export function sensitiveReasons(
  app: DeskApplication,
  siblings: DeskApplication[],
  nowMs: number,
): string[] {
  const reasons: string[] = [];
  if (app.priority === "Emergency" || app.priority === "Fast-track") {
    reasons.push(`${app.priority} priority`);
  }
  if (app.proxy_name.trim()) reasons.push("another person collects");
  if (riskFlags(app, siblings, nowMs).some((f) => f.key === "duplicate")) {
    reasons.push("duplicate open case");
  }
  if (app.channel === "Diaspora" || app.embassy.trim()) {
    reasons.push("embassy or diaspora delivery");
  }
  if (app.total_due >= 50) reasons.push(`fee of $${app.total_due}`);
  return reasons;
}

export function fourEyesCheck(input: {
  sensitive: boolean;
  firstOfficer: string;
  secondOfficer: string;
  secondChecked: boolean;
}): { ok: boolean; message: string } {
  if (!input.sensitive) return { ok: true, message: "" };
  if (!input.firstOfficer.trim()) {
    return {
      ok: false,
      message:
        "Four eyes: the approving officer identity is not known on this desk, so a sensitive approval cannot be checked. Sign in again so your name is recorded, then name a different second officer.",
    };
  }
  const first = input.firstOfficer.trim().toLowerCase();
  const second = input.secondOfficer.trim().toLowerCase();
  if (!second) {
    return {
      ok: false,
      message:
        "Four eyes: this is a sensitive approval, so a second officer must check the case before it can be approved.",
    };
  }
  if (first && second === first) {
    return {
      ok: false,
      message:
        "Four eyes: the second officer must be a different person from the officer approving. The same officer cannot check their own approval.",
    };
  }
  if (!input.secondChecked) {
    return {
      ok: false,
      message:
        "Four eyes: the second officer must tick that they checked the documents and the checklist side by side.",
    };
  }
  return { ok: true, message: "" };
}

export function fourEyesNote(
  firstOfficer: string,
  secondOfficer: string,
  reasons: string[],
): string {
  return `Four eyes approval: first officer ${firstOfficer.trim()}, second officer ${secondOfficer.trim()} checked the documents and checklist. Sensitive because: ${reasons.join(", ")}.`;
}
