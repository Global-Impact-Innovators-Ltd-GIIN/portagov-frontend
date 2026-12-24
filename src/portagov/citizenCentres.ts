/* Pure helpers for citizen items 10 to 12. No storage, no network. */

/* Appointment slots are Liberia office time. Africa/Monrovia stays on
   GMT all year, so a slot converts to the citizen timezone from a
   fixed UTC instant. Returns null for anything unparseable, so the
   screen shows Liberia time only rather than a wrong conversion. */
export function appointmentInZone(
  date: string,
  timeSlot: string,
  timeZone: string,
): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(timeSlot);
  if (!d || !t || !timeZone) return null;
  let hour = Number(t[1]);
  const minute = Number(t[2]);
  const meridiem = (t[3] ?? "").toUpperCase();
  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  const instant = new Date(
    Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), hour, minute),
  );
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(instant);
  } catch {
    return null;
  }
}

export function validateReschedule(
  date: string,
  todayIso: string,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Choose a new date.";
  if (date < todayIso) return "Choose a date that has not passed.";
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (day === 0 || day === 6) {
    return "PortaGov offices are open on weekdays only, Monday to Friday. Choose a weekday.";
  }
  return null;
}

/* Any one of the three linked numbers finds the payment: tracking,
   billing or transaction, plus service name. */
export function paymentMatches(
  payment: {
    application_ref: string;
    billing_number: string;
    transaction_ref: string;
    service_name: string;
  },
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    payment.application_ref,
    payment.billing_number,
    payment.transaction_ref,
    payment.service_name,
  ].some((v) => (v ?? "").toLowerCase().includes(q));
}
