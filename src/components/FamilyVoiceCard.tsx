import { useEffect, useRef, useState } from "react";
import { Card } from "./ui";
import { IconMic, IconPlay, IconSpeaker } from "./Icons";
import {
  deleteFamilyVoice,
  familyVoicesFor,
  saveFamilyVoice,
} from "../lib/db";
import type { FamilyVoiceNote, Lang } from "../types";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function FamilyVoiceCard({
  patientId,
  lang,
  mode = "manage",
}: {
  patientId: number;
  lang: Lang;
  mode?: "manage" | "celebrate";
}) {
  const [notes, setNotes] = useState<FamilyVoiceNote[]>([]);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [senderName, setSenderName] = useState("");
  const [relation, setRelation] = useState(lang === "ml" ? "മകൻ / മകൾ" : "Son / Daughter");
  const [showRecorder, setShowRecorder] = useState(false);
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const discardOnStopRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const senderNameRef = useRef(senderName);
  senderNameRef.current = senderName;
  const relationRef = useRef(relation);
  relationRef.current = relation;

  useEffect(() => {
    let alive = true;
    discardOnStopRef.current = false;
    void familyVoicesFor(patientId).then((rows) => {
      if (alive) setNotes(rows);
    });
    return () => {
      alive = false;
      discardOnStopRef.current = true;
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          /* ignore */
        }
      }
      recorderRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [patientId]);

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    setError("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError(
        lang === "ml"
          ? "ഈ ബ്രൗസറിൽ ശബ്ദം റെക്കോർഡ് ചെയ്യാൻ സൗകര്യമില്ല."
          : "Voice recording is not supported on this browser."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (discardOnStopRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ];
      const mimeType =
        typeof MediaRecorder.isTypeSupported === "function"
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t))
          : undefined;
      const rec = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      startTimeRef.current = Date.now();
      setElapsed(0);

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (streamRef.current === stream) streamRef.current = null;
        if (recorderRef.current === rec) recorderRef.current = null;
        if (discardOnStopRef.current) return;

        try {
          const blob = new Blob(chunksRef.current, {
            type: rec.mimeType || mimeType || "audio/webm",
          });
          const durationSec = Math.max(
            1,
            Math.round((Date.now() - startTimeRef.current) / 1000)
          );
          const audioDataUrl = await blobToDataUrl(blob);
          const saved = await saveFamilyVoice({
            patientId,
            senderName:
              senderNameRef.current.trim() ||
              (lang === "ml" ? "കുടുംബാംഗം" : "Family member"),
            relation:
              relationRef.current.trim() || (lang === "ml" ? "കുടുംബം" : "Family"),
            audioDataUrl,
            durationSec,
          });
          if (discardOnStopRef.current) return;
          setNotes((prev) => [saved, ...prev]);
          setSenderName("");
          setShowRecorder(false);
        } catch {
          if (!discardOnStopRef.current) {
            setError(
              lang === "ml"
                ? "ശബ്ദ സന്ദേശം സേവ് ചെയ്യാനായില്ല (സ്റ്റോറേജ് നിറഞ്ഞിരിക്കാം)."
                : "Could not save voice note. Device storage may be full."
            );
          }
        }
      };

      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      timerRef.current = setInterval(() => {
        const sec = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setElapsed(sec);
        if (sec >= 15) stopRecording();
      }, 250);
    } catch {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setRecording(false);
      setError(
        lang === "ml"
          ? "മൈക്രോഫോൺ അനുമതി ലഭിച്ചില്ല."
          : "Microphone permission was declined."
      );
    }
  };

  const playNote = (note: FamilyVoiceNote) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playingId === note.id) {
      setPlayingId(null);
      return;
    }
    const audio = new Audio(note.audioDataUrl);
    audioRef.current = audio;
    setPlayingId(note.id ?? null);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    void audio.play().catch(() => setPlayingId(null));
  };

  const removeNote = async (id?: number) => {
    if (!id) return;
    await deleteFamilyVoice(id);
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  // Post-session celebration mode inside MotivationGuide
  if (mode === "celebrate") {
    const latest = notes[0];
    if (!latest) {
      return (
        <div className="rounded-xl border border-line bg-paper p-3.5 text-xs">
          <p className="font-bold text-ink">
            {lang === "ml"
              ? "കുടുംബത്തിന്റെ ശബ്ദ പ്രോത്സാഹനം"
              : "Family voice encouragement"}
          </p>
          <p className="mt-1 leading-relaxed text-slate">
            {lang === "ml"
              ? "ഹോം പേജിൽ മകനോ മകളോ 10 സെക്കൻഡ് മലയാളം പ്രോത്സാഹന സന്ദേശം റെക്കോർഡ് ചെയ്തു വച്ചാൽ ഓരോ സെഷന് ശേഷവും ഇവിടെ കേൾക്കാം."
              : "A son, daughter, or grandchild can record a 10-second encouragement note on the Home screen so you hear their voice after every session."}
          </p>
        </div>
      );
    }

    const isPlaying = playingId === latest.id;
    return (
      <div className="rounded-xl border border-moss/25 bg-white p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-moss">
              {lang === "ml"
                ? "കുടുംബത്തിന്റെ പ്രോത്സാഹന സന്ദേശം"
                : "Message from your family"}
            </p>
            <p className="mt-0.5 truncate text-sm font-extrabold text-ink">
              {latest.senderName} · {latest.relation}
            </p>
          </div>
          <button
            type="button"
            onClick={() => playNote(latest)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-moss px-3.5 py-2 text-xs font-bold text-white transition active:scale-95"
          >
            {isPlaying ? <IconSpeaker size={15} /> : <IconPlay size={14} />}
            <span>
              {isPlaying
                ? lang === "ml"
                  ? "കേൾക്കുന്നു..."
                  : "Playing..."
                : lang === "ml"
                ? `കേൾക്കുക (${latest.durationSec}s)`
                : `Play (${latest.durationSec}s)`}
            </span>
          </button>
        </div>
      </div>
    );
  }

  // Home management mode
  return (
    <Card className="space-y-3 !p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-ink">
            {lang === "ml"
              ? "കുടുംബത്തിന്റെ പ്രോത്സാഹന ശബ്ദം"
              : "Family voice encouragement"}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate">
            {lang === "ml"
              ? "ഓരോ വ്യായാമം കഴിയുമ്പോഴും കേൾക്കാൻ മകനോ മകളോ ഒരു ചെറിയ മലയാളം സന്ദേശം റെക്കോർഡ് ചെയ്യാം."
              : "Record a short voice note from family so Motive can cheer the patient on after every session."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError("");
            setShowRecorder((v) => !v);
          }}
          className="shrink-0 rounded-xl border border-moss/30 bg-mossSoft px-3 py-1.5 text-xs font-bold text-moss hover:bg-moss hover:text-white"
        >
          {showRecorder
            ? lang === "ml"
              ? "അടയ്ക്കുക"
              : "Close"
            : lang === "ml"
            ? "+ റെക്കോർഡ്"
            : "+ Record"}
        </button>
      </div>

      {showRecorder && (
        <div className="space-y-2.5 rounded-xl border border-line bg-paper p-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder={lang === "ml" ? "പേര് (ഉദാ: അരുൺ)" : "Name (e.g. Arun)"}
              className="w-full rounded-xl border border-fieldLine bg-white px-3 py-2 text-xs text-ink focus:border-moss focus:outline-none"
            />
            <input
              type="text"
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
              placeholder={lang === "ml" ? "ബന്ധം (മകൻ/മകൾ)" : "Relation (Son/Daughter)"}
              className="w-full rounded-xl border border-fieldLine bg-white px-3 py-2 text-xs text-ink focus:border-moss focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => (recording ? stopRecording() : void startRecording())}
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
              recording
                ? "bg-crimson text-white"
                : "bg-moss text-white hover:bg-mossDark"
            }`}
          >
            <IconMic size={15} />
            <span>
              {recording
                ? lang === "ml"
                  ? `റെക്കോർഡ് ചെയ്യുന്നു (${elapsed}s / 15s), നിർത്താൻ അമർത്തുക`
                  : `Recording (${elapsed}s / 15s) · Tap to save`
                : lang === "ml"
                ? "15 സെക്കൻഡ് വരെ റെക്കോർഡ് ചെയ്യാം"
                : "Tap to record up to 15s"}
            </span>
          </button>

          {error && <p className="text-xs font-medium text-crimson">{error}</p>}
        </div>
      )}

      {notes.length > 0 && (
        <div className="space-y-2">
          {notes.slice(0, 3).map((n) => {
            const isPlaying = playingId === n.id;
            return (
              <div
                key={n.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">
                    {n.senderName}{" "}
                    <span className="font-medium text-slate">· {n.relation}</span>
                  </p>
                  <p className="text-[11px] text-slate tabular-nums">
                    {n.durationSec}s
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => playNote(n)}
                    className="inline-flex items-center gap-1 rounded-lg bg-moss px-2.5 py-1.5 text-[11px] font-bold text-white"
                  >
                    {isPlaying ? <IconSpeaker size={13} /> : <IconPlay size={12} />}
                    <span>
                      {isPlaying
                        ? lang === "ml"
                          ? "നിർത്തുക"
                          : "Stop"
                        : lang === "ml"
                        ? "കേൾക്കുക"
                        : "Play"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeNote(n.id)}
                    aria-label={lang === "ml" ? "നീക്കം ചെയ്യുക" : "Delete voice note"}
                    className="rounded-lg border border-line bg-white px-2 py-1.5 text-[11px] font-semibold text-slate hover:text-crimson"
                  >
                    {lang === "ml" ? "നീക്കുക" : "Remove"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
