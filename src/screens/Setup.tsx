import { useEffect, useState, type FormEvent } from "react";
import { BigButton, Card, FormField, LangToggle, t } from "../components/ui";
import { IconArrowLeft, IconLock, IconLogOut, IconMail, IconUnlock } from "../components/Icons";
import { db, findPhysioByEmail, normalizeEmail } from "../lib/db";
import { buildMonthlyPlan, INJURY_PRESETS } from "../data/exercises";
import { speak } from "../lib/voice";
import { useApp } from "../store";
import type { InjuryCategory, RehabPhase, Side } from "../types";

/**
 * Case intake screen: patient starts a new rehab case, selects injury type,
 * sets initial clinical phase (immobilization vs mobilization gate), and links
 * their physiotherapist via Gmail.
 */
export function Setup() {
  const {
    account,
    cases,
    lang,
    setLang,
    setPatient,
    setPlan,
    refreshCases,
    setScreen,
    signOut,
  } = useApp();

  const [name, setName] = useState(account?.name ?? "");
  const [nameEn, setNameEn] = useState(account?.name ?? "");
  const [age, setAge] = useState("65");
  const [category, setCategory] = useState<InjuryCategory>("hip_fracture");
  const [condition, setCondition] = useState("Hip fracture - post surgery");
  const [side, setSide] = useState<Side>("right");
  const [phase, setPhase] = useState<RehabPhase>("mobilization");
  const [therapistEmail, setTherapistEmail] = useState("");
  const [therapistName, setTherapistName] = useState("");
  const [matchedPhysio, setMatchedPhysio] = useState<string | null>(null);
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
      if (acc && !therapistName.trim()) {
        setTherapistName(acc.name);
      }
    });
    return () => {
      alive = false;
    };
  }, [therapistEmail, therapistName]);

  const selectCategory = (id: InjuryCategory) => {
    setCategory(id);
    const preset = INJURY_PRESETS.find((p) => p.id === id);
    if (preset) setCondition(preset.defaultCondition);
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
      const patientRecord = {
        accountId: account?.id,
        name: name.trim(),
        nameEn: nameEn.trim() || name.trim(),
        age: Number(age) || 0,
        lang,
        injuryCategory: category,
        condition: condition.trim(),
        surgeryDate: new Date().toISOString().slice(0, 10),
        affectedSide: side,
        phase,
        therapistEmail: normEmail || undefined,
        therapistName: therapistName.trim() || linked?.name || normEmail || "Physiotherapist",
        therapistPhone: linked?.phone,
      };
      const id = await db.patients.add(patientRecord);
      const monthly = buildMonthlyPlan(category, lang);
      const planRecord = {
        patientId: id,
        therapistName: patientRecord.therapistName,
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

  const inputCls =
    "w-full rounded-xl border border-fieldLine bg-white px-3.5 py-3 text-base text-ink placeholder:text-slate/70 focus:border-moss focus:outline-none";

  return (
    <main className="mx-auto max-w-[440px] space-y-5 px-4 pb-16 pt-5">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {cases.length > 0 && (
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
          {lang === "ml" ? "പുതിയ കേസ് തുടങ്ങുക" : "Start a new rehab case"}
        </h1>
        <p className="text-sm text-slate">
          {lang === "ml"
            ? "പരിക്ക് വിവരങ്ങളും ഫിസിയോതെറാപ്പിസ്റ്റിന്റെ ജിമെയിലും നൽകുക."
            : "Enter injury details, current clinical phase, and connect your physiotherapist."}
        </p>
      </section>

      <form onSubmit={handleSave} className="space-y-4" noValidate>
        <Card className="space-y-4">
          <FormField htmlFor="case-name" label={t("patientName", lang)}>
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
              <legend className="text-sm font-semibold text-ink">{t("side", lang)}</legend>
              <div className="grid grid-cols-2 gap-1.5">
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
        </Card>

        {/* Injury / Accident Selection */}
        <Card className="space-y-3">
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-ink">
              {lang === "ml" ? "പരിക്ക് / അപകട വിഭാഗം" : "Injury or surgery type"}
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
            <input
              id="case-condition"
              type="text"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className={inputCls}
            />
          </FormField>
        </Card>

        {/* Clinical Phase Gate: Immobilization vs Mobilization */}
        <Card className="space-y-3">
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-ink">
              {lang === "ml" ? "നിലവിലെ ചികിത്സാ ഘട്ടം" : "Current rehabilitation phase"}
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
                      : "Doctor or physiotherapist has cleared active guided exercise."}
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

        {/* Connect Physiotherapist via Gmail */}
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
                : "Your case automatically syncs when your physiotherapist signs in with this Gmail."
            }
          >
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
            <input
              id="physio-name"
              type="text"
              value={therapistName}
              onChange={(e) => setTherapistName(e.target.value)}
              placeholder={lang === "ml" ? "ഡോക്ടറുടെ പേര് (ഓപ്ഷണൽ)" : "Doctor or clinic name"}
              className={inputCls}
            />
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
              : "Creating case..."
            : lang === "ml"
            ? "കേസ് സേവ് ചെയ്ത് തുടരുക"
            : "Create case & build monthly plan"}
        </BigButton>
      </form>
    </main>
  );
}
