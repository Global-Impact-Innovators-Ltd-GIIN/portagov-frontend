/* Pure helpers for citizen items 13 to 15. No storage, no network.
   Item 13 tracking centre, item 14 secure inbox, item 15 complaints
   and appeals with an answer deadline and escalation. Visible copy
   here carries no dashes, per the standing design rule. */

/* ---------- item 13: tracking centre ---------- */

/* The six citizen stages, in order. Every backend status maps to
   exactly one stage, so the journey a citizen sees is always the
   same six steps, whichever desk holds the application. */
export const TRACKING_STAGES = [
  {
    label: "Received",
    meaning: "PortaGov has your application and your tracking number.",
  },
  {
    label: "Checking",
    meaning: "PortaGov is checking your documents and your payment.",
  },
  {
    label: "Released",
    meaning: "PortaGov has released your application to the institution.",
  },
  {
    label: "Institution working",
    meaning: "The institution is working on your application now.",
  },
  {
    label: "Ready to collect",
    meaning: "Your document is ready. Bring your pickup code and your ID.",
  },
  {
    label: "Collected",
    meaning: "You have collected your document. This service is complete.",
  },
] as const;

const STAGE_BY_STATUS: Record<string, number> = {
  "Submitted to PortaGov": 0,
  "Under review by PortaGov": 1,
  "Payment confirmed": 1,
  "Released to institution": 2,
  "Received by institution": 2,
  "In review at institution": 3,
  "Appointment set": 3,
  "Ready for collection": 4,
  Completed: 5,
};

/* Returns the stage index, or null when the application needs the
   citizen first, or the status is not one PortaGov knows. Null is
   shown as an attention message, never as a guessed stage. */
export function trackingStageIndex(status: string): number | null {
  const idx = STAGE_BY_STATUS[status];
  return idx === undefined ? null : idx;
}

export function needsCitizenAction(status: string): boolean {
  return status === "More information needed";
}

/* The only status wording the tracking centre shows. It is fixed
   per status, written for citizens. A private officer note is
   never passed through here, so nothing internal can leak onto a
   tracking screen by accident. */
const PUBLIC_MESSAGE_BY_STATUS: Record<string, string> = {
  "Submitted to PortaGov":
    "We have received your application. PortaGov will check it next and update you here and on your phone.",
  "Under review by PortaGov":
    "PortaGov is checking your application. The institution receives it only when PortaGov releases it.",
  "Payment confirmed":
    "Your payment is confirmed. PortaGov will release your application to the institution next.",
  "Released to institution":
    "PortaGov has released your application to the institution. PortaGov keeps tracking it with you.",
  "Received by institution":
    "The institution has received your application from PortaGov.",
  "In review at institution":
    "The institution is working on your application. Watch your secure inbox for their messages.",
  "Appointment set":
    "Your visit is booked. Open the full application for the date, the time and what to bring.",
  "Ready for collection":
    "Your document is ready to collect. Bring your pickup code and your ID.",
  Completed: "This service is complete. Thank you for using PortaGov.",
  "More information needed":
    "One more thing is needed from you. Sign in and open the full application to see what to send.",
};

export function publicStatusMessage(status: string): string {
  return (
    PUBLIC_MESSAGE_BY_STATUS[status] ??
    "Follow this application in your PortaGov account for updates."
  );
}

/* ---------- item 14: secure inbox ---------- */

export type MessageSender = "PortaGov" | "Institution" | "You";

/* Who wrote a message, from the stored kind alone. Institution
   thread messages are stored as "Direct from <institution>" and
   citizen replies as "Citizen to <institution>". Everything else
   is a PortaGov update. The label names the institution when the
   kind carries it, so the citizen always knows who is speaking. */
export function messageSender(kind: string): {
  who: MessageSender;
  label: string;
} {
  const k = (kind ?? "").trim();
  if (k.startsWith("Direct from ")) {
    const name = k.slice("Direct from ".length).trim();
    return { who: "Institution", label: name || "The institution" };
  }
  if (k.startsWith("Citizen to ")) {
    return { who: "You", label: "You" };
  }
  return { who: "PortaGov", label: "PortaGov" };
}

export type InboxFilter = "All" | MessageSender;

/* One inbox search across sender, words and tracking number, so a
   citizen who only remembers the tracking number still finds the
   thread. The reference comes from the application the message
   belongs to, the same number on the receipt and the tracking
   centre. */
export function inboxMessageMatches(
  message: { kind: string; body: string },
  reference: string,
  query: string,
  filter: InboxFilter,
): boolean {
  if (filter !== "All" && messageSender(message.kind).who !== filter) {
    return false;
  }
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    reference ?? "",
    message.kind ?? "",
    message.body ?? "",
    messageSender(message.kind).label,
  ].some((v) => v.toLowerCase().includes(q));
}

/* ---------- item 15: complaints and appeals ---------- */

/* PortaGov answers a complaint or appeal within five working days
   of the day it was filed. The deadline is computed from the
   filing date alone, skipping Saturdays and Sundays, so the date
   the citizen sees is the same date PortaGov works to. */
export const COMPLAINT_ANSWER_WORKING_DAYS = 5;

export function complaintDeadline(
  filedAtIso: string,
  workingDays: number = COMPLAINT_ANSWER_WORKING_DAYS,
): string | null {
  const filed = new Date(filedAtIso);
  if (Number.isNaN(filed.getTime())) return null;
  const d = new Date(
    Date.UTC(filed.getUTCFullYear(), filed.getUTCMonth(), filed.getUTCDate()),
  );
  let left = workingDays;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) left -= 1;
  }
  return d.toISOString().slice(0, 10);
}

export type ComplaintEscalation = {
  level: "answered" | "waiting" | "due soon" | "overdue";
  deadline: string | null;
  label: string;
};

/* Where a case stands against its answer deadline. Resolved is
   answered, whatever the date. Past the deadline with no answer,
   the case stands escalated on the application until PortaGov
   replies. Dates are compared as plain calendar days. */
export function complaintEscalation(
  filedAtIso: string,
  status: string,
  todayIso: string,
): ComplaintEscalation {
  const deadline = complaintDeadline(filedAtIso);
  if (status === "Resolved") {
    return { level: "answered", deadline, label: "Answered by PortaGov." };
  }
  if (!deadline) {
    return {
      level: "waiting",
      deadline: null,
      label: "With PortaGov for review.",
    };
  }
  if (todayIso > deadline) {
    return {
      level: "overdue",
      deadline,
      label:
        "Past the answer date, so this case stands escalated with PortaGov until you get a reply.",
    };
  }
  if (todayIso === deadline) {
    return {
      level: "due soon",
      deadline,
      label: "PortaGov owes you an answer by today.",
    };
  }
  return {
    level: "waiting",
    deadline,
    label: "With PortaGov for review, inside the answer time.",
  };
}
