import { useApp, type Screen } from "../store";
import { IconCube3D, IconHome, IconPlan, IconTrend } from "./Icons";

export function BottomNav() {
  const { account, screen, lang, setScreen } = useApp();
  const isPhysio = account?.role === "physiotherapist";

  const tabs: {
    id: Screen;
    label: { ml: string; en: string };
    Icon: typeof IconHome;
  }[] = isPhysio
    ? [
        { id: "therapist", label: { ml: "കേസുകൾ", en: "Cases" }, Icon: IconPlan },
        { id: "anatomy", label: { ml: "3D അനാട്ടമി", en: "3D Atlas" }, Icon: IconCube3D },
        { id: "progress", label: { ml: "റിപ്പോർട്ടുകൾ", en: "Reports" }, Icon: IconTrend },
      ]
    : [
        { id: "home", label: { ml: "ഇന്ന്", en: "Today" }, Icon: IconHome },
        { id: "therapist", label: { ml: "മാസ പ്ലാൻ", en: "Monthly" }, Icon: IconPlan },
        { id: "anatomy", label: { ml: "3D ഗൈഡ്", en: "3D Guide" }, Icon: IconCube3D },
        { id: "progress", label: { ml: "പുരോഗതി", en: "Progress" }, Icon: IconTrend },
      ];

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[max(8px,env(safe-area-inset-bottom))]"
    >
      <div
        className={`mx-auto grid max-w-[440px] ${
          isPhysio ? "grid-cols-3" : "grid-cols-4"
        }`}
      >
        {tabs.map(({ id, label, Icon }) => {
          const active = screen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setScreen(id)}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 py-2 transition ${
                active ? "text-moss" : "text-slate hover:text-ink"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-10 rounded-b-full bg-moss"
                />
              )}
              <Icon size={20} />
              <span className="text-[11px] font-semibold leading-none tracking-tight">
                {label[lang]}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
