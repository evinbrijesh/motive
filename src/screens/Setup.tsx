import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { BigButton, Card, FormField, LangToggle, t } from "../components/ui";
import {
  IconArrowLeft,
  IconCheck,
  IconLock,
  IconLogOut,
  IconMail,
  IconPhone,
  IconShare,
  IconUnlock,
} from "../components/Icons";
import {
  db,
  findPhysioByEmail,
  normalizeEmail,
  updateCaseDetails,
} from "../lib/db";
import {
  extractTextFromFile,
  parseMedicalHistoryText,
  SAMPLE_MEDICAL_RECORDS,
  type ParsedMedicalRecord,
} from "../lib/medicalParser";
import { shareCaregiverChecklist } from "../lib/calendar";
import { buildMonthlyPlan, INJURY_PRESETS } from "../data/exercises";
import { speak } from "../lib/voice";
import { useApp } from "../store";
import type { InjuryCategory, MedicalDocument, RehabPhase, Side } from "../types";

/**
 * Case intake & editor screen with two clean entry paths:
 *   1) Upload / Paste medical history (hospital PDF, prescription photo, or note)
 *      to auto-fill fields & safety phase on-device.
 *   2) Enter or edit every clinical detail manually.
 */
export function Setup() {
  const {
    account,
    cases,
    patient,
    plan,
    editingCase,
    lang,
    setLang,
    setPatient,
    setPlan,
    refreshCases,
    setScreen,
    signOut,
  } = useApp();

  const existing = editingCase ? patient : null;

  const [entryMode, setEntryMode] = useState<"upload" | "manual">(
    existing ? "manual" : "upload"
  );
  const [name, setName] = useState(existing?.name ?? account?.name ?? "");
  const [nameEn, setNameEn] = useState(existing?.nameEn ?? account?.name ?? "");
  const [age, setAge] = useState(existing ? String(existing.age) : "65");
  const [category, setCategory] = useState<InjuryCategory>(
    existing?.injuryCategory ?? "hip_fracture"
  );
  const [condition, setCondition] = useState(
    existing?.condition ?? "Hip fracture - post surgery"
  );
  const [surgeryDate, setSurgeryDate] = useState(
    existing?.surgeryDate ?? new Date().toISOString().slice(0, 10)
  );
  const [side, setSide] = useState<Side>(existing?.affectedSide ?? "right");
  const [phase, setPhase] = useState<RehabPhase>(existing?.phase ?? "mobilization");
  const [therapistEmail, setTherapistEmail] = useState(existing?.therapistEmail ?? "");
  const [therapistName, setTherapistName] = useState(existing?.therapistName ?? "");
  const [therapistPhone, setTherapistPhone] = useState(existing?.therapistPhone ?? "");
  const [rebuildPlanOnEdit, setRebuildPlanOnEdit] = useState(false);

  // Medical document upload & auto-fill state
  const [rawNoteText, setRawNoteText] = useState(
    existing?.medicalDoc?.summaryText ?? ""
  );
  const [attachedDoc, setAttachedDoc] = useState<MedicalDocument | undefined>(
    existing?.medicalDoc
  );
  const [parseReport, setParseReport] = useState<ParsedMedicalRecord | null>(null);
  const [parsing, setParsing] = useState(false);
  const [matchedPhysio, setMatchedPhysio] = useState<string | null>(null);
  const [caregiverNotice, setCaregiverNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const norm = normalizeEmail(therapistEmail);
    if (!norm.includes("@")) {
      setMatchedPhysio(null);
      return;
    }
    void findPhysioByEmail(norm).then((acc) => {
      if (!alive) return;
      setMatchedPhysio(acc ? acc.name : null);
      if (acc) {
        if (!therapistName.trim()) setTherapistName(acc.name);
        if (!therapistPhone.trim() && acc.phone) setTherapistPhone(acc.phone);
      }
    });
    return () => {
      alive = false;
    };
  }, [therapistEmail, therapistName, therapistPhone]);

  const selectCategory = (id: InjuryCategory) => {
    setCategory(id);
    if (existing && id !== existing.injuryCategory) {
      setRebuildPlanOnEdit(true);
    }
    const preset = INJURY_PRESETS.find((p) => p.id === id);
    if (preset) setCondition(preset.defaultCondition);
  };

  const applyParsedRecord = (
    parsed: ParsedMedicalRecord,
    docMeta?: Partial<MedicalDocument>
  ) => {
    if (parsed.name) {
      setName(parsed.name);
      setNameEn(parsed.name);
    }
    if (parsed.age) setAge(String(parsed.age));
    if (parsed.affectedSide) setSide(parsed.affectedSide);
    if (parsed.injuryCategory) {
      setCategory(parsed.injuryCategory);
      if (existing && parsed.injuryCategory !== existing.injuryCategory) {
        setRebuildPlanOnEdit(true);
      }
    }
    if (parsed.condition) setCondition(parsed.condition);
    if (parsed.surgeryDate) setSurgeryDate(parsed.surgeryDate);
    if (parsed.phase) setPhase(parsed.phase);
    if (parsed.therapistName) setTherapistName(parsed.therapistName);
    if (parsed.therapistEmail) setTherapistEmail(parsed.therapistEmail);
    if (parsed.therapistPhone) setTherapistPhone(parsed.therapistPhone);

    if (docMeta?.name) {
      setAttachedDoc({
        name: docMeta.name,
        mimeType: docMeta.mimeType || "text/plain",
        uploadedAt: Date.now(),
        dataUrl: docMeta.dataUrl,
        summaryText: parsed.rawText.slice(0, 1200),
      });
    } else if (parsed.rawText) {
      setAttachedDoc({
        name: "Discharge Note",
        mimeType: "text/plain",
        uploadedAt: Date.now(),
        summaryText: parsed.rawText.slice(0, 1200),
      });
    }

    setParseReport(parsed);
    const count = parsed.matchedFields.length;
    speak(
      lang === "ml"
        ? `മെഡിക്കൽ കുറിപ്പിൽ നിന്ന് ${count} വിവരങ്ങൾ സ്വയം പൂരിപ്പിച്ചു. ദയവായി പരിശോധിച്ച് സേവ് ചെയ്യൂ.`
        : `Auto-filled ${count} fields from the medical note. Please review or edit below before saving.`,
      lang
    );
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setParsing(true);
    try {
      const extracted = await extractTextFromFile(file);
      const combined = [extracted.text, rawNoteText].filter(Boolean).join("\n");
      if (extracted.text) setRawNoteText(extracted.text);
      const parsed = parseMedicalHistoryText(combined || file.name);
      applyParsedRecord(parsed, {
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        dataUrl: extracted.dataUrl,
      });
    } catch {
      setError(
        lang === "ml"
          ? "ഫയൽ വായിക്കാൻ സാധിച്ചില്ല. ടെക്സ്റ്റ് പേസ്റ്റ് ചെയ്യുകയോ മാനുവലായി നൽകുകയോ ചെയ്യാം."
          : "Could not read that file cleanly. Paste the note text below or enter details manually."
      );
    } finally {
      setParsing(false);
    }
  };

  const handleParseNote = () => {
    if (!rawNoteText.trim()) return;
    const parsed = parseMedicalHistoryText(rawNoteText);
    applyParsedRecord(parsed);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim()) {
      setError(lang === "ml" ? "രോഗിയുടെ പേര് നൽകുക." : "Enter the patient's name.");
      return;
    }
    const normEmail = normalizeEmail(therapistEmail);
    if (normEmail && !normEmail.includes("@")) {
      setError(lang === "ml" ? "ശരിയായ ജിമെയിൽ നൽകുക." : "Enter a valid Gmail address.");
      return;
    }

    setBusy(true);
    try {
      const linked = normEmail ? await findPhysioByEmail(normEmail) : undefined;
      const finalTherapistName =
        therapistName.trim() || linked?.name || normEmail || "Physiotherapist";
      const finalTherapistPhone = therapistPhone.trim() || linked?.phone || undefined;

      if (existing?.id) {
        const updated = await updateCaseDetails(existing.id, {
          name: name.trim(),
          nameEn: nameEn.trim() || name.trim(),
          age: Number(age) || 0,
          lang,
          injuryCategory: category,
          condition: condition.trim(),
          surgeryDate: surgeryDate || existing.surgeryDate,
          affectedSide: side,
          phase,
          therapistEmail: normEmail || undefined,
          therapistName: finalTherapistName,
          therapistPhone: finalTherapistPhone,
          medicalDoc: attachedDoc,
        });

        if (rebuildPlanOnEdit || !plan) {
          const monthly = buildMonthlyPlan(category, lang);
          const nextPlan = {
            patientId: existing.id,
            therapistName: finalTherapistName,
            therapistEmail: normEmail || undefined,
            createdAt: Date.now(),
            reviewAt: Date.now() + 7 * 864e5,
            activeWeek: 1 as const,
            weeklySchedule: monthly.weeklySchedule,
            items: monthly.items,
            milestone: monthly.milestone,
          };
          const planId = await db.plans.add(nextPlan);
          setPlan({ ...nextPlan, id: planId });
        } else if (plan.id) {
          await db.plans.update(plan.id, {
            therapistName: finalTherapistName,
            therapistEmail: normEmail || undefined,
          });
          setPlan({
            ...plan,
            therapistName: finalTherapistName,
            therapistEmail: normEmail || undefined,
          });
        }

        await refreshCases();
        if (updated) setPatient(updated);
        speak(
          lang === "ml"
            ? "കേസ് വിവരങ്ങൾ അപ്ഡേറ്റ് ചെയ്തു."
            : "Case details updated.",
          lang
        );
        setScreen("home");
        return;
      }

      const patientRecord = {
        accountId: account?.id,
        name: name.trim(),
        nameEn: nameEn.trim() || name.trim(),
        age: Number(age) || 0,
        lang,
        injuryCategory: category,
        condition: condition.trim(),
        surgeryDate: surgeryDate || new Date().toISOString().slice(0, 10),
        affectedSide: side,
        phase,
        therapistEmail: normEmail || undefined,
        therapistName: finalTherapistName,
        therapistPhone: finalTherapistPhone,
        medicalDoc: attachedDoc,
      };
      const id = await db.patients.add(patientRecord);
      const monthly = buildMonthlyPlan(category, lang);
      const planRecord = {
        patientId: id,
        therapistName: finalTherapistName,
        therapistEmail: normEmail || undefined,
        createdAt: Date.now(),
        reviewAt: Date.now() + 7 * 864e5,
        activeWeek: 1 as const,
        weeklySchedule: monthly.weeklySchedule,
        items: monthly.items,
        milestone: monthly.milestone,
      };
      const planId = await db.plans.add(planRecord);
      await refreshCases();
      setPatient({ ...patientRecord, id });
      setPlan({ ...planRecord, id: planId });
      speak(
        phase === "immobilization"
          ? lang === "ml"
            ? "കേസ് സേവ് ചെയ്തു. ഇപ്പോൾ വിശ്രമ ഘട്ടമാണ്."
            : "Case saved. Active exercises remain paused during immobilization."
          : lang === "ml"
          ? "കേസ് തയ്യാറായി. നമുക്ക് തുടങ്ങാം."
          : "Case created. Your monthly plan is ready.",
        lang
      );
      setScreen("home");
    } finally {
      setBusy(false);
    }
  };

  const isMatched = (field: string) =>
    Boolean(parseReport?.matchedFields.includes(field));

  const autoBadge = (field: string) =>
    isMatched(field) ? (
      <span className="ml-2 inline-flex items-center rounded-md bg-mossSoft px-1.5 py-0.5 text-[10px] font-bold text-moss">
        {lang === "ml" ? "സ്വയം പൂരിപ്പിച്ചത്" : "Auto-filled"}
      </span>
    ) : null;

  const inputCls =
    "w-full rounded-xl border border-fieldLine bg-white px-3.5 py-3 text-base text-ink placeholder:text-slate/70 focus:border-moss focus:outline-none";

  return (
    <main className="mx-auto max-w-[440px] space-y-5 px-4 pb-16 pt-5">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {(cases.length > 0 || existing) && (
            <button
              type="button"
              onClick={() => setScreen("home")}
              aria-label={t("backHome", lang)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink"
            >
              <IconArrowLeft size={18} />
            </button>
          )}
          <span className="text-base font-extrabold text-ink">Motive</span>
        </div>
        <div className="flex items-center gap-2">
          <LangToggle lang={lang} onChange={setLang} />
          <button
            type="button"
            onClick={signOut}
            aria-label={t("signOut", lang)}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink hover:bg-paper"
          >
            <IconLogOut size={15} />
            <span>{t("signOut", lang)}</span>
          </button>
        </div>
      </header>

      <section className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">
          {existing
            ? lang === "ml"
              ? "കേസ് വിവരങ്ങൾ തിരുത്തുക"
              : "Edit case details"
            : lang === "ml"
            ? "പുതിയ കേസ് തുടങ്ങുക"
            : "Start a new rehab case"}
        </h1>
        <p className="text-sm text-slate">
          {lang === "ml"
            ? "മെഡിക്കൽ റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്ത് വിവരങ്ങൾ സ്വയം പൂരിപ്പിക്കുകയോ നേരിട്ട് ടൈപ്പ് ചെയ്യുകയോ ചെയ്യാം."
            : "Upload or paste a hospital discharge note to auto-fill, or enter and edit details manually."}
        </p>
      </section>

      {/* 2-Option Path Selector */}
      <div
        role="tablist"
        aria-label={lang === "ml" ? "വിവരങ്ങൾ നൽകുന്ന രീതി" : "Setup input method"}
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-line bg-white p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={entryMode === "upload"}
          onClick={() => setEntryMode("upload")}
          className={`rounded-xl px-3 py-2.5 text-xs font-bold transition ${
            entryMode === "upload" ? "bg-moss text-white" : "text-slate hover:text-ink"
          }`}
        >
          {lang === "ml" ? "മെഡിക്കൽ റിപ്പോർട്ട് അപ്‌ലോഡ്" : "1. Upload Medical Record"}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={entryMode === "manual"}
          onClick={() => setEntryMode("manual")}
          className={`rounded-xl px-3 py-2.5 text-xs font-bold transition ${
            entryMode === "manual" ? "bg-ink text-white" : "text-slate hover:text-ink"
          }`}
        >
          {lang === "ml" ? "മാനുവലായി നൽകുക / തിരുത്തുക" : "2. Enter / Edit Manually"}
        </button>
      </div>

      {/* Option 1: Upload / Paste Medical Record for Auto-Fill */}
      {entryMode === "upload" && (
        <Card className="space-y-4 border-moss/30 bg-mossSoft/40">
          <div className="space-y-1">
            <h2 className="text-sm font-extrabold text-ink">
              {lang === "ml"
                ? "ഡിസ്ചാർജ് സമ്മറി / ഡോക്ടറുടെ കുറിപ്പ് അപ്‌ലോഡ് ചെയ്യുക"
                : "Upload discharge summary or prescription"}
            </h2>
            <p className="text-xs leading-relaxed text-slate">
              {lang === "ml"
                ? "PDF, ഫോട്ടോ, അല്ലെങ്കിൽ ഡോക്ടറുടെ സന്ദേശം താഴെ നൽകിയാൽ പേര്, പരിക്ക്, സുരക്ഷാ ഘട്ടം, ഫിസിയോ വിവരങ്ങൾ എന്നിവ സ്വയം പൂരിപ്പിക്കും."
                : "Attach a hospital PDF, prescription photo, or paste the doctor's note below. Motive extracts diagnosis, side, immobilization rules, and therapist contact automatically."}
            </p>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-moss/45 bg-white px-4 py-4 text-center transition hover:border-moss">
            <span className="text-sm font-bold text-moss">
              {parsing
                ? lang === "ml"
                  ? "വിവരങ്ങൾ വായിക്കുന്നു..."
                  : "Reading document..."
                : lang === "ml"
                ? "PDF / ഫോട്ടോ / ഫയൽ തിരഞ്ഞെടുക്കുക"
                : "Choose PDF, Photo, or Text file"}
            </span>
            <span className="text-[11px] text-slate">
              {lang === "ml"
                ? "എല്ലാ വിവരങ്ങളും നിങ്ങളുടെ ഫോണിൽ മാത്രം പരിശോധിക്കുന്നു"
                : "Processed 100% locally on this device (.pdf, .jpg, .png, .txt)"}
            </span>
            <input
              type="file"
              accept=".pdf,.txt,.md,.json,image/*"
              onChange={(e) => void handleFileUpload(e)}
              className="sr-only"
            />
          </label>

          <FormField
            htmlFor="medical-paste"
            label={
              lang === "ml"
                ? "അല്ലെങ്കിൽ കുറിപ്പ് ഇവിടെ പേസ്റ്റ് ചെയ്യുക"
                : "Or paste medical note / WhatsApp text"
            }
          >
            <textarea
              id="medical-paste"
              rows={4}
              value={rawNoteText}
              onChange={(e) => setRawNoteText(e.target.value)}
              placeholder={
                lang === "ml"
                  ? "ഉദാ: Patient Name: ..., Age: 68, Diagnosis: Left Hip ORIF, Non-weight bearing slab..."
                  : "e.g. Patient Name: Lakshmi, Age: 71, Left Hip ORIF, POP slab immobilization, Physio: dr.meera@gmail.com..."
              }
              className="w-full rounded-xl border border-fieldLine bg-white px-3.5 py-2.5 text-xs font-medium text-ink focus:border-moss focus:outline-none"
            />
          </FormField>

          <BigButton
            type="button"
            variant="primary"
            disabled={!rawNoteText.trim() || parsing}
            onClick={handleParseNote}
          >
            {lang === "ml" ? "വിവരങ്ങൾ സ്വയം പൂരിപ്പിക്കുക" : "Auto-fill form from note"}
          </BigButton>

          {/* 1-Tap Sample Medical Notes */}
          <div className="space-y-1.5 border-t border-moss/15 pt-3">
            <p className="text-[11px] font-bold text-slate">
              {lang === "ml"
                ? "പരീക്ഷിക്കാനായി ഒരു സാമ്പിൾ റിപ്പോർട്ട് തൊടുക:"
                : "Try auto-fill with a sample discharge note:"}
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {SAMPLE_MEDICAL_RECORDS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    setRawNoteText(sample.text);
                    applyParsedRecord(parseMedicalHistoryText(sample.text), {
                      name: `${sample.id}.txt`,
                      mimeType: "text/plain",
                    });
                  }}
                  className="rounded-xl border border-moss/25 bg-white px-3 py-2 text-left text-xs font-semibold text-moss hover:bg-paper"
                >
                  {sample.label[lang]}
                </button>
              ))}
            </div>
          </div>

          {/* Attached File & Parse Summary */}
          {attachedDoc && (
            <div className="space-y-2 rounded-xl border border-moss/25 bg-white p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                  <IconCheck size={14} className="text-moss" />
                  <span className="truncate">{attachedDoc.name}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachedDoc(undefined);
                    setParseReport(null);
                  }}
                  className="font-semibold text-crimson"
                >
                  {lang === "ml" ? "നീക്കുക" : "Remove"}
                </button>
              </div>
              {attachedDoc.dataUrl?.startsWith("data:image/") && (
                <img
                  src={attachedDoc.dataUrl}
                  alt={attachedDoc.name}
                  className="max-h-40 w-full rounded-lg border border-line object-contain bg-paper"
                />
              )}
              {parseReport && (
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-moss">
                    {parseReport.matchedFields.length > 0
                      ? lang === "ml"
                        ? `${parseReport.matchedFields.length} വിവരങ്ങൾ കണ്ടെത്തി. താഴെ പരിശോധിക്കുകയോ മാറ്റുകയോ ചെയ്യാം.`
                        : `Auto-filled ${parseReport.matchedFields.length} field(s). Review or adjust anything below.`
                      : lang === "ml"
                      ? "ഫയൽ ചേർത്തു. ചിത്രത്തിലെ വിവരങ്ങൾ താഴെ നൽകുകയോ പേസ്റ്റ് ചെയ്യുകയോ ചെയ്യുക."
                      : "Attachment saved. If this is a scanned photo, verify or type any missing fields below."}
                  </p>
                  {parseReport.phaseReason && (
                    <p className="text-slate">{parseReport.phaseReason[lang]}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Caregiver WhatsApp Helper */}
      <button
        type="button"
        onClick={async () => {
          const res = await shareCaregiverChecklist(
            {
              name: name.trim() || "Patient",
              age: Number(age) || 65,
              lang,
              condition: condition.trim() || "Rehab",
              surgeryDate,
              affectedSide: side,
              phase,
              therapistName: therapistName.trim(),
              therapistPhone: therapistPhone.trim(),
            },
            lang
          );
          setCaregiverNotice(
            res === "whatsapp"
              ? lang === "ml"
                ? "WhatsApp വഴി സഹായ കുറിപ്പ് തുറന്നു."
                : "Opened caregiver checklist in WhatsApp."
              : lang === "ml"
              ? "കുടുംബാംഗത്തിന് സഹായ കുറിപ്പ് അയച്ചു."
              : "Shared caregiver setup guide."
          );
        }}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-xs font-bold text-ink hover:bg-paper"
      >
        <IconShare size={15} className="text-moss" />
        <span>
          {lang === "ml"
            ? "സഹായി/കുടുംബാംഗത്തിന് സെറ്റപ്പ് നിർദ്ദേശങ്ങൾ അയക്കുക"
            : "Send caregiver phone-setup guide (WhatsApp)"}
        </span>
      </button>
      {caregiverNotice && (
        <p className="text-center text-xs font-semibold text-moss">{caregiverNotice}</p>
      )}

      {/* Review & Edit Structured Form (Always visible below both paths) */}
      <form onSubmit={handleSave} className="space-y-4" noValidate>
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-ink">
              {entryMode === "upload"
                ? lang === "ml"
                  ? "വിവരങ്ങൾ പരിശോധിക്കുകയും തിരുത്തുകയും ചെയ്യുക"
                  : "Review & edit details"
                : lang === "ml"
                ? "രോഗിയുടെ വിവരങ്ങൾ"
                : "Patient details"}
            </h2>
          </div>

          <FormField
            htmlFor="case-name"
            label={`${t("patientName", lang)}`}
          >
            <div className="mb-1 flex items-center">{autoBadge("name")}</div>
            <input
              id="case-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Patient full name"
              className={inputCls}
            />
          </FormField>

          <FormField
            htmlFor="case-name-en"
            label={
              lang === "ml"
                ? "ഇംഗ്ലീഷിലുള്ള പേര് (റിപ്പോർട്ടിനായി)"
                : "English name (for clinical PDF)"
            }
          >
            <input
              id="case-name-en"
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="Name in Latin script"
              className={inputCls}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField htmlFor="case-age" label={t("age", lang)}>
              <div className="mb-1 flex items-center">{autoBadge("age")}</div>
              <input
                id="case-age"
                type="text"
                inputMode="numeric"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className={inputCls}
              />
            </FormField>

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-semibold text-ink">
                {t("side", lang)}
                {autoBadge("affectedSide")}
              </legend>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {(["left", "right"] as Side[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={side === s}
                    onClick={() => setSide(s)}
                    className={`rounded-xl border py-3 text-sm font-semibold transition ${
                      side === s
                        ? "border-moss bg-moss text-white"
                        : "border-line bg-paper text-slate hover:text-ink"
                    }`}
                  >
                    {t(s, lang)}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <FormField
            htmlFor="case-surgery-date"
            label={lang === "ml" ? "ശസ്ത്രക്രിയ / പരിക്ക് തീയതി" : "Surgery or injury date"}
          >
            <div className="mb-1 flex items-center">{autoBadge("surgeryDate")}</div>
            <input
              id="case-surgery-date"
              type="date"
              value={surgeryDate}
              onChange={(e) => setSurgeryDate(e.target.value)}
              className={inputCls}
            />
          </FormField>
        </Card>

        {/* Injury / Accident Selection */}
        <Card className="space-y-3">
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-ink">
              {lang === "ml" ? "പരിക്ക് / അപകട വിഭാഗം" : "Injury or surgery type"}
              {autoBadge("injuryCategory")}
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {INJURY_PRESETS.map((preset) => {
                const active = category === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectCategory(preset.id)}
                    className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                      active
                        ? "border-moss bg-mossSoft text-moss"
                        : "border-line bg-paper text-ink hover:border-fieldLine"
                    }`}
                  >
                    {preset.label[lang]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <FormField htmlFor="case-condition" label={t("condition", lang)}>
            <div className="mb-1 flex items-center">{autoBadge("condition")}</div>
            <input
              id="case-condition"
              type="text"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className={inputCls}
            />
          </FormField>

          {existing && (
            <label className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={rebuildPlanOnEdit}
                onChange={(e) => setRebuildPlanOnEdit(e.target.checked)}
                className="h-4 w-4 accent-moss"
              />
              <span>
                {lang === "ml"
                  ? "ഈ പരിക്കിനനുസരിച്ച് 4 ആഴ്ച പ്ലാൻ പുതുക്കുക"
                  : "Rebuild 4-week monthly exercise plan for selected injury"}
              </span>
            </label>
          )}
        </Card>

        {/* Clinical Phase Gate: Immobilization vs Mobilization */}
        <Card className="space-y-3">
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-ink">
              {lang === "ml" ? "നിലവിലെ ചികിത്സാ ഘട്ടം" : "Current rehabilitation phase"}
              {autoBadge("phase")}
            </legend>
            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                aria-pressed={phase === "mobilization"}
                onClick={() => setPhase("mobilization")}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  phase === "mobilization"
                    ? "border-moss bg-mossSoft"
                    : "border-line bg-paper hover:border-fieldLine"
                }`}
              >
                <IconUnlock
                  size={18}
                  className={`mt-0.5 shrink-0 ${
                    phase === "mobilization" ? "text-moss" : "text-slate"
                  }`}
                />
                <div>
                  <span className="block text-sm font-bold text-ink">
                    {lang === "ml"
                      ? "മൊബിലൈസേഷൻ ഘട്ടം (Mobilization)"
                      : "Mobilization phase (Cleared for movement)"}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate">
                    {lang === "ml"
                      ? "ഡോക്ടറോ ഫിസിയോയോ വ്യായാമം തുടങ്ങാൻ അനുമതി നൽകി."
                      : "Choose only if your doctor or physiotherapist cleared active exercises."}
                  </span>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={phase === "immobilization"}
                onClick={() => setPhase("immobilization")}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  phase === "immobilization"
                    ? "border-crimson bg-crimsonSoft"
                    : "border-line bg-paper hover:border-fieldLine"
                }`}
              >
                <IconLock
                  size={18}
                  className={`mt-0.5 shrink-0 ${
                    phase === "immobilization" ? "text-crimson" : "text-slate"
                  }`}
                />
                <div>
                  <span className="block text-sm font-bold text-ink">
                    {lang === "ml"
                      ? "ഇമ്മൊബിലൈസേഷൻ ഘട്ടം (Immobilization)"
                      : "Immobilization phase (Cast / strict rest)"}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate">
                    {lang === "ml"
                      ? "എല്ല് കൂടുന്നതുവരെ വ്യായാമങ്ങൾ സുരക്ഷയ്ക്കായി ലോക്ക് ചെയ്യും."
                      : "Active exercises stay locked until your physiotherapist clears mobilization."}
                  </span>
                </div>
              </button>
            </div>
          </fieldset>
        </Card>

        {/* Connect Physiotherapist via Gmail & Phone */}
        <Card className="space-y-3.5">
          <FormField
            htmlFor="physio-email"
            label={
              lang === "ml"
                ? "ഫിസിയോതെറാപ്പിസ്റ്റിന്റെ ജിമെയിൽ"
                : "Connect physiotherapist (Gmail)"
            }
            hint={
              matchedPhysio
                ? lang === "ml"
                  ? `ബന്ധിപ്പിച്ചു: ${matchedPhysio}`
                  : `Connected to registered physiotherapist: ${matchedPhysio}`
                : lang === "ml"
                ? "ഫിസിയോ ഈ ജിമെയിൽ ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യുമ്പോൾ കേസ് ലഭിക്കും."
                : "Your case automatically links when your physiotherapist signs in with this Gmail."
            }
          >
            <div className="mb-1 flex items-center">{autoBadge("therapistEmail")}</div>
            <div className="relative">
              <input
                id="physio-email"
                type="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={therapistEmail}
                onChange={(e) => setTherapistEmail(e.target.value)}
                placeholder="physio@gmail.com"
                className={`${inputCls} pl-10`}
              />
              <IconMail
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate"
              />
            </div>
          </FormField>

          <FormField htmlFor="physio-name" label={t("therapist", lang)}>
            <div className="mb-1 flex items-center">{autoBadge("therapistName")}</div>
            <input
              id="physio-name"
              type="text"
              value={therapistName}
              onChange={(e) => setTherapistName(e.target.value)}
              placeholder={lang === "ml" ? "ഡോക്ടറുടെ പേര് (ഓപ്ഷണൽ)" : "Doctor or clinic name"}
              className={inputCls}
            />
          </FormField>

          <FormField
            htmlFor="physio-phone"
            label={
              lang === "ml"
                ? "ഫിസിയോതെറാപ്പിസ്റ്റിന്റെ ഫോൺ (അടിയന്തര കോളിനായി)"
                : "Physiotherapist phone (for emergency Call)"
            }
          >
            <div className="mb-1 flex items-center">{autoBadge("therapistPhone")}</div>
            <div className="relative">
              <input
                id="physio-phone"
                type="tel"
                inputMode="tel"
                value={therapistPhone}
                onChange={(e) => setTherapistPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className={`${inputCls} pl-10`}
              />
              <IconPhone
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate"
              />
            </div>
          </FormField>
        </Card>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-crimson/30 bg-crimsonSoft px-3.5 py-2.5 text-sm font-medium text-crimson"
          >
            {error}
          </div>
        )}

        <BigButton type="submit" disabled={busy}>
          {busy
            ? lang === "ml"
              ? "സേവ് ചെയ്യുന്നു..."
              : "Saving..."
            : existing
            ? lang === "ml"
              ? "മാറ്റങ്ങൾ സേവ് ചെയ്യുക"
              : "Save case updates"
            : lang === "ml"
            ? "കേസ് സേവ് ചെയ്ത് തുടരുക"
            : "Create case & build monthly plan"}
        </BigButton>
      </form>
    </main>
  );
}
