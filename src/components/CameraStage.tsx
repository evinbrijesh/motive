import { useEffect, useRef, useState } from "react";
import { drawSkeleton, getLandmarker, measure } from "../lib/pose";
import type { Exercise } from "../types";

export interface StageState {
  value: number;
  ok: boolean;
  flipped: boolean;
}

/**
 * Live camera view with skeleton overlay.
 *
 * Nothing is recorded or uploaded. Frames are read in memory, reduced to an
 * angle, and dropped. That is both the privacy story and the storage story.
 */
export function CameraStage({
  exercise,
  active,
  onFrame,
}: {
  exercise: Exercise;
  active: boolean;
  onFrame: (s: StageState) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "error">("starting");
  const [error, setError] = useState<string>("");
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

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setStatus("live");

        const landmarker = await getLandmarker();

        const loop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState >= 2 && activeRef.current) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            if (v.currentTime !== lastVideoTime) {
              lastVideoTime = v.currentTime;
              const res = landmarker.detectForVideo(v, performance.now());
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
            }
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) {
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
    };
  }, [exercise.id]);

  return (
    <div className="relative overflow-hidden rounded-3xl bg-black aspect-[3/4] w-full">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="absolute inset-0 h-full w-full object-cover"
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {status !== "live" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-6 text-center text-white">
          {status === "starting" ? (
            <p className="text-lg">Camera starting…</p>
          ) : (
            <div>
              <p className="text-lg font-semibold">Camera unavailable</p>
              <p className="mt-2 text-base opacity-80">{error}</p>
              <p className="mt-3 text-base opacity-80">
                You can still follow the demonstration and do the exercise.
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
