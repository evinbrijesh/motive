import { useEffect } from "react";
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
import { VoiceCaptionBar } from "./components/VoiceOverlay";
import { useApp } from "./store";
import { loadRecordedManifest, voicesReady } from "./lib/voice";

export default function App() {
  const booted = useApp((s) => s.booted);
  const screen = useApp((s) => s.screen);
  const seniorMode = useApp((s) => s.seniorMode);
  const bootstrap = useApp((s) => s.bootstrap);

  useEffect(() => {
    void voicesReady();
    void loadRecordedManifest();
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    document.documentElement.classList.toggle("senior-mode", seniorMode);
  }, [seniorMode]);

  if (new URLSearchParams(window.location.search).has("lab")) return <Lab />;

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
      {screen === "auth" && <Auth />}
      {screen === "case_new" && <Setup />}
      {screen === "home" && <Home />}
      {screen === "anatomy" && <Anatomy />}
      {screen === "session" && <Session />}
      {screen === "summary" && <Summary />}
      {screen === "progress" && <Progress />}
      {screen === "therapist" && <Therapist />}
      {showNav && <BottomNav />}
    </div>
  );
}
