/* Citizen items 19 and 20: USSD and SMS channel, and the PortaGov
   assistant answering from approved facts only. Pure helpers, tested
   without a browser. Copy carries no long dashes and no invented
   promise: the USSD short code and the SMS sender are not live yet,
   so wording says preview and queued, never sent or dialled live.
   The assistant never invents: a question with no approved fact
   behind it becomes a help ticket for a real person. */

export interface ChannelApplication {
  reference: string;
  service_name: string;
  institution: string;
  status: string;
  billing_number: string;
  billing_status: string;
  amount_paid: number;
  total_due: number;
  pickup_code?: string;
}

export interface ChannelAppointment {
  application_ref: string;
  kind: string;
  office: string;
  date: string;
  time_slot: string;
  status: string;
  ticket?: string;
}

export const USSD_MENU = [
  "1. Check application status",
  "2. Payment and billing number",
  "3. My next appointment",
  "4. Pickup alert",
] as const;

export type UssdChoice = 1 | 2 | 3 | 4;

function money(n: number): string {
  return `$${Number(n || 0).toFixed(2).replace(/\.00$/, "")}`;
}

export function nextAppointment(
  appointments: ChannelAppointment[],
  reference: string,
  todayIso: string,
): ChannelAppointment | null {
  const ref = reference.trim().toUpperCase();
  const upcoming = appointments
    .filter(
      (a) =>
        (!ref || a.application_ref.toUpperCase() === ref) &&
        a.date >= todayIso &&
        !["cancelled", "attended", "missed", "done"].includes(
          a.status.toLowerCase(),
        ),
    )
    .sort((a, b) => `${a.date} ${a.time_slot}`.localeCompare(`${b.date} ${b.time_slot}`));
  return upcoming[0] ?? null;
}

/* Exact status values only, never substring matching: a status that
   merely contains the word, such as "Not ready" or "Not ready for
   collection", must never read as ready and must never show the
   pickup code. */
const READY_STATUSES = new Set([
  "ready for collection",
  "ready to collect",
  "ready_for_collection",
]);

export function isReadyToCollect(app: ChannelApplication): boolean {
  return READY_STATUSES.has(app.status.trim().toLowerCase());
}

/* Exact billing values only, never substring matching: "Not
   confirmed", "Part paid" and "Unpaid" must never read as paid.
   Only a fully paid billing number counts as confirmed paid. */
const PAID_BILLING_STATUSES = new Set(["paid", "confirmed", "confirmed paid"]);

export function isBillingPaid(app: ChannelApplication): boolean {
  return PAID_BILLING_STATUSES.has(app.billing_status.trim().toLowerCase());
}

/* One USSD screen of plain lines. The pickup code is shown only when
   the document is ready, and only to the signed in member whose own
   application matched the tracking number and phone together. */
export function ussdReply(
  choice: UssdChoice,
  app: ChannelApplication | null,
  appointments: ChannelAppointment[],
  todayIso: string,
): string[] {
  if (!app) {
    return [
      "No application matches that tracking number and phone together.",
      "Check both numbers and try again.",
    ];
  }
  if (choice === 1) {
    return [
      app.service_name,
      `Status: ${app.status}`,
      `Tracking: ${app.reference}`,
      `Institution: ${app.institution}`,
    ];
  }
  if (choice === 2) {
    const paid = isBillingPaid(app);
    return [
      `Billing number: ${app.billing_number || "not issued yet"}`,
      `Payment: ${app.billing_status}`,
      `Paid ${money(app.amount_paid)} of ${money(app.total_due)}`,
      paid
        ? "Payment confirmed. PortaGov can release your application."
        : "Pay only this billing number. Never pay a personal number.",
    ];
  }
  if (choice === 3) {
    const appt = nextAppointment(appointments, app.reference, todayIso);
    if (!appt) {
      return [
        "No upcoming appointment is booked for this application.",
        "Book one in PortaGov under Appointments.",
      ];
    }
    return [
      `Appointment: ${appt.date} ${appt.time_slot}`,
      `Place: ${appt.office}`,
      appt.ticket ? `Queue ticket: ${appt.ticket}` : `Visit: ${appt.kind}`,
      "Bring your ID and your tracking number.",
    ];
  }
  if (isReadyToCollect(app)) {
    return [
      "Ready to collect.",
      app.pickup_code
        ? `Pickup code: ${app.pickup_code}`
        : "Show your ID and tracking number at collection.",
      `Collect from: ${app.institution}`,
      "Bring your ID.",
    ];
  }
  return [
    "Not ready to collect yet.",
    `Status: ${app.status}`,
    "PortaGov will alert you when it is ready.",
  ];
}

export type SmsKind = "status" | "payment" | "appointment" | "pickup";

/* The exact SMS wording for each alert, with its segment count, so a
   citizen can see what will arrive. Until the SMS sender is live
   these are previews of queued messages, never claimed as sent. */
export function smsPreview(
  kind: SmsKind,
  app: ChannelApplication,
  appointments: ChannelAppointment[],
  todayIso: string,
): { text: string; segments: number } {
  let text: string;
  if (kind === "payment") {
    text = `PortaGov: payment for ${app.reference} is ${app.billing_status}. Paid ${money(app.amount_paid)} of ${money(app.total_due)}. Billing ${app.billing_number}. Never pay a personal number.`;
  } else if (kind === "appointment") {
    const appt = nextAppointment(appointments, app.reference, todayIso);
    text = appt
      ? `PortaGov reminder: appointment ${appt.date} ${appt.time_slot} at ${appt.office} for ${app.reference}. Bring your ID and tracking number.`
      : `PortaGov: no upcoming appointment is booked for ${app.reference}. Book one in PortaGov under Appointments.`;
  } else if (kind === "pickup" && isReadyToCollect(app)) {
    text = `PortaGov: ${app.service_name} ${app.reference} is ready to collect from ${app.institution}.${app.pickup_code ? ` Pickup code ${app.pickup_code}.` : ""} Bring your ID.`;
  } else {
    text = `PortaGov: ${app.service_name} ${app.reference} status is ${app.status}. Track it in PortaGov with your tracking number.`;
  }
  const segments = text.length <= 160 ? 1 : Math.ceil(text.length / 153);
  return { text, segments };
}

/* ---------- item 20: assistant, approved facts only ---------- */

export interface AssistantServiceFact {
  id: string;
  name: string;
  ministry: string;
  feeUsd: number;
  processingTime: string;
  collectionPoint: string;
  requirements: string[];
  visitNote: string;
}

export interface AssistantKbFact {
  topic: string;
  question: string;
  answer: string;
}

export interface AssistantFacts {
  services: AssistantServiceFact[];
  kb: AssistantKbFact[];
  ownApplications: ChannelApplication[];
  signedIn: boolean;
}

export interface AssistantAnswer {
  kind: "answer" | "clarify" | "unknown";
  text: string;
  source: string;
  route: string;
}

const STOP = new Set([
  "the", "and", "for", "with", "what", "how", "does", "can", "you",
  "your", "need", "needs", "please", "tell", "about", "this", "that",
  "from", "have", "will", "when", "where", "which", "much", "many",
]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/licen[cs]e/g, "licence")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

const SERVICE_SYNONYMS: Record<string, string[]> = {
  passport: ["passport"],
  birth: ["birth"],
  death: ["death"],
  police: ["police"],
  clearance: ["clearance"],
  "national id": ["national", "identification"],
  business: ["business"],
  tax: ["tax", "tin"],
  driver: ["driver", "licence"],
  vehicle: ["vehicle", "car"],
  marriage: ["marriage", "marry"],
  "work permit": ["work", "permit"],
  deed: ["deed", "land"],
};

function routeFor(question: string): string {
  const q = question.toLowerCase();
  if (/(pay|momo|orange money|billing|refund|receipt)/.test(q)) {
    return "Payments desk";
  }
  if (/(release|held|holding|stuck at portagov)/.test(q)) {
    return "Release team";
  }
  return "Help desk";
}

function unknown(question: string): AssistantAnswer {
  const route = routeFor(question);
  return {
    kind: "unknown",
    text: `I do not have an approved answer for that, so I will not guess. I am passing your question to the ${route} as a ticket, and a real person will answer you.`,
    source: "No approved fact matched",
    route,
  };
}

const PRESETS: { match: RegExp; text: string }[] = [
  {
    match: /(how do i apply|how to apply|start an application|apply for)/,
    text: "Choose the service, sign in or create your account, then follow the checklist one step at a time. Every document must be green before you pay the billing number. Only when payment is confirmed does PortaGov release your application to the institution, and you come in only to collect or for biometrics.",
  },
  {
    match: /(how does payment|pay with|momo|orange money|billing number)/,
    text: "At payment you type any MTN MoMo or Orange Money number you want to pay from. PortaGov gives you a billing number, your phone is prompted to press 1 and enter your PIN on the phone itself, and the screen shows completed with your tracking number. PortaGov will never ask you to pay a personal number, only the official billing number on your application.",
  },
  {
    match: /(track|tracking number|where is my application|status of my)/,
    text: "Sign in as a member, then open Track and enter your tracking number and the phone number on your application. You will see received, checking, released, institution working, ready, or collected. Tracking is for members only, so your details stay private.",
  },
  {
    match: /(abroad|diaspora|embassy|outside liberia|another country)/,
    text: "Liberians abroad can apply from any country. You can choose collection in Liberia or delivery to the Liberian embassy in your country for a $15 fee, shown before you pay. Fees are shown in USD and Liberian dollars before you start.",
  },
  {
    match: /(no national id|without.*id|do not have.*id|don't have.*id)/,
    text: "National ID is never a blocker on PortaGov. You can start with a birth certificate, passport, or voter card, and apply for your national ID inside PortaGov. Your profile is saved once and reused, so you are not asked for the same details twice.",
  },
  {
    match: /(collect|pick ?up|where do i get)/,
    text: "When your document is ready, PortaGov alerts you and your application page shows where to collect and your pickup code. Bring your ID and your tracking number. You only travel in to collect, or for biometrics where the service needs it.",
  },
  {
    match: /(complain|appeal|not happy|wrong decision)/,
    text: "Open your application and use Complaints and appeals on that same tracking number. You get a deadline for an answer, and the case can be escalated if it is not resolved. Keep every message on that same reference.",
  },
  {
    match: /(verify|certificate.*real|check.*certificate)/,
    text: "Open the Verify page and enter the certificate number. PortaGov checks it live and tells you if it is real, expired, or withdrawn. Sharing a certificate is your choice only, after you tick consent.",
  },
  {
    match: /(appointment|book.*visit|reschedule)/,
    text: "Open Appointments to book or reschedule. Your appointment shows the date, time, place, queue ticket, and what to bring, and PortaGov reminds you before the day.",
  },
  {
    match: /(wallet|documents.*again|upload.*twice|reuse)/,
    text: "Your document wallet holds each document once. PortaGov reuses it across applications, warns you before a document expires, and shows you the renewal path, so you are not asked to upload the same document again and again.",
  },
];

export function assistantApprovedAnswer(
  question: string,
  facts: AssistantFacts,
): AssistantAnswer {
  const q = question.trim();
  const lower = q.toLowerCase();
  if (!q) return unknown(q);

  /* Safety first: never handle secrets. */
  if (/(password|pin code|otp|one time code|verification code)/.test(lower)) {
    return {
      kind: "answer",
      text: "PortaGov will never ask for your password, MoMo PIN, or sign in code, here or by phone. Enter your PIN only on your own phone prompt when you pay a billing number. If anyone asks, do not share it and tell the Help desk.",
      source: "Approved safety fact",
      route: "Help desk",
    };
  }

  /* Own application, only for a signed in member who names its
     reference and it is one of their own. Signed out cached data
     must never answer. No guessing the first application. */
  const refMatch = lower.match(/pg[-\s]?\d{4}[-\s]?\d+/);
  if (refMatch) {
    const wanted = refMatch[0].replace(/\s/g, "-").toUpperCase();
    const own = facts.signedIn
      ? facts.ownApplications.find(
          (a) => a.reference.toUpperCase() === wanted,
        )
      : undefined;
    if (own) {
      return {
        kind: "answer",
        text: `${own.service_name} ${own.reference} at ${own.institution} is ${own.status}. Billing ${own.billing_number} is ${own.billing_status}, paid ${money(own.amount_paid)} of ${money(own.total_due)}.${isReadyToCollect(own) ? " It is ready to collect, bring your ID and pickup code." : ""}`,
        source: "Your own application",
        route: "Help desk",
      };
    }
    return {
      kind: "unknown",
      text: facts.signedIn
        ? "That tracking number is not on your account, so I cannot show its details. I am passing this to the Help desk as a ticket so a real person can check it with you."
        : "I cannot show application details until you sign in as a member. Sign in, then use Track with your tracking number and phone. I am also passing this to the Help desk as a ticket.",
      source: "No approved fact matched",
      route: "Help desk",
    };
  }

  /* Approved knowledge base, strong match only, answer word for word. */
  const qTokens = new Set(tokens(q));
  let bestKb: AssistantKbFact | null = null;
  let bestScore = 0;
  for (const article of facts.kb) {
    const hay = new Set(tokens(`${article.topic} ${article.question}`));
    let score = 0;
    for (const t of qTokens) if (hay.has(t)) score++;
    if (score > bestScore) {
      bestScore = score;
      bestKb = article;
    }
  }
  if (bestKb && bestScore >= 2) {
    return {
      kind: "answer",
      text: bestKb.answer,
      source: "Approved knowledge base",
      route: "Help desk",
    };
  }

  /* Service facts from the approved catalogue. */
  const scored = facts.services
    .map((s) => {
      const nameTokens = tokens(s.name);
      let score = 0;
      for (const t of nameTokens) if (qTokens.has(t)) score += 2;
      for (const [phrase, words] of Object.entries(SERVICE_SYNONYMS)) {
        if (
          lower.includes(phrase) &&
          words.some((w) => nameTokens.includes(w))
        ) {
          score += 3;
        }
      }
      return { s, score };
    })
    .filter((x) => x.score >= 3)
    .sort((a, b) => b.score - a.score);

  const wantsFee = /(cost|fee|price|how much|pay)/.test(lower);
  const wantsDocs = /(document|need|require|bring|papers)/.test(lower);
  const wantsTime = /(how long|time|days|when.*ready|duration)/.test(lower);
  const wantsWhere = /(where|collect|pick ?up|office)/.test(lower);
  const wantsApply = /(apply|start|how do i get)/.test(lower);

  if (scored.length > 0 && (wantsFee || wantsDocs || wantsTime || wantsWhere || wantsApply)) {
    const top = scored[0]!.score;
    const tied = scored.filter((x) => x.score === top).map((x) => x.s);
    if (tied.length > 1) {
      const sameFee = tied.every((s) => s.feeUsd === tied[0]!.feeUsd);
      if (!(wantsFee && sameFee && !wantsDocs && !wantsTime)) {
        return {
          kind: "clarify",
          text: `Which one do you mean: ${tied.map((s) => s.name).join(", ")}? Tap the exact name and I will answer from the approved service facts.`,
          source: "Approved service catalogue",
          route: "Help desk",
        };
      }
    }
    const s = tied[0]!;
    const parts: string[] = [];
    if (wantsFee) {
      parts.push(
        tied.length > 1
          ? `${tied.map((x) => x.name).join(" and ")} each cost $${s.feeUsd} USD, shown in USD and Liberian dollars before you start, with no hidden fees.`
          : `${s.name} at ${s.ministry} costs $${s.feeUsd} USD, shown in USD and Liberian dollars before you start, with no hidden fees.`,
      );
    }
    if (wantsDocs) {
      parts.push(
        `${s.name} needs: ${s.requirements.join("; ")}. Documents already in your wallet are reused.`,
      );
    }
    if (wantsTime) {
      parts.push(`${s.name} takes ${s.processingTime}.`);
    }
    if (wantsWhere) {
      parts.push(`Collection: ${s.collectionPoint}. ${s.visitNote}`);
    }
    if (wantsApply && parts.length === 0) {
      parts.push(
        `To apply for ${s.name}, sign in, open the service, and follow the checklist. It needs: ${s.requirements.join("; ")}. The fee is $${s.feeUsd} USD and it takes ${s.processingTime}.`,
      );
    }
    return {
      kind: "answer",
      text: parts.join(" "),
      source: "Approved service catalogue",
      route: "Help desk",
    };
  }

  for (const preset of PRESETS) {
    if (preset.match.test(lower)) {
      return {
        kind: "answer",
        text: preset.text,
        source: "Approved PortaGov facts",
        route: "Help desk",
      };
    }
  }

  return unknown(q);
}
