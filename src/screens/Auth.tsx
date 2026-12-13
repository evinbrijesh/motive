import { useState, type FormEvent } from "react";
import { BigButton, Card, FormField, LangToggle, t } from "../components/ui";
import { InstallBanner } from "../components/InstallBanner";
import { IconEye, IconEyeOff, IconPhone, IconShield, IconUser } from "../components/Icons";
import { signInAccount, signUpAccount } from "../lib/db";
import { speak } from "../lib/voice";
import { useApp } from "../store";
import type { UserRole } from "../types";

export function Auth() {
  const { lang, setLang, seniorMode, toggleSeniorMode, completeAuth, loadSampleCase } = useApp();
  const [tab, setTab] = useState<"signin" | "signup">("signin");

  // Sign-in state
  const [identifier, setIdentifier] = useState("");
  const [loginPin, setLoginPin] = useState("");
  const [showLoginPin, setShowLoginPin] = useState(false);

  // Sign-up state
  const [role, setRole] = useState<UserRole>("patient");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await signInAccount(identifier, loginPin);
      if (res.error || !res.account) {
        setError(res.error ?? "Sign in failed.");
        return;
      }
      await completeAuth(res.account);
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await signUpAccount({
        role,
        name,
        phone,
        email,
        pin,
        lang,
      });
      if (res.error || !res.account) {
        setError(res.error ?? "Could not create account.");
        return;
      }
      speak(
        lang === "ml"
          ? `നമസ്കാരം ${res.account.name}. അക്കൗണ്ട് തയ്യാറായി.`
          : `Welcome ${res.account.name}. Your account is ready.`,
        lang
      );
      await completeAuth(res.account);
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "w-full rounded-xl border border-fieldLine bg-white px-3.5 py-3 text-base text-ink placeholder:text-slate/70 focus:border-moss focus:outline-none";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-between px-4 pb-8 pt-6">
      <div className="space-y-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-moss text-sm font-extrabold text-white"
              aria-hidden="true"
            >
              M
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-ink">
                Motive
              </span>
              <span className="block text-xs text-slate">{t("tagline", lang)}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSeniorMode}
              aria-pressed={seniorMode}
              aria-label={lang === "ml" ? "വലിയ അക്ഷരം" : "Toggle large senior text"}
              className={`flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-extrabold transition ${
                seniorMode
                  ? "border-ink bg-ink text-white"
                  : "border-line bg-white text-ink hover:bg-paper"
              }`}
            >
              <span>A+</span>
            </button>
            <LangToggle lang={lang} onChange={setLang} />
          </div>
        </header>

        <section className="space-y-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            {tab === "signin"
              ? lang === "ml"
                ? "നിങ്ങളുടെ അക്കൗണ്ടിലേക്ക് പ്രവേശിക്കുക"
                : "Sign in to your account"
              : lang === "ml"
              ? "പുതിയ അക്കൗണ്ട് തുടങ്ങുക"
              : "Create your Motive account"}
          </h1>
          <p className="text-sm leading-relaxed text-slate">
            {tab === "signin"
              ? lang === "ml"
                ? "ഫോൺ നമ്പറോ ജിമെയിലോ ഉപയോഗിച്ച് തുടരുക."
                : "Enter your phone number or Gmail and 4-digit PIN."
              : lang === "ml"
              ? "രോഗിയായോ ഫിസിയോതെറാപ്പിസ്റ്റായോ രജിസ്റ്റർ ചെയ്യാം."
              : "Register as a patient or physiotherapist to connect cases and monthly plans."}
          </p>
        </section>

        {/* Auth Mode Switcher */}
        <div
          role="tablist"
          aria-label={lang === "ml" ? "ലോഗിൻ രീതി" : "Authentication mode"}
          className="grid grid-cols-2 rounded-xl border border-line bg-white p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "signin"}
            onClick={() => {
              setError("");
              setTab("signin");
            }}
            className={`rounded-lg py-2.5 text-sm font-semibold transition ${
              tab === "signin" ? "bg-ink text-white" : "text-slate hover:text-ink"
            }`}
          >
            {t("signIn", lang)}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "signup"}
            onClick={() => {
              setError("");
              setTab("signup");
            }}
            className={`rounded-lg py-2.5 text-sm font-semibold transition ${
              tab === "signup" ? "bg-ink text-white" : "text-slate hover:text-ink"
            }`}
          >
            {t("signUp", lang)}
          </button>
        </div>

        <Card>
          {tab === "signin" ? (
            <form onSubmit={handleSignIn} className="space-y-4" noValidate>
              <FormField
                htmlFor="signin-id"
                label={
                  lang === "ml"
                    ? "ഫോൺ നമ്പർ അല്ലെങ്കിൽ ജിമെയിൽ"
                    : "Phone number or Gmail"
                }
              >
                <input
                  id="signin-id"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder="+91 98XXXXXXXX or name@gmail.com"
                  className={inputCls}
                />
              </FormField>

              <FormField htmlFor="signin-pin" label={t("pinLabel", lang)}>
                <div className="relative">
                  <input
                    id="signin-pin"
                    name="password"
                    type={showLoginPin ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    value={loginPin}
                    onChange={(e) => {
                      setLoginPin(e.target.value);
                      if (error) setError("");
                    }}
                    placeholder="4-6 digits"
                    className={`${inputCls} pr-12`}
                  />
                  <button
                    type="button"
                    aria-pressed={showLoginPin}
                    aria-label={showLoginPin ? "Hide PIN" : "Show PIN"}
                    onClick={() => setShowLoginPin((v) => !v)}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate hover:text-ink"
                  >
                    {showLoginPin ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                  </button>
                </div>
              </FormField>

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
                    ? "പരിശോധിക്കുന്നു..."
                    : "Signing in..."
                  : t("signIn", lang)}
              </BigButton>
            </form>
          ) : (
            <form onSubmit={handleSignUp} className="space-y-4" noValidate>
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold text-ink">
                  {lang === "ml" ? "നിങ്ങളുടെ റോൾ" : "Account role"}
                </legend>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      {
                        id: "patient" as const,
                        title: t("rolePatient", lang),
                        desc:
                          lang === "ml"
                            ? "ദിവസേനയുള്ള 3D വ്യായാമം"
                            : "Daily guided rehab",
                        Icon: IconUser,
                      },
                      {
                        id: "physiotherapist" as const,
                        title: t("rolePhysio", lang),
                        desc:
                          lang === "ml"
                            ? "കേസുകളും പ്ലാനും നിയന്ത്രിക്കാം"
                            : "Manage cases & plans",
                        Icon: IconShield,
                      },
                    ] as const
                  ).map(({ id, title, desc, Icon }) => {
                    const selected = role === id;
                    return (
                      <label
                        key={id}
                        className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition ${
                          selected
                            ? "border-moss bg-mossSoft text-ink"
                            : "border-line bg-paper text-slate hover:border-fieldLine"
                        }`}
                      >
                        <input
                          type="radio"
                          name="role"
                          value={id}
                          checked={selected}
                          onChange={() => setRole(id)}
                          className="sr-only"
                        />
                        <div className="flex items-center gap-1.5 font-bold text-ink">
                          <Icon size={16} className={selected ? "text-moss" : "text-slate"} />
                          <span className="text-sm">{title}</span>
                        </div>
                        <span className="text-xs text-slate">{desc}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <FormField htmlFor="signup-name" label={t("fullNameLabel", lang)}>
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={lang === "ml" ? "നിങ്ങളുടെ പേര്" : "Your full name"}
                  className={inputCls}
                />
              </FormField>

              <FormField htmlFor="signup-phone" label={t("phoneLabel", lang)}>
                <div className="relative">
                  <input
                    id="signup-phone"
                    name="tel"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    enterKeyHint="next"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className={`${inputCls} pl-10`}
                  />
                  <IconPhone
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate"
                  />
                </div>
              </FormField>

              <FormField
                htmlFor="signup-email"
                label={t("emailLabel", lang)}
                hint={
                  role === "physiotherapist"
                    ? lang === "ml"
                      ? "രോഗികൾ ഈ ജിമെയിൽ വഴിയാണ് നിങ്ങളുമായി കണക്റ്റ് ചെയ്യുന്നത്."
                      : "Patients enter this Gmail to connect their cases to you."
                    : lang === "ml"
                    ? "അക്കൗണ്ട് വീണ്ടെടുക്കാനും റിപ്പോർട്ടിനുമായി."
                    : "Used for your profile and therapist linking."
                }
              >
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  className={inputCls}
                />
              </FormField>

              <FormField
                htmlFor="signup-pin"
                label={t("pinLabel", lang)}
                hint={lang === "ml" ? "കുറഞ്ഞത് 4 അക്കങ്ങൾ" : "Minimum 4 digits"}
              >
                <div className="relative">
                  <input
                    id="signup-pin"
                    name="new-password"
                    type={showPin ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="new-password"
                    enterKeyHint="done"
                    required
                    minLength={4}
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="4-6 digits"
                    className={`${inputCls} pr-12`}
                  />
                  <button
                    type="button"
                    aria-pressed={showPin}
                    aria-label={showPin ? "Hide PIN" : "Show PIN"}
                    onClick={() => setShowPin((v) => !v)}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate hover:text-ink"
                  >
                    {showPin ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                  </button>
                </div>
              </FormField>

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
                    ? "തയ്യാറാക്കുന്നു..."
                    : "Creating account..."
                  : t("signUp", lang)}
              </BigButton>
            </form>
          )}
        </Card>

        {/* 1-Tap Realistic Sample Recovery Journey for Judges & First-Time Preview */}
        <Card className="space-y-2.5 border-moss/25 bg-mossSoft/60 !p-4">
          <div className="space-y-0.5">
            <p className="text-xs font-extrabold text-moss">
              {lang === "ml"
                ? "ഉടൻ പരീക്ഷിച്ചു നോക്കാം · 18 ദിവസത്തെ സാമ്പിൾ കേസ്"
                : "Instant preview · 18-day sample recovery journey"}
            </p>
            <p className="text-xs leading-relaxed text-slate">
              {lang === "ml"
                ? "രാജൻ നായർ (68, ഇടുപ്പ് ശസ്ത്രക്രിയ): ചലന പുരോഗതി ചാർട്ടുകൾ, ഡോക്ടറുടെ കുറിപ്പ്, ആഴ്ച 3 അൺലോക്ക്, PDF റിപ്പോർട്ട് എന്നിവ ഒറ്റ ടാപ്പിൽ കാണാം."
                : "Explore Rajan Nair (68, post-hip ORIF) with 6 logged sessions, ROM & pain charts, physiotherapist note, Week 3 unlock, and clinician PDF."}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await loadSampleCase();
              } finally {
                setBusy(false);
              }
            }}
            className="flex w-full items-center justify-center rounded-xl bg-moss py-3 text-xs font-bold text-white transition hover:bg-mossDark active:scale-[0.99] disabled:opacity-50"
          >
            {lang === "ml"
              ? "സാമ്പിൾ വീണ്ടെടുക്കൽ കേസ് തുറക്കുക (Rajan Nair · Day 18)"
              : "Open sample recovery case (Rajan Nair · Day 18)"}
          </button>
        </Card>
      </div>

      <div className="mt-6 space-y-3">
        <InstallBanner lang={lang} />
        <p className="text-center text-xs text-slate">
          {lang === "ml"
            ? "എല്ലാ അക്കൗണ്ടുകളും ആരോഗ്യ വിവരങ്ങളും ഈ ഫോണിൽ തന്നെ സുരക്ഷിതമായി സൂക്ഷിക്കുന്നു."
            : "Accounts, cases, and session records are stored locally on this device."}
        </p>
      </div>
    </main>
  );
}
