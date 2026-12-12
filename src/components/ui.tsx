import { useEffect, useId, useRef, type ReactNode } from "react";
import { S, t } from "../data/strings";
import type { Lang, Session } from "../types";
import { IconCheck } from "./Icons";

export function BigButton({
  children,
  onClick,
  type = "button",
  variant = "primary",
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  variant?: "primary" | "dark" | "ghost" | "danger" | "warm";
  disabled?: boolean;
  className?: string;
}) {
  const base =
    "inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-[15px] font-semibold tracking-tight transition active:scale-[0.99] disabled:opacity-45";
  const styles = {
    primary: "bg-moss text-white hover:bg-mossBright",
    dark: "bg-ink text-white hover:bg-ink/90",
    ghost: "bg-white text-ink border border-line hover:bg-paper",
    danger: "bg-crimson text-white hover:bg-crimson/90",
    warm: "bg-amber text-white hover:bg-amber/90",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

/** Crisp circular recovery progress ring with high-contrast numerals. */
export function RecoveryRing({
  percent,
  size = 82,
  stroke = 7,
  label,
  dark = false,
}: {
  percent: number;
  size?: number;
  stroke?: number;
  label?: string;
  dark?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = c - (clamped / 100) * c;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${clamped}% ${label ?? ""}`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={dark ? "rgba(255,255,255,0.16)" : "#DCE1DD"}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={dark ? "#4ADE80" : "#0F4C3A"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dash}
          style={{ transition: "stroke-dashoffset 400ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={`text-base font-bold leading-none tabular-nums ${
            dark ? "text-white" : "text-ink"
          }`}
        >
          {clamped}%
        </span>
        {label && (
          <span
            className={`mt-1 text-[11px] font-medium leading-none ${
              dark ? "text-white/75" : "text-slate"
            }`}
          >
            {label}
          </span>
        )}
      </div>
    </div>
  );
}

/** 7-day adherence calendar strip with hairline clinical borders. */
export function WeekStrip({ sessions, lang }: { sessions: Session[]; lang: Lang }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const dayKey = (ts: number) => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  };
  const doneSet = new Set(sessions.map((s) => dayKey(s.startedAt)));

  const days = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(today.getTime() - (6 - idx) * 864e5);
    const key = dayKey(d.getTime());
    const isToday = idx === 6;
    const completed = doneSet.has(key);
    const shortLabel = d.toLocaleDateString(lang === "ml" ? "ml-IN" : "en-US", {
      weekday: "narrow",
    });
    return { key, dayNum: d.getDate(), shortLabel, isToday, completed };
  });

  return (
    <div className="grid grid-cols-7 gap-1.5 rounded-2xl border border-line bg-white px-3 py-3">
      {days.map((d) => (
        <div key={d.key} className="flex flex-col items-center gap-1.5">
          <span className={`text-[11px] font-semibold ${d.isToday ? "text-moss" : "text-slate"}`}>
            {d.shortLabel}
          </span>
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
              d.completed
                ? "bg-moss text-white"
                : d.isToday
                ? "border-2 border-moss bg-mossSoft text-moss"
                : "bg-paper text-slate"
            }`}
          >
            {d.completed ? <IconCheck size={15} /> : d.dayNum}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 0-10 clinical pain scale with accessible contrast and clear intensity labels. */
export function PainScale({
  value,
  onChange,
  lang,
}: {
  value: number | null;
  onChange: (v: number) => void;
  lang: Lang;
}) {
  const bandCopy =
    value === null
      ? {
          ml: "ഒരു സംഖ്യ തൊടുക (0 = വേദനയില്ല, 10 = അതികഠിനം)",
          en: "Select pain level (0 = no pain, 10 = worst)",
        }
      : value <= 3
      ? { ml: "നേരിയ വേദന. വ്യായാമത്തിന് സുരക്ഷിതം.", en: "Mild pain. Safe to begin guided exercises." }
      : value <= 6
      ? { ml: "മിതമായ വേദന. വളരെ പതുക്കെ ചെയ്യുക.", en: "Moderate pain. Move slowly within comfort." }
      : {
          ml: "കടുത്ത വേദന. ഇന്ന് വ്യായാമം നിർത്തുക.",
          en: "Severe pain. Stop today and contact your physiotherapist.",
        };

  const bandTone =
    value === null
      ? "bg-paper text-slate border border-line"
      : value <= 3
      ? "bg-mossSoft text-moss border border-moss/25"
      : value <= 6
      ? "bg-amberSoft text-amber border border-amber/25"
      : "bg-crimsonSoft text-crimson border border-crimson/25";

  return (
    <div className="space-y-4">
      <div className={`rounded-xl px-4 py-3 text-center text-sm font-semibold ${bandTone}`}>
        {bandCopy[lang]}
      </div>

      <div className="grid grid-cols-6 gap-2">
        {Array.from({ length: 11 }, (_, i) => i).map((n) => {
          const selected = value === n;
          const tone =
            n <= 3
              ? "bg-mossSoft text-moss border border-moss/25 hover:border-moss"
              : n <= 6
              ? "bg-amberSoft text-amber border border-amber/25 hover:border-amber"
              : "bg-crimsonSoft text-crimson border border-crimson/25 hover:border-crimson";
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(n)}
              aria-pressed={selected}
              className={`flex aspect-square items-center justify-center rounded-xl text-base font-bold tabular-nums transition active:scale-95 ${
                selected ? "bg-ink text-white border border-ink" : tone
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs font-medium text-slate">
        <span>0 · {lang === "ml" ? "വേദനയില്ല" : "None"}</span>
        <span>5 · {lang === "ml" ? "മിതം" : "Moderate"}</span>
        <span>10 · {lang === "ml" ? "അതികഠിനം" : "Severe"}</span>
      </div>
    </div>
  );
}

/**
 * Native <dialog> bottom sheet with Esc dismissal, backdrop light-dismiss,
 * and automatic focus restoration (no clickable div overlays).
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  lang,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  lang: Lang;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : t("close", lang)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-[440px] rounded-t-3xl border-t border-line bg-paper p-5 pb-8 text-ink shadow-float"
    >
      <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-fieldLine/40" aria-hidden="true" />
      {title && (
        <h2 id={titleId} className="sr-only">
          {title}
        </h2>
      )}
      <div className="space-y-4">{children}</div>
      <button
        type="button"
        onClick={onClose}
        className="mt-5 w-full rounded-xl border border-fieldLine bg-white py-3 text-sm font-semibold text-ink hover:bg-paper"
      >
        {t("close", lang)}
      </button>
    </dialog>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-line bg-white p-5 shadow-card ${className}`}>
      {children}
    </div>
  );
}

export function FormField({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-slate">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-crimson">
          {error}
        </p>
      )}
    </div>
  );
}

export function LangToggle({
  lang,
  onChange,
}: {
  lang: Lang;
  onChange: (l: Lang) => void;
}) {
  return (
    <div
      className="inline-flex rounded-xl border border-line bg-white p-0.5 text-xs font-semibold"
      role="group"
      aria-label="Language"
    >
      {(["ml", "en"] as Lang[]).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => onChange(l)}
          aria-pressed={lang === l}
          className={`rounded-lg px-2.5 py-1.5 transition ${
            lang === l ? "bg-ink text-white" : "text-slate hover:text-ink"
          }`}
        >
          {l === "ml" ? "മലയാളം" : "EN"}
        </button>
      ))}
    </div>
  );
}

export { S, t };
