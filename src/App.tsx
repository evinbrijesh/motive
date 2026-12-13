import { useEffect, useState } from "react";
import { Auth } from "./screens/Auth";
import { Setup } from "./screens/Setup";
import { Home } from "./screens/Home";
import { Anatomy } from "./screens/Anatomy";
import { Session } from "./screens/Session";
import { Summary } from "./screens/Summary";
import { Progress } from "./screens/Progress";
import { Therapist } from "./screens/Therapist";
import { Lab } from "./screens/Lab";
import { BottomNav } from "./components/BottomNav";
import { GlobalVoiceAssistant, VoiceCaptionBar } from "./components/VoiceOverlay";
import { handleHistoryPop, useApp } from "./store";
import { loadRecordedManifest, voicesReady } from "./lib/voice";

export default function App() {
  const isLab =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("lab");
  const booted = useApp((s) => s.booted);
  const screen = useApp((s) => s.screen);
  const lang = useApp((s) => s.lang);
  const seniorMode = useApp((s) => s.seniorMode);
  const bootstrap = useApp((s) => s.bootstrap);
  const [offline, setOffline] = useState(
    () => typeof navigator !== "undefined" && !navigator.onLine
  );

  useEffect(() => {
    if (isLab) return;
    void voicesReady();
    void loadRecordedManifest();
    void bootstrap();
  }, [bootstrap, isLab]);

  useEffect(() => {
    if (isLab) return;
    const onPopState = (e: PopStateEvent) => {
      handleHistoryPop(e.state);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [isLab]);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("senior-mode", seniorMode);
  }, [seniorMode]);

  useEffect(() => {
    if (screen !== "session") {
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
      if (meta) meta.content = "#F7F7F5";
    }
  }, [screen]);

  if (isLab) return <Lab />;

  if (!booted) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper text-sm font-medium text-slate">
        Loading Motive...
      </div>
    );
  }

  const showNav =
    screen === "home" ||
    screen === "anatomy" ||
    screen === "progress" ||
    screen === "therapist";

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <VoiceCaptionBar />
      {offline && screen !== "session" && (
        <div
          role="status"
          className="bg-ink px-3 py-1.5 text-center text-[11px] font-semibold text-white"
        >
          {lang === "ml"
            ? "ഓഫ്‌ലൈൻ മോഡ്: സംരക്ഷിച്ച വ്യായാമങ്ങളും 3D മോഡലും പ്രവർത്തിക്കുന്നു"
            : "Offline mode: local 3D exercises, voice captions, and saving remain active"}
        </div>
      )}
      {screen === "auth" && <Auth />}
      {screen === "case_new" && <Setup />}
      {screen === "home" && <Home />}
      {screen === "anatomy" && <Anatomy />}
      {screen === "session" && <Session />}
      {screen === "summary" && <Summary />}
      {screen === "progress" && <Progress />}
      {screen === "therapist" && <Therapist />}
      <GlobalVoiceAssistant />
      {showNav && <BottomNav />}
    </div>
  );
}
