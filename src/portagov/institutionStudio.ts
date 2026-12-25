/* Institution items 24 to 26: service studio, fee and price history,
   and the appointment diary. Pure helpers, tested without a browser.

   Honest limits, stated in the screens that use these helpers: there
   is no backend endpoint yet for studio publishing, fee approval or
   diary capacity, so records built here are kept on the officer device
   only. Nothing here claims a service is live for citizens, a fee is
   charged, or a booking is held. The guards still hold in logic:
   publish needs a recorded approval, a fee change that is not
   approved is never the current fee, and a diary slot never takes
   more people than its capacity.

   FIX1 after Rocky GATE FLAG Relay 7083:
   1. Every fee read is scoped to one institution, citizen side
      included, so one institution approved fee can never become
      another institution current fee for the same service.
   2. The diary fails closed: until the real appointments list has
      loaded successfully, space cannot be checked and nothing is
      claimed as available.
   3. Approval is self asserted on this device: a typed approver name
      is not a PortaGov sign in, recording one needs an attestation
      tick, and the status says approval recorded on this device.
   4. The sandbox test runs the built form questions with made up
      details the officer actually enters, and the preview step is
      officer confirmed, never a bare button click claim.
   5. The citizen fee history starts from the real current fee
      source, the institution portal fee where one is set and the
      catalogue fee otherwise, and the wording says device records
      are not visible to citizens on their own devices yet. */

export type StudioStatus =
  | "Draft"
  | "Sandbox preview"
  | "Pending PortaGov approval"
  | "Approval recorded on this device"
  | "Published in studio record"
  | "Returned for changes";

export interface StudioFormField {
  label: string;
  kind: "text" | "date" | "number";
}

export interface StudioDraft {
  id: string;
  institution: string;
  name: string;
  blurb: string;
  feeUsd: number;
  processingTime: string;
  requirements: string[];
  formFields: StudioFormField[];
  status: StudioStatus;
  previewed: boolean;
  sandboxTested: boolean;
  sandboxSummary: string;
  createdBy: string;
  approvedBy: string;
  approvedAt: string;
  approvalAttested: boolean;
  approvalNote: string;
  publishedAt: string;
  returnReason: string;
}

export function emptyStudioDraft(institution: string, createdBy: string): StudioDraft {
  return {
    id: "",
    institution,
    name: "",
    blurb: "",
    feeUsd: 0,
    processingTime: "",
    requirements: [],
    formFields: [],
    status: "Draft",
    previewed: false,
    sandboxTested: false,
    sandboxSummary: "",
    createdBy,
    approvedBy: "",
    approvedAt: "",
    approvalAttested: false,
    approvalNote: "",
    publishedAt: "",
    returnReason: "",
  };
}

/* A service a citizen can actually use: a clear name and summary, a
   fee that is a whole number of dollars, a processing time, at least
   one document requirement and at least one form question, with no
   repeated question. */
export function studioProblems(draft: StudioDraft): string[] {
  const problems: string[] = [];
  if (draft.name.trim().length < 3) problems.push("Give the service a clear name.");
  if (draft.blurb.trim().length < 10)
    problems.push("Write a short summary a citizen can understand.");
  if (!Number.isInteger(draft.feeUsd) || draft.feeUsd < 0 || draft.feeUsd > 1000)
    problems.push("The fee must be a whole number of US dollars, from 0 to 1000.");
  if (!draft.processingTime.trim())
    problems.push("Say how long the service takes, for example 3 to 5 working days.");
  const reqs = draft.requirements.map((r) => r.trim()).filter(Boolean);
  if (reqs.length === 0)
    problems.push("List at least one document the citizen must bring.");
  const labels = draft.formFields.map((f) => f.label.trim()).filter(Boolean);
  if (labels.length === 0)
    problems.push("Add at least one form question for the citizen.");
  const seen = new Set<string>();
  for (const label of labels) {
    const key = label.toLowerCase();
    if (seen.has(key)) problems.push(`The form question "${label}" is repeated.`);
    seen.add(key);
  }
  return problems;
}

/* The real sandbox run: the officer fills the built form questions
   with made up details, and every question must carry a usable made
   up answer of the right kind before the test counts as done. */
export function runSandboxTest(
  draft: StudioDraft,
  answers: Record<string, string>,
): { ok: boolean; message: string; summary: string } {
  const problems: string[] = [];
  const parts: string[] = [];
  for (const field of draft.formFields) {
    const label = field.label.trim();
    if (!label) continue;
    const answer = (answers[label] ?? "").trim();
    if (!answer) {
      problems.push(`Enter a made up answer for "${label}".`);
      continue;
    }
    if (field.kind === "number" && !/^-?\d+(\.\d+)?$/.test(answer)) {
      problems.push(`The made up answer for "${label}" must be a number.`);
      continue;
    }
    if (field.kind === "date" && !isIsoDate(answer)) {
      problems.push(`The made up answer for "${label}" must be a real date.`);
      continue;
    }
    parts.push(`${label}: ${answer}`);
  }
  if (parts.length === 0 && problems.length === 0)
    problems.push("Add at least one form question, then run the sandbox test.");
  if (problems.length > 0)
    return { ok: false, message: problems.join(" "), summary: "" };
  return {
    ok: true,
    message: `Sandbox test recorded with the made up details you entered (${parts.join("; ")}). Nothing live was touched.`,
    summary: parts.join("; "),
  };
}

export interface StudioStep {
  label: string;
  ok: boolean;
  detail: string;
}

export function studioReadiness(draft: StudioDraft): StudioStep[] {
  const problems = studioProblems(draft);
  return [
    {
      label: "Service built: name, fee, documents and form",
      ok: problems.length === 0,
      detail:
        problems.length === 0
          ? `${draft.name.trim()}, fee $${draft.feeUsd}, ${draft.requirements.filter((r) => r.trim()).length} document requirement(s), ${draft.formFields.filter((f) => f.label.trim()).length} form question(s).`
          : problems.join(" "),
    },
    {
      label: "Citizen preview checked",
      ok: draft.previewed,
      detail: draft.previewed
        ? "The officer confirmed they opened the citizen preview and read it as a citizen would."
        : "Open the citizen preview, read it as a citizen would, then confirm you checked it before asking for approval.",
    },
    {
      label: "Sandbox test done",
      ok: draft.sandboxTested,
      detail: draft.sandboxTested
        ? `A sandbox test run was done with made up details entered in the form${draft.sandboxSummary ? ` (${draft.sandboxSummary})` : ""}. Sandbox work never touches live applications or money.`
        : "Run the sandbox test first. Fill the form questions with made up details only. It never touches live applications or money.",
    },
    {
      label: "PortaGov approval recorded",
      ok: Boolean(draft.approvedBy.trim() && draft.approvedAt.trim() && draft.approvalAttested),
      detail:
        draft.approvedBy.trim() && draft.approvedAt.trim() && draft.approvalAttested
          ? `Approval recorded on this device for ${draft.approvedBy.trim()} on ${draft.approvedAt.trim()}, with the officer attestation ticked. A typed name is not a PortaGov sign in.`
          : "No PortaGov approval is recorded yet. Publishing is blocked until PortaGov approves and the approval is recorded here with the attestation ticked.",
    },
  ];
}

export type StudioAction =
  | "preview"
  | "sandbox"
  | "requestApproval"
  | "approve"
  | "returnForChanges"
  | "publish";

export interface StudioResult {
  ok: boolean;
  message: string;
  draft: StudioDraft;
}

/* One door for every studio move, so no screen can skip a step.
   Publish is refused unless the draft is valid, previewed, sandbox
   tested and carries a recorded, attested approval. Approval needs a
   named PortaGov approver who is not the officer who built the
   service, plus the attestation tick: typing a name here is not a
   PortaGov sign in, and the record says so. Editing after approval
   clears the approval, so an approved service can never be quietly
   changed and then published. */
export function studioTransition(
  draft: StudioDraft,
  action: StudioAction,
  opts: {
    actor?: string;
    note?: string;
    todayIso?: string;
    attested?: boolean;
    previewConfirmed?: boolean;
    sandboxAnswers?: Record<string, string>;
  } = {},
): StudioResult {
  const fail = (message: string): StudioResult => ({ ok: false, message, draft });
  const problems = studioProblems(draft);
  if (action === "preview") {
    if (problems.length > 0)
      return fail(`Fix the service first: ${problems.join(" ")}`);
    if (opts.previewConfirmed !== true)
      return fail(
        "Open the citizen preview, read it as a citizen would, then tick to confirm you checked it. A button click alone does not count as checking the preview.",
      );
    return {
      ok: true,
      message: "Preview checked, as confirmed by the officer. This is how a citizen would see the service.",
      draft: { ...draft, previewed: true, status: draft.status === "Draft" || draft.status === "Returned for changes" ? "Sandbox preview" : draft.status },
    };
  }
  if (action === "sandbox") {
    if (!draft.previewed)
      return fail("Open the citizen preview before the sandbox test.");
    if (problems.length > 0)
      return fail(`Fix the service first: ${problems.join(" ")}`);
    const run = runSandboxTest(draft, opts.sandboxAnswers ?? {});
    if (!run.ok) return fail(run.message);
    return {
      ok: true,
      message: run.message,
      draft: { ...draft, sandboxTested: true, sandboxSummary: run.summary },
    };
  }
  if (action === "requestApproval") {
    if (problems.length > 0)
      return fail(`Fix the service first: ${problems.join(" ")}`);
    if (!draft.previewed || !draft.sandboxTested)
      return fail(
        "Preview the service and run the sandbox test before asking PortaGov to approve it.",
      );
    return {
      ok: true,
      message:
        "Approval requested in this studio record. PortaGov must approve before this service can be published.",
      draft: { ...draft, status: "Pending PortaGov approval", returnReason: "" },
    };
  }
  if (action === "approve") {
    if (draft.status !== "Pending PortaGov approval")
      return fail("Only a service waiting for PortaGov approval can be approved.");
    const approver = (opts.actor ?? "").trim();
    if (!approver)
      return fail("Name the PortaGov approver. An approval with no name is never recorded.");
    if (
      draft.createdBy.trim() &&
      approver.toLowerCase() === draft.createdBy.trim().toLowerCase()
    )
      return fail(
        "The PortaGov approver must be a different person from the officer who built the service.",
      );
    if (opts.attested !== true)
      return fail(
        "Tick the attestation first: you attest the named PortaGov approver approved this outside this screen. Typing a name here is not a PortaGov sign in.",
      );
    return {
      ok: true,
      message: `Approval recorded on this device for ${approver}, with your attestation ticked. Typing the name is not a PortaGov sign in. The service can now be published in the studio record.`,
      draft: {
        ...draft,
        status: "Approval recorded on this device",
        approvedBy: approver,
        approvedAt: (opts.todayIso ?? "").trim(),
        approvalAttested: true,
        approvalNote: (opts.note ?? "").trim(),
      },
    };
  }
  if (action === "returnForChanges") {
    const reason = (opts.note ?? "").trim();
    if (reason.length < 10)
      return fail("Write what must change, in plain words the officer can act on.");
    if (opts.attested !== true)
      return fail(
        "Tick the attestation first: you attest this decision was made outside this screen. Typing a name here is not a PortaGov sign in.",
      );
    return {
      ok: true,
      message: "Returned for changes. The reason is recorded on this device.",
      draft: {
        ...draft,
        status: "Returned for changes",
        returnReason: reason,
        approvedBy: "",
        approvedAt: "",
        approvalAttested: false,
        approvalNote: "",
      },
    };
  }
  /* publish */
  if (problems.length > 0)
    return fail(`Publish is blocked. Fix the service first: ${problems.join(" ")}`);
  if (!draft.previewed || !draft.sandboxTested)
    return fail(
      "Publish is blocked: preview the service and run the sandbox test first.",
    );
  if (
    draft.status !== "Approval recorded on this device" ||
    !draft.approvedBy.trim() ||
    !draft.approvedAt.trim() ||
    !draft.approvalAttested
  )
    return fail(
      "Publish is blocked: PortaGov approval is required first, recorded here with the attestation ticked. Ask PortaGov to approve this service, then publish.",
    );
  return {
    ok: true,
    message:
      "Published in this studio record only. Citizens do not see it until PortaGov puts it live, and there is no backend endpoint for that yet.",
    draft: {
      ...draft,
      status: "Published in studio record",
      publishedAt: (opts.todayIso ?? "").trim(),
    },
  };
}

/* Any edit to the service itself sends it back to Draft and clears
   preview, sandbox and approval, so what was approved is always
   exactly what gets published. */
export function reviseStudioDraft(
  draft: StudioDraft,
  changes: Partial<StudioDraft>,
): StudioDraft {
  const serviceKeys: (keyof StudioDraft)[] = [
    "name",
    "blurb",
    "feeUsd",
    "processingTime",
    "requirements",
    "formFields",
  ];
  const edited = serviceKeys.some(
    (k) => changes[k] !== undefined && JSON.stringify(changes[k]) !== JSON.stringify(draft[k]),
  );
  const next = { ...draft, ...changes };
  if (!edited) return next;
  return {
    ...next,
    status: "Draft",
    previewed: false,
    sandboxTested: false,
    sandboxSummary: "",
    approvedBy: "",
    approvedAt: "",
    approvalAttested: false,
    approvalNote: "",
    publishedAt: "",
  };
}

/* The citizen preview lines, labelled as a preview so a sandbox
   service is never mistaken for a live one. */
export function studioPreviewLines(draft: StudioDraft): string[] {
  const lines = [
    `Preview only, not live: ${draft.name.trim() || "Unnamed service"}`,
    draft.blurb.trim(),
    draft.feeUsd === 0 ? "Fee: free, nothing to pay." : `Fee: $${draft.feeUsd} USD.`,
    `How long it takes: ${draft.processingTime.trim() || "not set yet"}.`,
  ];
  const reqs = draft.requirements.map((r) => r.trim()).filter(Boolean);
  if (reqs.length > 0) lines.push(`What you need: ${reqs.join("; ")}.`);
  const fields = draft.formFields.map((f) => f.label.trim()).filter(Boolean);
  if (fields.length > 0) lines.push(`Form questions: ${fields.join("; ")}.`);
  return lines.filter(Boolean);
}

/* Read studio records back from device storage. A record that claims
   approval or publication without a named approver, a date and the
   attestation is pulled back to waiting for approval: storage can be
   edited, so the guard is checked again on every read. The old
   status wording from before FIX1 is read as the new wording, and
   still needs the attestation it never had, so it is pulled back. */
export function parseStudioDrafts(raw: string | null): StudioDraft[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    const out: StudioDraft[] = [];
    for (const row of v) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      const str = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : "");
      const rawStatus =
        str("status") === "Approved by PortaGov"
          ? "Approval recorded on this device"
          : str("status");
      const draft: StudioDraft = {
        id: str("id"),
        institution: str("institution"),
        name: str("name"),
        blurb: str("blurb"),
        feeUsd: typeof r.feeUsd === "number" ? r.feeUsd : 0,
        processingTime: str("processingTime"),
        requirements: Array.isArray(r.requirements)
          ? r.requirements.filter((x): x is string => typeof x === "string")
          : [],
        formFields: Array.isArray(r.formFields)
          ? r.formFields
              .filter(
                (x): x is StudioFormField =>
                  !!x &&
                  typeof x === "object" &&
                  typeof (x as StudioFormField).label === "string",
              )
              .map((x) => ({
                label: x.label,
                kind: x.kind === "date" || x.kind === "number" ? x.kind : "text",
              }))
          : [],
        status: ([
          "Draft",
          "Sandbox preview",
          "Pending PortaGov approval",
          "Approval recorded on this device",
          "Published in studio record",
          "Returned for changes",
        ] as string[]).includes(rawStatus)
          ? (rawStatus as StudioStatus)
          : "Draft",
        previewed: r.previewed === true,
        sandboxTested: r.sandboxTested === true,
        sandboxSummary: str("sandboxSummary"),
        createdBy: str("createdBy"),
        approvedBy: str("approvedBy"),
        approvedAt: str("approvedAt"),
        approvalAttested: r.approvalAttested === true,
        approvalNote: str("approvalNote"),
        publishedAt: str("publishedAt"),
        returnReason: str("returnReason"),
      };
      if (
        (draft.status === "Approval recorded on this device" ||
          draft.status === "Published in studio record") &&
        (!draft.approvedBy.trim() || !draft.approvedAt.trim() || !draft.approvalAttested)
      ) {
        draft.status = "Pending PortaGov approval";
        draft.publishedAt = "";
      }
      if (draft.id) out.push(draft);
    }
    return out;
  } catch {
    return [];
  }
}

/* ---------- item 25: fee and price history ---------- */

export type FeeStatus =
  | "Pending PortaGov approval"
  | "Approval recorded on this device"
  | "Returned for changes";

export interface FeeEntry {
  id: string;
  serviceId: string;
  serviceName: string;
  institution: string;
  feeUsd: number;
  previousFeeUsd: number;
  effectiveDate: string;
  recordedAt: string;
  status: FeeStatus;
  proposedBy: string;
  approvedBy: string;
  approvedAt: string;
  approvalAttested: boolean;
  reason: string;
}

function isIsoDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function feeProposalProblems(input: {
  feeUsd: number;
  currentFeeUsd: number;
  effectiveDate: string;
  reason: string;
  todayIso: string;
}): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(input.feeUsd) || input.feeUsd < 0 || input.feeUsd > 1000)
    problems.push("The new fee must be a whole number of US dollars, from 0 to 1000.");
  if (input.feeUsd === input.currentFeeUsd)
    problems.push("That is already the current fee. A change must be a different amount.");
  if (!isIsoDate(input.effectiveDate))
    problems.push("Choose the date the new fee would start.");
  else if (input.effectiveDate < input.todayIso)
    problems.push("The start date cannot be in the past. Citizens must see a fee change before they pay it.");
  if (input.reason.trim().length < 10)
    problems.push("Write the reason for the change, in plain words citizens can read.");
  return problems;
}

/* A fee change starts life pending, always. It is dated, carries its
   reason and the fee it would replace, and it is never the current
   fee until approval is recorded with the attestation ticked and its
   start date arrives. The record is kept on this device only, so
   citizens do not see it on their own devices yet. */
export function proposeFeeChange(input: {
  id: string;
  serviceId: string;
  serviceName: string;
  institution: string;
  feeUsd: number;
  currentFeeUsd: number;
  effectiveDate: string;
  reason: string;
  proposedBy: string;
  todayIso: string;
}): { ok: boolean; message: string; entry: FeeEntry | null } {
  const problems = feeProposalProblems(input);
  if (problems.length > 0)
    return { ok: false, message: problems.join(" "), entry: null };
  return {
    ok: true,
    message:
      "Fee change recorded on this device as pending PortaGov approval. Citizens do not see this record on their own devices yet, and they still pay the current fee until PortaGov approves and the start date arrives.",
    entry: {
      id: input.id,
      serviceId: input.serviceId,
      serviceName: input.serviceName,
      institution: input.institution,
      feeUsd: input.feeUsd,
      previousFeeUsd: input.currentFeeUsd,
      effectiveDate: input.effectiveDate,
      recordedAt: input.todayIso,
      status: "Pending PortaGov approval",
      proposedBy: input.proposedBy.trim(),
      approvedBy: "",
      approvedAt: "",
      approvalAttested: false,
      reason: input.reason.trim(),
    },
  };
}

export function decideFeeChange(
  entry: FeeEntry,
  decision: "approve" | "return",
  opts: { actor?: string; todayIso?: string; note?: string; attested?: boolean },
): { ok: boolean; message: string; entry: FeeEntry } {
  if (entry.status !== "Pending PortaGov approval")
    return {
      ok: false,
      message: "Only a fee change waiting for PortaGov approval can be decided.",
      entry,
    };
  const actor = (opts.actor ?? "").trim();
  if (!actor)
    return {
      ok: false,
      message: "Name the PortaGov approver. A fee decision with no name is never recorded.",
      entry,
    };
  if (
    entry.proposedBy.trim() &&
    actor.toLowerCase() === entry.proposedBy.trim().toLowerCase()
  )
    return {
      ok: false,
      message:
        "The PortaGov approver must be a different person from the officer who proposed the fee change.",
      entry,
    };
  if (opts.attested !== true)
    return {
      ok: false,
      message:
        "Tick the attestation first: you attest the named PortaGov approver made this decision outside this screen. Typing a name here is not a PortaGov sign in.",
      entry,
    };
  if (decision === "return") {
    const note = (opts.note ?? "").trim();
    if (note.length < 10)
      return {
        ok: false,
        message: "Write why the fee change is returned, in plain words.",
        entry,
      };
    return {
      ok: true,
      message: "Fee change returned, recorded on this device. The current fee stays as it is.",
      entry: { ...entry, status: "Returned for changes", approvedBy: actor, approvedAt: (opts.todayIso ?? "").trim(), approvalAttested: true, reason: `${entry.reason} Returned: ${note}` },
    };
  }
  return {
    ok: true,
    message: `Approval recorded on this device for ${actor}, with your attestation ticked. Typing the name is not a PortaGov sign in. The new fee starts on ${entry.effectiveDate} in this record. Citizens do not see this record on their own devices yet.`,
    entry: {
      ...entry,
      status: "Approval recorded on this device",
      approvedBy: actor,
      approvedAt: (opts.todayIso ?? "").trim(),
      approvalAttested: true,
    },
  };
}

/* The fee a citizen pays today for one institution service: the
   latest approved change recorded for that same institution and
   service whose start date has arrived, otherwise the real current
   fee source the caller passes, the institution portal fee where one
   is set and the catalogue fee otherwise. Entries for any other
   institution never count, even for the same service. Pending and
   returned changes never count, and a future approved change does
   not count early. */
export function currentFeeUsd(
  entries: FeeEntry[],
  institution: string,
  serviceId: string,
  baseFeeUsd: number,
  todayIso: string,
): number {
  const live = entries
    .filter(
      (e) =>
        e.institution === institution &&
        e.serviceId === serviceId &&
        e.status === "Approval recorded on this device" &&
        e.approvedBy.trim() &&
        e.approvalAttested &&
        e.effectiveDate <= todayIso,
    )
    .sort((a, b) =>
      a.effectiveDate === b.effectiveDate
        ? a.recordedAt.localeCompare(b.recordedAt)
        : a.effectiveDate.localeCompare(b.effectiveDate),
    );
  const last = live[live.length - 1];
  return last ? last.feeUsd : baseFeeUsd;
}

export interface CitizenFeeLine {
  label: string;
  detail: string;
  isCurrent: boolean;
}

/* What a citizen reads before paying: the current fee first, from
   the real current fee source for this institution, then every dated
   change recorded for this institution and service on this device,
   with its approval state. A pending change is shown as proposed and
   not in effect, never as the price. Records for another
   institution are never shown. */
export function citizenFeeHistory(
  entries: FeeEntry[],
  institution: string,
  serviceId: string,
  serviceName: string,
  baseFeeUsd: number,
  todayIso: string,
  baseFeeSource: "portal" | "catalogue" = "catalogue",
): CitizenFeeLine[] {
  const current = currentFeeUsd(entries, institution, serviceId, baseFeeUsd, todayIso);
  const lines: CitizenFeeLine[] = [
    {
      label: `You pay $${current} today`,
      detail:
        current !== baseFeeUsd
          ? `The approved fee for ${serviceName} in effect today in the fee records on this device. You see it here before you pay.`
          : baseFeeSource === "portal"
            ? `The fee ${institution} has set in its PortaGov portal for ${serviceName}. You see it here before you pay.`
            : `The PortaGov catalogue fee for ${serviceName}. You see it here before you pay.`,
      isCurrent: true,
    },
  ];
  const mine = entries
    .filter((e) => e.institution === institution && e.serviceId === serviceId)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  for (const e of mine) {
    if (e.status === "Approval recorded on this device" && e.effectiveDate <= todayIso) {
      lines.push({
        label: `$${e.feeUsd} from ${e.effectiveDate}, approval recorded on this device`,
        detail: `Changed from $${e.previousFeeUsd}. Approval recorded on this device for ${e.approvedBy} on ${e.approvedAt}. Reason: ${e.reason}`,
        isCurrent: e.feeUsd === current,
      });
    } else if (e.status === "Approval recorded on this device") {
      lines.push({
        label: `$${e.feeUsd} from ${e.effectiveDate}, approval recorded on this device, not started yet`,
        detail: `Approval recorded on this device for ${e.approvedBy} on ${e.approvedAt}. Until ${e.effectiveDate} you pay $${current}. Reason: ${e.reason}`,
        isCurrent: false,
      });
    } else if (e.status === "Pending PortaGov approval") {
      lines.push({
        label: `Proposed $${e.feeUsd} from ${e.effectiveDate}, waiting for PortaGov approval`,
        detail: `This is not the fee you pay. You pay $${current} unless PortaGov approves the change. Reason given: ${e.reason}`,
        isCurrent: false,
      });
    } else {
      lines.push({
        label: `Proposed $${e.feeUsd} was returned, not in effect`,
        detail: `You pay $${current}. ${e.reason}`,
        isCurrent: false,
      });
    }
  }
  return lines;
}

export function parseFeeEntries(raw: string | null): FeeEntry[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    const out: FeeEntry[] = [];
    for (const row of v) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      const str = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : "");
      const rawStatus =
        str("status") === "Approved by PortaGov"
          ? "Approval recorded on this device"
          : str("status");
      const entry: FeeEntry = {
        id: str("id"),
        serviceId: str("serviceId"),
        serviceName: str("serviceName"),
        institution: str("institution"),
        feeUsd: typeof r.feeUsd === "number" ? r.feeUsd : -1,
        previousFeeUsd: typeof r.previousFeeUsd === "number" ? r.previousFeeUsd : 0,
        effectiveDate: str("effectiveDate"),
        recordedAt: str("recordedAt"),
        status: ([
          "Pending PortaGov approval",
          "Approval recorded on this device",
          "Returned for changes",
        ] as string[]).includes(rawStatus)
          ? (rawStatus as FeeStatus)
          : "Pending PortaGov approval",
        proposedBy: str("proposedBy"),
        approvedBy: str("approvedBy"),
        approvedAt: str("approvedAt"),
        approvalAttested: r.approvalAttested === true,
        reason: str("reason"),
      };
      /* An approved fee with no named approver, no date or no
         attestation is pulled back to pending on read, so edited
         storage cannot invent approval. */
      if (
        entry.status === "Approval recorded on this device" &&
        (!entry.approvedBy.trim() || !entry.approvedAt.trim() || !entry.approvalAttested)
      ) {
        entry.status = "Pending PortaGov approval";
      }
      if (entry.id && entry.serviceId && entry.institution && entry.feeUsd >= 0 && isIsoDate(entry.effectiveDate))
        out.push(entry);
    }
    return out;
  } catch {
    return [];
  }
}

/* ---------- item 26: appointment diary ---------- */

export type OfficeKind = "County centre" | "Monrovia office" | "Embassy";

export function officeKind(office: string): OfficeKind {
  const name = office.trim().toLowerCase();
  if (name.startsWith("county service centre")) return "County centre";
  if (name.startsWith("embassy") || name.startsWith("consulate")) return "Embassy";
  return "Monrovia office";
}

/* The booking backend stores some centres under shorter names. The
   diary counts those appointments against the office they belong to,
   so a slot never looks emptier than it is. */
const OFFICE_ALIASES: Record<string, string> = {
  "monrovia (capitol hill) service center":
    "PortaGov Service Centre, Capitol Hill, Monrovia",
  gbarnga: "County Service Centre, Gbarnga, Bong County",
  kakata: "County Service Centre, Kakata, Margibi County",
  buchanan: "County Service Centre, Buchanan, Grand Bassa County",
  zwedru: "County Service Centre, Zwedru, Grand Gedeh County",
};

export function canonicalOffice(office: string): string {
  const key = office.trim().toLowerCase();
  return OFFICE_ALIASES[key] ?? office.trim();
}

export interface DiaryHoliday {
  date: string;
  label: string;
}

export interface DiaryConfig {
  office: string;
  capacityPerSlot: number | null;
  holidays: DiaryHoliday[];
}

export interface DiaryAppointment {
  office: string;
  date: string;
  time_slot: string;
  status: string;
  group_size: number;
}

/* Booked people in one slot. Cancelled and missed visits free the
   space; a group counts every person in it. */
export function bookedInSlot(
  appointments: DiaryAppointment[],
  office: string,
  date: string,
  timeSlot: string,
): number {
  const wanted = canonicalOffice(office);
  return appointments
    .filter(
      (a) =>
        canonicalOffice(a.office) === wanted &&
        a.date === date &&
        a.time_slot.trim() === timeSlot.trim() &&
        (a.status === "Booked" || a.status === "Attended"),
    )
    .reduce((sum, a) => sum + Math.max(1, Math.floor(a.group_size) || 1), 0);
}

export function diaryClosedReason(
  config: DiaryConfig,
  date: string,
): string | null {
  if (!isIsoDate(date)) return "Choose a date.";
  const holiday = config.holidays.find((h) => h.date === date);
  if (holiday) return `Closed: ${holiday.label}.`;
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (day === 0 || day === 6)
    return "Closed on Saturday and Sunday. Offices open Monday to Friday.";
  return null;
}

export interface DiarySlot {
  timeSlot: string;
  booked: number;
  capacity: number | null;
  remaining: number | null;
  full: boolean;
  closedReason: string | null;
  appointmentsLoaded: boolean;
}

/* The day view fails closed too: until the real appointments list
   has loaded successfully, no slot reports booked places, places
   left or full, because an empty list while loading or after a
   failure would make every slot look free. */
export function diaryDay(
  config: DiaryConfig,
  appointments: DiaryAppointment[],
  date: string,
  timeSlots: string[],
  appointmentsLoaded: boolean = false,
): DiarySlot[] {
  const closed = diaryClosedReason(config, date);
  return timeSlots.map((timeSlot) => {
    const booked = appointmentsLoaded
      ? bookedInSlot(appointments, config.office, date, timeSlot)
      : 0;
    const capacity = config.capacityPerSlot;
    const remaining =
      !appointmentsLoaded || capacity === null
        ? null
        : Math.max(0, capacity - booked);
    return {
      timeSlot,
      booked,
      capacity,
      remaining,
      full: appointmentsLoaded && capacity !== null && booked >= capacity,
      closedReason: closed,
      appointmentsLoaded,
    };
  });
}

/* The overbooking guard. A booking fits only when the real
   appointments list has loaded successfully, on an open day, in a
   real slot, with capacity set by the office, and only while the
   people already booked plus this group stay within capacity. While
   appointments are still loading or failed to load, the check is
   blocked and says so: it never answers available against an empty
   list. */
export function canBookDiarySlot(input: {
  config: DiaryConfig;
  appointments: DiaryAppointment[];
  appointmentsLoaded?: boolean;
  date: string;
  timeSlot: string;
  groupSize: number;
  timeSlots: string[];
  todayIso: string;
}): { ok: boolean; message: string } {
  if (input.appointmentsLoaded !== true)
    return {
      ok: false,
      message:
        "Appointments have not loaded successfully yet, so space cannot be checked. Wait for the real appointments list to load, then check again. Nothing is claimed as available.",
    };
  if (!isIsoDate(input.date)) return { ok: false, message: "Choose a date." };
  if (input.date < input.todayIso)
    return { ok: false, message: "Choose a date that has not passed." };
  if (!input.timeSlots.includes(input.timeSlot))
    return { ok: false, message: "Choose one of the office time slots." };
  if (!Number.isInteger(input.groupSize) || input.groupSize < 1)
    return { ok: false, message: "Say how many people are coming, at least 1." };
  const closed = diaryClosedReason(input.config, input.date);
  if (closed) return { ok: false, message: closed };
  const capacity = input.config.capacityPerSlot;
  if (capacity === null)
    return {
      ok: false,
      message:
        "Capacity is not set for this office yet, so space cannot be confirmed. Set the capacity per slot in the diary first.",
    };
  const booked = bookedInSlot(
    input.appointments,
    input.config.office,
    input.date,
    input.timeSlot,
  );
  if (booked + input.groupSize > capacity)
    return {
      ok: false,
      message: `That slot is full: ${booked} of ${capacity} places are booked, so ${input.groupSize} more ${input.groupSize === 1 ? "person does" : "people do"} not fit. Choose another slot or another day.`,
    };
  return {
    ok: true,
    message: `Space available: ${booked} of ${capacity} places booked in that slot.`,
  };
}

export function diaryConfigProblems(config: DiaryConfig): string[] {
  const problems: string[] = [];
  if (!config.office.trim()) problems.push("Choose an office.");
  if (
    config.capacityPerSlot !== null &&
    (!Number.isInteger(config.capacityPerSlot) ||
      config.capacityPerSlot < 1 ||
      config.capacityPerSlot > 500)
  )
    problems.push("Capacity per slot must be a whole number from 1 to 500, or left unset.");
  const seen = new Set<string>();
  for (const h of config.holidays) {
    if (!isIsoDate(h.date)) problems.push("Every holiday needs a real date.");
    if (!h.label.trim()) problems.push("Every holiday needs a name citizens can read.");
    if (seen.has(h.date)) problems.push(`The holiday on ${h.date} is listed twice.`);
    seen.add(h.date);
  }
  return problems;
}

export function parseDiaryConfigs(raw: string | null): DiaryConfig[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    const out: DiaryConfig[] = [];
    for (const row of v) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      const office = typeof r.office === "string" ? r.office.trim() : "";
      if (!office) continue;
      const cap =
        typeof r.capacityPerSlot === "number" &&
        Number.isInteger(r.capacityPerSlot) &&
        r.capacityPerSlot >= 1 &&
        r.capacityPerSlot <= 500
          ? r.capacityPerSlot
          : null;
      const holidays: DiaryHoliday[] = Array.isArray(r.holidays)
        ? r.holidays
            .filter(
              (h): h is DiaryHoliday =>
                !!h &&
                typeof h === "object" &&
                typeof (h as DiaryHoliday).date === "string" &&
                isIsoDate((h as DiaryHoliday).date) &&
                typeof (h as DiaryHoliday).label === "string" &&
                (h as DiaryHoliday).label.trim().length > 0,
            )
            .map((h) => ({ date: h.date, label: h.label.trim() }))
        : [];
      out.push({ office, capacityPerSlot: cap, holidays });
    }
    return out;
  } catch {
    return [];
  }
}
