import type { Lang, Patient, Plan } from "../types";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toIcsLocal(d: Date): string {
  return (
    `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}` +
    `T${pad2(d.getHours())}${pad2(d.getMinutes())}00`
  );
}

/**
 * Generates and downloads a recurring 3x/week morning physiotherapy reminder
 * (.ics) that opens natively in Android Google Calendar and iPhone Calendar.
 */
export function downloadRehabReminderIcs(patient: Patient, plan: Plan, lang: Lang): void {
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 20 * 60 * 1000);

  const summary =
    lang === "ml"
      ? `Motive വ്യായാമം (${patient.name})`
      : `Motive Home Physiotherapy (${patient.name})`;
  const desc = [
    `${patient.condition} (${patient.affectedSide})`,
    `Milestone: ${plan.milestone}`,
    patient.therapistName ? `Physiotherapist: ${patient.therapistName}` : "",
    patient.therapistPhone ? `Clinic Phone: ${patient.therapistPhone}` : "",
  ]
    .filter(Boolean)
    .join("\\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Motive Rehab//EN",
    "BEGIN:VEVENT",
    `UID:motive-${patient.id ?? "case"}-${Date.now()}@motive.rehab`,
    `DTSTAMP:${toIcsLocal(new Date())}`,
    `DTSTART:${toIcsLocal(start)}`,
    `DTEND:${toIcsLocal(end)}`,
    "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=12",
    `SUMMARY:${summary}`,
    `DESCRIPTION:${desc}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT10M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${summary}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "motive-rehab-reminder.ics";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Shares a practical phone-propping & safety checklist with a son, daughter,
 * or caregiver via native share sheet, WhatsApp, or clipboard.
 */
export async function shareCaregiverChecklist(
  patient: Patient,
  lang: Lang
): Promise<"shared" | "whatsapp" | "copied"> {
  const appUrl = typeof window !== "undefined" ? window.location.origin : "";
  const text =
    lang === "ml"
      ? `Motive സഹായ കുറിപ്പ് (${patient.name}):\n1) വ്യായാമം തുടങ്ങുന്നതിന് മുൻപ് ഫോൺ 2 മീറ്റർ അകലെ നേരെ നിർത്തുക (മുഴുവൻ കൈ/കാൽ കാണണം).\n2) വേദന 7-ൽ കൂടുതലാണെങ്കിൽ അന്ന് വ്യായാമം ചെയ്യരുത്.\n3) ശബ്ദ സഹായത്തിനും വലുതാക്കി കാണാനും 'A+' അമർത്താം.${appUrl ? `\nലിങ്ക്: ${appUrl}` : ""}`
      : `Motive Caregiver Setup Guide for ${patient.name}:\n1) Place the phone ~2m away facing them so the full exercising arm/leg is visible.\n2) Tap 'A+' on screen anytime for Large Senior Mode & calm simplified controls.\n3) If pain is 7+/10 or sharp, stop immediately and call ${patient.therapistPhone || patient.therapistName || "their physiotherapist"}.${appUrl ? `\nApp link: ${appUrl}` : ""}`;

  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    try {
      await nav.share({ title: "Motive Caregiver Setup", text });
      return "shared";
    } catch {
      /* fallback below */
    }
  }

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    }
  } catch {
    /* ignore */
  }

  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, "_blank", "noopener,noreferrer");
  return "whatsapp";
}
