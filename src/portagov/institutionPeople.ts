/* Institution items 30 to 32: officer performance with a fairness
   guard, the embassy space, and the institution audit trail. Pure
   helpers, tested without a browser.

   Fairness guard, by design: officers are listed in name order,
   never ranked, never scored, and never sorted by raw count. Speed
   and quality always travel together, a small sample is labelled
   too small to judge, and waiting work is shown beside finished
   work so a hard queue is never read as a slow officer.

   Nothing here invents a feed. Performance is counted only from
   the audit entries and released cases actually loaded on the
   desk, and the screens state that limit. Where the audit feed
   does not load, no performance and no trail is claimed. */

export interface PeopleApplication {
  id: number;
  reference: string;
  applicant_name: string;
  service_name: string;
  institution: string;
  status: string;
  released: boolean;
  channel?: string;
  diaspora_country?: string;
  collection_choice?: string;
  embassy?: string;
  priority?: string;
  pickup_code?: string;
  proxy_code?: string;
  created_at: string;
  updated_at: string;
}

export interface AuditEntryLike {
  id: number;
  actor: string;
  institution: string;
  action: string;
  application_ref: string;
  created_at: string;
}

/* ---------- item 32: audit trail kinds and filtering ---------- */

export type AuditKind =
  | "viewed"
  | "changed"
  | "approved"
  | "rejected"
  | "correction"
  | "completed"
  | "exported"
  | "printed"
  | "message"
  | "other";

export const AUDIT_KINDS: { kind: AuditKind | "all"; label: string }[] = [
  { kind: "all", label: "Every action" },
  { kind: "viewed", label: "Viewed" },
  { kind: "changed", label: "Changed" },
  { kind: "approved", label: "Approved" },
  { kind: "rejected", label: "Rejected" },
  { kind: "correction", label: "Correction requested" },
  { kind: "completed", label: "Completed or collected" },
  { kind: "exported", label: "Exported or downloaded" },
  { kind: "printed", label: "Printed" },
  { kind: "message", label: "Message sent" },
  { kind: "other", label: "Other" },
];

export function auditKind(action: string): AuditKind {
  /* Normalise first: punctuation, hyphens, slashes and repeated
     spacing become single spaces, so Not-approved, Not: approved,
     Ready-for-collection and double spaced forms classify the
     same as their plain spaced forms. */
  const a = String(action || "")
    .toLowerCase()
    .replace(/n['\u2019]t\b/g, " not")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!a) return "other";
  /* A negated, refused, failed or revoked action never counts as
     the positive action it names. Not approved, no approval
     granted, approval refused, approved then revoked, collection
     failed, download refused and print failed are other, so a
     refusal or revocation can never feed the trail filter or
     officer performance as a positive decision. */
  if (
    /\bno longer\b/.test(a) ||
    /\b(un|non|dis)\s+(approved|approval|completed|complete|collected|collection|sent|delivered|printed|exported|downloaded|viewed)\b/.test(a) ||
    /\b(yet to be|still to be|to be)\s+(approved|completed|collected)\b/.test(a) ||
    /\bwithout\b[^.]*\b(approved|approval|completed|complete|collected|collection)\b/.test(a) ||
    /\bnot\s+\w+/.test(a) ||
    /\bno\s+(approval|approved|collection|completed|complete|message|export|download|print|correction|decision|action|record)\b/.test(a) ||
    /\b(never|none|unable|cannot|could not|failed|failure|fail|refused|refusal|denied|denial|unsuccessful|blocked|aborted|cancelled|canceled|unapproved|disapproved|incomplete|uncollected|undelivered|unsent|revoked|revoke|revoking|revocation|withdrawn|withdraw|rescinded|reversed|reversal|annulled|voided|recalled|overturned|invalidated|suspended|expired)\b/.test(a)
  ) {
    return "other";
  }
  if (/(more information|correction|request(ed)? (more )?information|information requested)/.test(a)) return "correction";
  /* A request or a pending state is not the action itself:
     approval requested and awaiting approval are not approved. */
  if (/\b(request|requested|requests|awaiting|pending)\b/.test(a)) return "other";
  if (/\b(viewed|opened|read)\b/.test(a)) return "viewed";
  if (/\bprinted\b/.test(a)) return "printed";
  if (/\b(exported|downloaded)\b/.test(a)) return "exported";
  if (/\b(rejected|rejection|declined|decline)\b/.test(a)) return "rejected";
  /* Ready for collection is an approval state, not a completed
     collection. Only a completed or collected case counts. */
  if (/\bapproved\b/.test(a) || /\bapproval (granted|given|recorded)\b/.test(a) || /ready for collection/.test(a)) return "approved";
  if (/\b(completed|complete|collected)\b/.test(a)) return "completed";
  if (/\b(message|messaged|replied|sent)\b/.test(a)) return "message";
  if (/\b(changed|updated|status|assigned|released|created|edited)\b/.test(a)) return "changed";
  return "other";
}

export function auditKindLabel(kind: AuditKind): string {
  return AUDIT_KINDS.find((k) => k.kind === kind)?.label ?? "Other";
}

/** The trail for one institution only. Another institution entry
    never shows here, whatever the feed returned. Search matches
    officer, action words and the application reference. Newest
    first, duplicate ids shown once.

    Scope is explicit and fails closed: a named institution shows
    that institution only, null is the platform console reading
    every institution on purpose, and an empty institution shows
    nothing rather than every institution. */
export function filterAuditTrail(
  entries: AuditEntryLike[],
  institution: string | null | undefined,
  query: string,
  kind: AuditKind | "all",
): AuditEntryLike[] {
  /* Undefined institution fails closed and shows nothing. Only an
     explicit null is the platform console reading every
     institution on purpose. */
  if (institution === undefined || !Array.isArray(entries)) return [];
  const q = String(query || "").trim().toLowerCase();
  const seen = new Set<number>();
  const scope = institution === null ? null : institution.trim();
  if (scope === "") return [];
  return entries
    .filter((e) => scope === null || e.institution === scope)
    .filter((e) => kind === "all" || auditKind(e.action) === kind)
    .filter(
      (e) =>
        !q ||
        e.actor.toLowerCase().includes(q) ||
        e.action.toLowerCase().includes(q) ||
        e.application_ref.toLowerCase().includes(q),
    )
    .filter((e) => {
      if (seen.has(e.id)) return false;
      seen.add(e.id);
      return true;
    })
    .sort((x, y) => y.created_at.localeCompare(x.created_at) || y.id - x.id);
}

export function auditTrailSummary(
  entries: AuditEntryLike[],
  institution: string | null | undefined,
  loaded: boolean,
): { total: number; officers: number; cases: number; kinds: Record<string, number> } | null {
  if (!loaded || !Array.isArray(entries)) return null;
  if (institution === undefined) return null;
  if (institution !== null && !institution.trim()) return null;
  const mine = filterAuditTrail(entries, institution, "", "all");
  const kinds: Record<string, number> = {};
  for (const e of mine) kinds[auditKind(e.action)] = (kinds[auditKind(e.action)] ?? 0) + 1;
  return {
    total: mine.length,
    officers: new Set(mine.map((e) => e.actor).filter(Boolean)).size,
    cases: new Set(mine.map((e) => e.application_ref).filter(Boolean)).size,
    kinds,
  };
}

/* ---------- item 30: officer performance, fairness guard ---------- */

export interface OfficerPerformance {
  officer: string;
  actions: number;
  casesTouched: number;
  decisions: number;
  approved: number;
  rejected: number;
  corrections: number;
  completed: number;
  correctionShare: number | null;
  medianDaysToComplete: number | null;
  waitingNow: number;
  urgentWaiting: number;
  smallSample: boolean;
}

const WAITING_STATUSES = ["Received by institution", "In review at institution"];

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  return Math.round(value * 10) / 10;
}

/** Speed and quality together, from the loaded audit entries and
    released cases of this institution only. Name order always:
    this list is for support and workload balance, never a league
    table, and no officer is punished by raw count alone. */
export function officerPerformance(
  cases: PeopleApplication[],
  entries: AuditEntryLike[],
  institution: string | null | undefined,
  nowMs: number,
  loaded: boolean,
): OfficerPerformance[] | null {
  if (!loaded || !institution?.trim()) return null;
  if (!Array.isArray(cases) || !Array.isArray(entries)) return null;
  const mine = cases.filter((a) => a.institution === institution && a.released);
  const caseByRef = new Map(mine.map((a) => [a.reference, a]));
  /* Only entries on a loaded released case of this institution
     count. An entry naming an unreleased case, another
     institution case, or a case that is not loaded never enters
     performance, whatever institution the entry itself carries. */
  const trail = filterAuditTrail(entries, institution, "", "all").filter(
    (e) => e.actor.trim() !== "" && caseByRef.has(e.application_ref),
  );

  /* Waiting work sits with the officer who last touched the case,
     the same rule as the officer queue. */
  const lastOfficerByRef = new Map<string, string>();
  for (const e of trail) {
    if (e.application_ref && !lastOfficerByRef.has(e.application_ref)) {
      lastOfficerByRef.set(e.application_ref, e.actor);
    }
  }

  const byOfficer = new Map<string, AuditEntryLike[]>();
  for (const e of trail) {
    byOfficer.set(e.actor, [...(byOfficer.get(e.actor) ?? []), e]);
  }

  return [...byOfficer.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([officer, own]) => {
      const kinds = own.map((e) => auditKind(e.action));
      const approved = kinds.filter((k) => k === "approved").length;
      const rejected = kinds.filter((k) => k === "rejected").length;
      const corrections = kinds.filter((k) => k === "correction").length;
      const completed = kinds.filter((k) => k === "completed").length;
      const decisions = approved + rejected + corrections + completed;
      const days: number[] = [];
      for (const e of own) {
        if (auditKind(e.action) !== "completed") continue;
        const found = caseByRef.get(e.application_ref);
        if (!found) continue;
        const span =
          (new Date(e.created_at).getTime() - new Date(found.created_at).getTime()) /
          86400000;
        if (Number.isFinite(span) && span >= 0) days.push(span);
      }
      const waiting = mine.filter(
        (a) =>
          WAITING_STATUSES.includes(a.status) &&
          lastOfficerByRef.get(a.reference) === officer,
      );
      return {
        officer,
        actions: own.length,
        casesTouched: new Set(own.map((e) => e.application_ref).filter(Boolean)).size,
        decisions,
        approved,
        rejected,
        corrections,
        completed,
        correctionShare:
          decisions > 0 ? Math.round((corrections / decisions) * 100) : null,
        medianDaysToComplete: median(days),
        waitingNow: waiting.length,
        urgentWaiting: waiting.filter(
          (a) =>
            a.priority === "Emergency" ||
            a.priority === "Fast-track" ||
            nowMs - new Date(a.created_at).getTime() >= 48 * 3600000,
        ).length,
        smallSample: decisions < 5,
      };
    });
}

/* ---------- item 31: embassy space ---------- */

export interface EmbassyCountrySummary {
  country: string;
  total: number;
  waiting: number;
  ready: number;
  completed: number;
  embassyCollection: number;
  oldestWaitingDays: number | null;
}

/** Diaspora cases for this institution only, released only. An
    unreleased case and another institution case never enter the
    embassy space of this desk. An empty institution fails
    closed and shows nothing, never every institution. */
export function embassyCases(
  cases: PeopleApplication[],
  institution: string | null | undefined,
  country: string,
): PeopleApplication[] {
  if (!institution?.trim() || !Array.isArray(cases)) return [];
  return cases
    .filter((a) => a.channel === "Diaspora" && a.released)
    .filter((a) => a.institution === institution)
    .filter((a) => country === "All countries" || a.diaspora_country === country)
    .sort((x, y) => x.created_at.localeCompare(y.created_at));
}

export function embassyCountrySummaries(
  cases: PeopleApplication[],
  institution: string | null | undefined,
  nowMs: number,
  loaded: boolean,
): EmbassyCountrySummary[] | null {
  if (!loaded || !institution?.trim() || !Array.isArray(cases)) return null;
  const mine = embassyCases(cases, institution, "All countries");
  const countries = [...new Set(mine.map((a) => a.diaspora_country || "Abroad"))].sort();
  return countries.map((country) => {
    const rows = mine.filter((a) => (a.diaspora_country || "Abroad") === country);
    const waitingRows = rows.filter((a) =>
      ["Received by institution", "In review at institution", "More information needed", "Appointment set"].includes(a.status),
    );
    const oldest = waitingRows.length
      ? Math.max(
          ...waitingRows.map((a) =>
            Math.floor((nowMs - new Date(a.created_at).getTime()) / 86400000),
          ),
        )
      : null;
    return {
      country,
      total: rows.length,
      waiting: waitingRows.length,
      ready: rows.filter((a) => a.status === "Ready for collection").length,
      completed: rows.filter((a) => a.status === "Completed").length,
      embassyCollection: rows.filter((a) => Boolean(a.embassy)).length,
      oldestWaitingDays: oldest !== null && oldest >= 0 ? oldest : null,
    };
  });
}

