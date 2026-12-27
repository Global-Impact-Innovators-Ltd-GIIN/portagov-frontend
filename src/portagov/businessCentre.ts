/* PortaGov Business, NGO and developer items 51 to 55.
   Pure helpers, tested without a browser. Fail closed: missing,
   malformed, expired or negated evidence is a blocker, never a pass.
   Nothing here invents organisation verification, grouped billing,
   renewal alerts, settlement or a live service bus: where the
   backend has no endpoint, the screen must say so plainly. */

export const BUSINESS_ITEMS = [
  { item: 51, title: "Organisation profile", wiring: "partial", note: "Organisation, registration number, TIN, county and team load from PortaGov. Registration documents, authorised officer flags and branches still need backend records." },
  { item: 52, title: "Bulk applications", wiring: "partial", note: "Many staff applications file in one go with one payment total shown first. Each person keeps their own tracking number. One grouped billing number still needs a backend endpoint." },
  { item: 53, title: "Compliance calendar", wiring: "device draft", note: "Renewal dates and the responsible officer stay on this device. Overdue and due soon are worked out here. Message alerts still need a backend endpoint." },
  { item: 54, title: "Organisation wallet and receipts", wiring: "live", note: "Company wallet, payment history and receipts load from PortaGov. Finance export downloads as Word, PDF, Excel and CSV from the loaded payments." },
  { item: 55, title: "Government service bus", wiring: "partial", note: "Ministries connect through approved interfaces only, never direct database access. The checker refuses direct access. The live bus endpoint still needs backend work." },
] as const;

export const APPROVED_INTERFACES = [
  "application status",
  "document verification",
  "payment confirmation",
  "appointment notice",
  "certificate verification",
] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const finite = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
/* Strict calendar check: Date.parse rolls 2015-02-31 forward into
   March, so an impossible date must be refused by comparing the
   year, month and day back after parsing. */
const time = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const s = v.trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      const probe = new Date(Date.UTC(y, mo - 1, d));
      if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
      if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] ?? 0) > 59)) return null;
    }
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : null;
  }
  return null;
};
/* Only an explicit good standing status passes. Pending, negated,
   empty or unknown wording blocks, however complete the rest is. */
const GOOD_STATUS = new Set([
  "active", "approved", "verified", "confirmed", "ready", "registered",
  "authorised", "authorized", "good standing", "in good standing",
]);
const goodStatus = (v: unknown): boolean =>
  GOOD_STATUS.has(text(v).toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " "));
/* Completed approval only, structural allowlist (FIX6, Relay
   7899): the only approval evidence this checker accepts is a
   canonical recorded form naming PortaGov or a named governing
   body from the fixed list below. Free text approver names never
   count, however person shaped they look, because a device
   checker cannot tell a person from a governance, organisation,
   place or process noun, and a reserved word list only ever
   chases the next noun. "Approved by Jane Doe", "Approved by
   Jane Party", "Party Doe approved" and every other free text
   capture block. A real named approver belongs in the backend
   approval record, not in a typed string here. Conditional,
   modal, provisional, draft, withdrawn, cancelled, future,
   split negation and placeholder wording never matches a
   canonical form, so it blocks however complete the rest is. */
const APPROVAL_BODIES = [
  "portagov", "the board", "the committee", "the council",
  "the panel", "the tribunal",
];
const RECORDED_APPROVALS = new Set(
  APPROVAL_BODIES.flatMap((body) => [
    body + " approval recorded",
    body + " approval confirmed",
    "approval recorded by " + body,
    "approval confirmed by " + body,
    "approved by " + body,
    "authorised by " + body,
    "authorized by " + body,
    "confirmed by " + body,
    "verified by " + body,
    body + " approved",
    body + " authorised",
    body + " authorized",
  ]));
const approvalRecorded = (v: unknown): boolean => {
  if (typeof v !== "string") return false;
  const raw = v.trim();
  if (!raw || raw !== raw.replace(/\s+/g, " ")) return false;
  return RECORDED_APPROVALS.has(raw.toLowerCase());
};
const negated = (v: unknown): boolean =>
  /\b(not|no|never|without|pending|awaiting|unknown|revoked|withdrawn|suspended|expired|refused|rejected|failed|cancelled|canceled)\b/i.test(text(v)) ||
  /^(un|non|dis)[a-z]/i.test(text(v)) ||
  /yet to|to be approved|in review|under review/i.test(text(v));
const money = (n: number): number => Math.round(n * 100) / 100;

/* Item 51: organisation profile readiness. */
export function organisationReadiness(
  org: unknown,
  officers: unknown,
  branches: unknown,
  documents: unknown,
  now: number,
) {
  const blockers: string[] = [];
  if (!isRecord(org)) {
    return { ready: false, blockers: ["No organisation profile is loaded."], authorisedOfficers: 0, branchCount: 0 };
  }
  if (text(org.business_name).length < 2) blockers.push("Organisation name is missing.");
  if (!text(org.registration_number)) blockers.push("Business registration number is missing.");
  if (!text(org.tin)) blockers.push("Tax identification number is missing.");
  if (!text(org.county)) blockers.push("County of operation is missing.");
  if (!text(org.activity)) blockers.push("What the organisation does is missing.");
  if (!goodStatus(org.status)) blockers.push("Organisation status is not recorded as active and in good standing. Pending, negated or missing status blocks.");

  let authorisedOfficers = 0;
  if (!Array.isArray(officers) || officers.length === 0) {
    blockers.push("No authorised officer is recorded.");
  } else {
    for (const o of officers) {
      if (!isRecord(o)) { blockers.push("An officer record is malformed."); continue; }
      if (o.authorised === true && text(o.name).length >= 2 && text(o.role) && text(o.phone)) {
        authorisedOfficers += 1;
      }
    }
    if (authorisedOfficers === 0) {
      blockers.push("No team member is marked as an authorised officer with name, role and phone. That flag still needs a backend record.");
    }
  }

  let branchCount = 0;
  if (!Array.isArray(branches) || branches.length === 0) {
    blockers.push("No branch is recorded. Branch records still need a backend endpoint.");
  } else {
    const seen = new Set<string>();
    for (const b of branches) {
      if (!isRecord(b) || !text(b.name) || !text(b.county)) {
        blockers.push("A branch is missing its name or county.");
        continue;
      }
      const key = (text(b.name) + "|" + text(b.county)).toLowerCase();
      if (seen.has(key)) blockers.push("Branch " + text(b.name) + " in " + text(b.county) + " is recorded twice.");
      seen.add(key);
      branchCount += 1;
    }
  }

  if (!Array.isArray(documents) || documents.length === 0) {
    blockers.push("No registration document is recorded. Document records still need a backend endpoint.");
  } else {
    const cert = documents.find(
      (d) => isRecord(d) && text(d.kind).toLowerCase() === "registration certificate",
    ) as Record<string, unknown> | undefined;
    if (!cert) {
      blockers.push("The registration certificate is not recorded.");
    } else {
      if (cert.verified !== true) blockers.push("The registration certificate is not verified.");
      if ("status" in cert && !goodStatus(cert.status)) blockers.push("Registration certificate status is not recorded as verified. Pending or negated status blocks.");
      const expiry = time(cert.expires_at);
      if (expiry === null) blockers.push("Registration certificate expiry is not recorded.");
      else if (!Number.isFinite(now) || expiry <= now) blockers.push("The registration certificate has expired or the time cannot be checked.");
    }
  }
  return { ready: blockers.length === 0, blockers, authorisedOfficers, branchCount };
}

/* Item 52: bulk batch plan with one payment total. */
export function bulkBatchPlan(people: unknown, feeUsd: unknown, consentConfirmed: unknown, now: number) {
  const problems: string[] = [];
  const fee = finite(feeUsd);
  if (fee === null || fee < 0) problems.push("The service fee cannot be checked.");
  if (consentConfirmed !== true) {
    problems.push("Confirm that each person, or their parent or guardian, agreed to this application.");
  }
  if (!Array.isArray(people) || people.length === 0) {
    return { ok: false, count: 0, feeEach: fee ?? 0, onePaymentTotal: 0, problems: [...problems, "Write at least one person."] };
  }
  if (people.length > 30) problems.push("Thirty people at a time, please. Split bigger lists into groups of thirty.");
  const seen = new Set<string>();
  let count = 0;
  for (const p of people) {
    if (!isRecord(p) || text(p.name).length < 2) {
      problems.push("A person is missing a full name.");
      continue;
    }
    const dob = /^\d{4}-\d{2}-\d{2}$/.test(text(p.dob)) ? time(p.dob) : null;
    if (!text(p.dob) || dob === null) {
      problems.push(text(p.name) + " is missing a date of birth that can be checked.");
      continue;
    }
    if (!Number.isFinite(now) || dob > now) {
      problems.push(text(p.name) + " has a date of birth in the future.");
      continue;
    }
    if (now - dob > 121 * 365.25 * 86400000) {
      problems.push(text(p.name) + " has a date of birth that cannot be right.");
      continue;
    }
    const key = (text(p.name).toLowerCase().replace(/\s+/g, " ") + "|" + text(p.dob));
    if (seen.has(key)) {
      problems.push(text(p.name) + " appears twice with the same date of birth. Remove the duplicate so nobody is charged twice.");
      continue;
    }
    seen.add(key);
    count += 1;
  }
  const feeEach = fee ?? 0;
  return {
    ok: problems.length === 0,
    count,
    feeEach: money(feeEach),
    onePaymentTotal: money(count * feeEach),
    problems,
  };
}

/* Item 53: compliance calendar. */
export function complianceCalendar(entries: unknown, now: number) {
  const problems: string[] = [];
  const rows: { title: string; renewsOn: string; officer: string; state: string; daysLeft: number }[] = [];
  if (!Array.isArray(entries)) {
    return { ok: false, rows, overdue: 0, dueSoon: 0, problems: ["Compliance entries cannot be checked."] };
  }
  if (!Number.isFinite(now)) problems.push("Today cannot be checked, so no renewal state is claimed.");
  const dayMs = 86400000;
  const today = Number.isFinite(now) ? Math.floor(now / dayMs) * dayMs : 0;
  for (const e of entries) {
    if (!isRecord(e) || !text(e.title)) { problems.push("A compliance entry is missing its title."); continue; }
    const due = /^\d{4}-\d{2}-\d{2}$/.test(text(e.renews_on)) ? time(e.renews_on) : null;
    if (due === null) { problems.push(text(e.title) + " is missing a renewal date that can be checked."); continue; }
    if (!text(e.responsible_officer)) {
      problems.push(text(e.title) + " has no responsible officer. Name the person who must renew it.");
      continue;
    }
    const daysLeft = Math.round((Math.floor(due / dayMs) * dayMs - today) / dayMs);
    const state = !Number.isFinite(now) ? "cannot check" : daysLeft < 0 ? "overdue" : daysLeft <= 30 ? "due soon" : "in good time";
    rows.push({ title: text(e.title), renewsOn: text(e.renews_on), officer: text(e.responsible_officer), state, daysLeft });
  }
  rows.sort((a, b) => a.daysLeft - b.daysLeft);
  return {
    ok: problems.length === 0,
    rows,
    overdue: rows.filter((r) => r.state === "overdue").length,
    dueSoon: rows.filter((r) => r.state === "due soon").length,
    problems,
  };
}

/* Item 54: organisation finance export. Only payments tied to this
   organisation applications are included. Spreadsheet formula
   injection is neutralised and markup is escaped. */
const csvCell = (v: unknown): string => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};
const htmlCell = (v: unknown): string =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function financeExport(payments: unknown, applicationIds: unknown, organisationName: unknown) {
  const problems: string[] = [];
  const ids = new Set<number>();
  if (Array.isArray(applicationIds)) {
    for (const id of applicationIds) {
      const n = finite(id);
      if (n !== null) ids.add(n);
    }
  } else {
    problems.push("Organisation applications cannot be checked, so no export is claimed.");
  }
  if (Array.isArray(applicationIds) && applicationIds.length === 0) {
    problems.push("No organisation applications are loaded, so no finance export is claimed. Wait for loading to finish or file an application first.");
  }
  if (Array.isArray(payments) && payments.length === 0) {
    problems.push("No payments are loaded, so no finance export or zero total is claimed.");
  }
  const rows: Record<string, string | number>[] = [];
  let confirmedTotal = 0;
  let refundedTotal = 0;
  if (!Array.isArray(payments)) {
    problems.push("Payments cannot be checked, so no export is claimed.");
  } else {
    for (const p of payments) {
      if (!isRecord(p)) { problems.push("A payment record is malformed and was left out."); continue; }
      const appId = finite(p.application_id);
      if (appId === null || !ids.has(appId)) continue;
      const amount = finite(p.amount);
      if (amount === null || amount < 0) { problems.push("A payment for this organisation has an amount that cannot be checked and was left out."); continue; }
      const status = text(p.status);
      if (status !== "Confirmed" && status !== "Refunded" && status !== "Recorded") {
        problems.push("A payment for this organisation has a status that cannot be checked and was left out.");
        continue;
      }
      if (status === "Confirmed") confirmedTotal += amount;
      if (status === "Refunded") refundedTotal += amount;
      rows.push({
        date: text(p.created_at),
        service: text(p.service_name),
        tracking: text(p.application_ref),
        billing: text(p.billing_number),
        transaction: text(p.transaction_ref),
        method: text(p.method),
        amount: money(amount),
        status,
      });
    }
  }
  if (rows.length === 0 && problems.length === 0) {
    problems.push("No payments under this organisation were found, so no finance export or zero total is claimed.");
  }
  rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const totals = {
    confirmed: money(confirmedTotal),
    refunded: money(refundedTotal),
    net: money(confirmedTotal - refundedTotal),
    count: rows.length,
  };
  const head = ["Date", "Service", "Tracking number", "Billing number", "Transaction number", "Method", "Amount USD", "Status"];
  const csvLines = [
    head.map(csvCell).join(","),
    ...rows.map((r) => [r.date, r.service, r.tracking, r.billing, r.transaction, r.method, r.amount, r.status].map(csvCell).join(",")),
    ["", "Confirmed total", "", "", "", "", totals.confirmed, ""].map(csvCell).join(","),
    ["", "Refunded total", "", "", "", "", totals.refunded, ""].map(csvCell).join(","),
    ["", "Net total", "", "", "", "", totals.net, ""].map(csvCell).join(","),
  ];
  const org = text(organisationName) || "Organisation";
  const html =
    "<!doctype html><html><head><meta charset=\"utf-8\"><title>PortaGov finance export</title></head>" +
    "<body style=\"font-family:sans-serif;color:#0a2a5e\">" +
    "<h1>PortaGov finance export: " + htmlCell(org) + "</h1>" +
    "<p>Citizens. Services. Connected.</p>" +
    "<table border=\"1\" cellspacing=\"0\" cellpadding=\"6\"><tr>" +
    head.map((h) => "<th>" + htmlCell(h) + "</th>").join("") + "</tr>" +
    rows.map((r) => "<tr>" + [r.date, r.service, r.tracking, r.billing, r.transaction, r.method, r.amount, r.status].map((c) => "<td>" + htmlCell(c) + "</td>").join("") + "</tr>").join("") +
    "</table>" +
    "<p>Confirmed total USD " + totals.confirmed + ". Refunded total USD " + totals.refunded + ". Net total USD " + totals.net + ".</p>" +
    "</body></html>";
  return { ok: problems.length === 0, rows, totals, problems, csv: csvLines.join("\n"), html };
}

/* A real, small PDF built on the device, no library needed. Every
   row is printed: long exports paginate instead of truncating, and
   a refused export prints no totals claim. */
export function financePdf(exported: unknown, organisationName: unknown): string {
  const lines: string[] = [];
  const org = (text(organisationName) || "Organisation").replace(/[^\x20-\x7e]/g, "?");
  lines.push("PortaGov finance export: " + org);
  lines.push("Citizens. Services. Connected.");
  lines.push("");
  if (isRecord(exported) && exported.ok === true && Array.isArray(exported.rows) && exported.rows.length > 0) {
    for (const r of exported.rows as Record<string, unknown>[]) {
      lines.push(
        [text(r.date).slice(0, 10), text(r.service), text(r.tracking), "USD " + String(r.amount ?? ""), text(r.status)]
          .join("  ")
          .replace(/[^\x20-\x7e]/g, "?")
          .slice(0, 110),
      );
    }
    const t = isRecord(exported.totals) ? exported.totals : {};
    lines.push("");
    lines.push("Confirmed total USD " + String(t.confirmed ?? 0) + ". Refunded total USD " + String(t.refunded ?? 0) + ". Net total USD " + String(t.net ?? 0) + ".");
    lines.push("Rows in this export: " + String(exported.rows.length) + ".");
  } else {
    lines.push("No finance export is claimed: payments are still loading, empty or cannot be checked.");
  }
  const esc = (x: string) => x.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const perPage = 48;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += perPage) pages.push(lines.slice(i, i + perPage));
  if (pages.length === 0) pages.push([]);
  /* Objects: 1 catalog, 2 pages, then per page a page object and a
     content object, then the font last. */
  const fontId = 3 + pages.length * 2;
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [" + pages.map((_, i) => String(3 + i * 2) + " 0 R").join(" ") + "] /Count " + String(pages.length) + " >>",
  ];
  pages.forEach((pageLines, i) => {
    const content =
      "BT /F1 11 Tf 48 800 Td 14 TL " +
      pageLines.map((l) => "(" + esc(l) + ") Tj T*").join(" ") +
      " ET";
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents " + String(4 + i * 2) + " 0 R /Resources << /Font << /F1 " + String(fontId) + " 0 R >> >> >>",
    );
    objects.push("<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream");
  });
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += String(i + 1) + " 0 obj\n" + body + "\nendobj\n";
  });
  const xrefAt = pdf.length;
  pdf += "xref\n0 " + String(objects.length + 1) + "\n0000000000 65535 f \n";
  for (const off of offsets) pdf += String(off).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Size " + String(objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + String(xrefAt) + "\n%%EOF";
  return pdf;
}

/* Item 55: government service bus request checker. Approved
   interfaces only, least data, signed, expiring, and direct
   database access is always refused. */
/* Structural field allowlist (FIX6, Relay 7899): only the recorded
   service bus fields may be sent, at the top or nested in a named
   container. Any other field carrying a value refuses, whatever
   its label, so secret values cannot ride along under a label
   nobody listed. */
const SERVICE_BUS_FIELDS = new Set([
  "ministry", "interface_id", "purpose", "citizen_record_scope",
  "signed", "idempotency_key", "approved_by",
  "direct_database_access", "expires_at",
]);
const SERVICE_BUS_CONTAINERS = new Set(["meta", "metadata", "details"]);
const serviceBusUnknownField = (
  value: unknown,
  depth: number,
  seen: Set<object>,
): boolean => {
  if (typeof value !== "object" || value === null) return false;
  if (depth > 32 || seen.has(value)) return true;
  seen.add(value);
  if (Array.isArray(value)) {
    return value.some((item) => serviceBusUnknownField(item, depth + 1, seen));
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const hasValue = child !== null && child !== undefined &&
      !(typeof child === "string" && child.trim() === "");
    if (SERVICE_BUS_CONTAINERS.has(key)) {
      if (hasValue && typeof child !== "object") return true;
    } else if (!SERVICE_BUS_FIELDS.has(key) && hasValue) {
      return true;
    }
    if (serviceBusUnknownField(child, depth + 1, seen)) return true;
  }
  return false;
};

export function serviceBusProblems(request: unknown, now: number): string[] {
  if (!isRecord(request)) return ["No service bus request is open."];
  const problems: string[] = [];
  if (serviceBusUnknownField(request, 0, new Set())) {
    problems.push("Only the recorded service bus fields may be sent. Unknown fields are refused, so secret values cannot ride along.");
  }
  if (!text(request.ministry) || negated(request.ministry)) problems.push("The ministry is not named.");
  const iface = text(request.interface_id).toLowerCase();
  if (!(APPROVED_INTERFACES as readonly string[]).includes(iface)) {
    problems.push("That interface is not approved. Ministries connect through approved interfaces only.");
  }
  if (request.direct_database_access !== false) {
    problems.push("Direct database access is refused. Use the approved interface.");
  }
  if (text(request.connection_string) || text(request.database_url) || text(request.db_host)) {
    problems.push("Database connection details must never be sent to the service bus.");
  }
  if (!text(request.purpose)) problems.push("The purpose of this connection is not recorded.");
  if (text(request.citizen_record_scope).toLowerCase() !== "least data") {
    problems.push("Citizen record scope must be least data, never the full record.");
  }
  if (request.signed !== true) problems.push("The request must be signed.");
  if (!text(request.idempotency_key)) problems.push("An idempotency key is required so a retry cannot act twice.");
  if (!approvalRecorded(request.approved_by)) {
    problems.push("PortaGov approval is not recorded in a canonical completed form. Free text approver names and future, expected, pending or negated approval block.");
  }
  const expiry = time(request.expires_at);
  if (expiry === null) problems.push("Connection expiry is not recorded.");
  else if (!Number.isFinite(now) || expiry <= now) problems.push("This connection approval has expired or the time cannot be checked.");
  else if (expiry - now > 366 * 86400000) problems.push("Connection approval lasts one year at most, then it is reviewed again.");
  return problems;
}
