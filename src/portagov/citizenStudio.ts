/* Pure helpers for citizen items 7 to 9. No storage, no network.
   Photo checks are advice before an officer sees the photo, never a
   promise that a ministry will accept it. */

export type PhotoCheck = {
  label: string;
  state: "good" | "check";
  message: string;
};

export type PhotoMeasure = {
  sourceWidth: number;
  sourceHeight: number;
  brightness: number;
  backgroundBrightness: number;
  backgroundSpread: number;
  sharpness: number;
};

export function assessPassportPhoto(m: PhotoMeasure): PhotoCheck[] {
  const checks: PhotoCheck[] = [];
  const bigEnough = m.sourceWidth >= 600 && m.sourceHeight >= 600;
  checks.push({
    label: "Size and quality",
    state: bigEnough ? "good" : "check",
    message: bigEnough
      ? "The original photo is large enough. PortaGov keeps full quality and does not squeeze it down."
      : "The original photo is small. Use the original full quality photo, not a screenshot or a compressed copy, because this photo is printed in the passport.",
  });
  const lightGood = m.brightness >= 55 && m.brightness <= 245;
  checks.push({
    label: "Light",
    state: lightGood ? "good" : "check",
    message:
      m.brightness < 55
        ? "This photo looks too dark. Take it again in good light, facing a window."
        : m.brightness > 245
          ? "This photo looks washed out. Take it again away from strong light behind you."
          : "The light in this photo looks good.",
  });
  const backgroundGood =
    m.backgroundBrightness >= 190 && m.backgroundSpread <= 45;
  checks.push({
    label: "Background",
    state: backgroundGood ? "good" : "check",
    message: backgroundGood
      ? "The background looks plain and light, as a passport photo needs."
      : "The background does not look plain and light. Stand in front of a plain light wall with nothing behind your head.",
  });
  const sharpGood = m.sharpness >= 6;
  checks.push({
    label: "Sharpness",
    state: sharpGood ? "good" : "check",
    message: sharpGood
      ? "The photo looks sharp enough to read the face clearly."
      : "This photo may be blurry. Hold the phone still, tap the face to focus, and take it again.",
  });
  return checks;
}

export function ageOn(dateOfBirth: string, todayIso: string): number | null {
  const dob = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  const today = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayIso);
  if (!dob || !today) return null;
  const y = Number(dob[1]);
  const mo = Number(dob[2]);
  const d = Number(dob[3]);
  const ty = Number(today[1]);
  const tmo = Number(today[2]);
  const td = Number(today[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== mo - 1 ||
    probe.getUTCDate() !== d
  ) {
    return null;
  }
  let age = ty - y;
  if (tmo < mo || (tmo === mo && td < d)) age -= 1;
  return age;
}

export function familyConsentWording(
  relationship: string,
  dateOfBirth: string,
  todayIso: string,
): string {
  const age = ageOn(dateOfBirth, todayIso);
  if (relationship === "Child" || (age !== null && age < 18)) {
    return "I am this child's parent or guardian, or I have the parent or guardian's permission, and I agree to save them in my family and apply for them from my account. This consent is recorded.";
  }
  return "This person agrees to be saved in my family and to have applications made for them from my account. Family applications need consent, always, and this consent is recorded.";
}

export function validateFamilyMember(input: {
  fullName: string;
  dateOfBirth: string;
  consent: boolean;
  todayIso: string;
}): string | null {
  if (input.fullName.trim().length < 2) return "Add the person's full name.";
  const age = ageOn(input.dateOfBirth, input.todayIso);
  if (age === null) return "Add a real date of birth.";
  if (age < 0) return "The date of birth cannot be in the future.";
  if (age > 130) return "Check the date of birth. That age does not look right.";
  if (!input.consent) {
    return "Consent is needed first. Tick the consent box only when this person, or their parent or guardian, agrees.";
  }
  return null;
}

export function neighbourReceiptText(input: {
  citizenName: string;
  helperName: string;
  serviceName: string;
  reference: string;
  feeUsd: number;
}): string {
  return [
    "PortaGov help a neighbour receipt",
    `Citizen: ${input.citizenName}`,
    `Helper: ${input.helperName}`,
    `Service: ${input.serviceName}`,
    `Tracking number: ${input.reference}`,
    `Service fee: $${input.feeUsd} USD, paid by the citizen through PortaGov.`,
    "The citizen gave one time consent for this help. The helper name is recorded on the application, and the citizen completes documents and payment under the same tracking number.",
  ].join("\n");
}

/* Visible copy carries no long dashes. Dynamic text from records can
   still contain them, so public rendering passes through here. */
export function plainCopy(text: string): string {
  return text
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+-\s+/g, ", ")
    .replace(/,\s*,/g, ",")
    .trim();
}
