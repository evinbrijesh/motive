import { useEffect, useRef, useState } from "react";
import { drawSkeleton, getLandmarker, measure } from "../lib/pose";
import type { Exercise, Lang } from "../types";

export type CameraFacing = "user" | "environment";

export interface StageState {
  value: number;
  ok: boolean;
  flipped: boolean;
}

let lastDetectTs = 0;

/**
 * Live camera view with skeleton overlay.
 *
 * Nothing is recorded or uploaded. Frames are read in memory, reduced to an
 * angle, and dropped. Defaults to the front camera ("user") for solo home
 * patients while allowing 1-tap switching to the rear camera ("environment").
 */
export function CameraStage({
  exercise,
  active,
  onFrame,
  facing: controlledFacing,
  onFacingChange,
  lang = "en",
  fullBleed = false,
}: {
  exercise: Exercise;
  active: boolean;
  onFrame: (s: StageState) => void;
  facing?: CameraFacing;
  onFacingChange?: (next: CameraFacing) => void;
  lang?: Lang;
  fullBleed?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "error">("starting");
  const [error, setError] = useState<string>("");
  const [internalFacing, setInternalFacing] = useState<CameraFacing>("user");
  const facing = controlledFacing ?? internalFacing;

  const toggleFacing = () => {
    const next: CameraFacing = facing === "user" ? "environment" : "user";
    if (onFacingChange) onFacingChange(next);
    else setInternalFacing(next);
  };

  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const exerciseRef = useRef(exercise);
  exerciseRef.current = exercise;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let cancelled = false;
    let lastVideoTime = -1;
    setStatus("starting");
    setError("");

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        if (cancelled) return;
        setStatus("live");

        const landmarker = await getLandmarker();
        if (cancelled) return;

        const loop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (
            v &&
            c &&
            v.readyState >= 2 &&
            v.videoWidth > 0 &&
            v.videoHeight > 0 &&
            activeRef.current
          ) {
            if (v.currentTime !== lastVideoTime) {
              lastVideoTime = v.currentTime;
              if (c.width !== v.videoWidth || c.height !== v.videoHeight) {
                c.width = v.videoWidth;
                c.height = v.videoHeight;
              }
              const ts = Math.max(lastDetectTs + 1, Math.round(performance.now()));
              lastDetectTs = ts;
              try {
                const res = landmarker.detectForVideo(v, ts);
                const ctx = c.getContext("2d");
                if (ctx) {
                  if (res.landmarks?.[0]) {
                    drawSkeleton(ctx, res.landmarks[0], c.width, c.height);
                    const cur = exerciseRef.current;
                    const m = measure(
                      res.landmarks[0],
                      cur.angle.measure,
                      cur.side
                    );
                    onFrameRef.current({
                      value: m.value,
                      ok: m.ok,
                      flipped: m.flipped,
                    });
                  } else {
                    ctx.clearRect(0, 0, c.width, c.height);
                    onFrameRef.current({ value: 0, ok: false, flipped: false });
                  }
                }
              } catch {
                /* ignore transient MediaPipe frame error so rAF keeps running */
              }
            }
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) {
        if (cancelled) return;
        setStatus("error");
        setError(
          e instanceof Error
            ? e.name === "NotAllowedError"
              ? "Camera permission was refused."
              : e.message
            : "Camera failed to start."
        );
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [exercise.id, facing]);

  const mirrorCls = facing === "user" ? "-scale-x-100" : "";
  const containerCls = fullBleed
    ? "relative h-full w-full overflow-hidden bg-black"
    : "relative aspect-[3/4] w-full overflow-hidden rounded-3xl bg-black";

  return (
    <div className={containerCls}>
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 h-full w-full object-cover ${mirrorCls}`}
      />
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full object-cover ${mirrorCls}`}
      />
      {!onFacingChange && (
        <button
          type="button"
          onClick={toggleFacing}
          className="absolute right-3 top-3 z-20 rounded-xl border border-white/25 bg-black/65 px-3 py-1.5 text-xs font-semibold text-white"
        >
          {facing === "user"
            ? lang === "ml"
              ? "പിൻ ക്യാമറ"
              : "Rear cam"
            : lang === "ml"
            ? "മുൻ ക്യാമറ"
            : "Front cam"}
        </button>
      )}
      {status !== "live" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-6 text-center text-white">
          {status === "starting" ? (
            <p className="text-lg">
              {lang === "ml" ? "ക്യാമറ തുടങ്ങുന്നു..." : "Camera starting..."}
            </p>
          ) : (
            <div>
              <p className="text-lg font-semibold">
                {lang === "ml" ? "ക്യാമറ ലഭ്യമല്ല" : "Camera unavailable"}
              </p>
              <p className="mt-2 text-base opacity-80">{error}</p>
              <p className="mt-3 text-base opacity-80">
                {lang === "ml"
                  ? "നിർദ്ദേശങ്ങൾ കണ്ട് മാനുവൽ രീതിയിൽ വ്യായാമം തുടരാം."
                  : "You can still follow the 3D demonstration in Manual mode."}
              </p>
            </div>
          )}
        </div>
      )}
      {!active && (
        <div className="absolute inset-0 bg-black/50" aria-hidden />
      )}
    </div>
  );
}
