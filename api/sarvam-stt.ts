import { runSarvamStt, type VoiceLang } from "./_sarvam.js";

type Req = { method?: string; body?: unknown };
type Res = {
  status: (code: number) => Res;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
};

export default async function handler(req: Req, res: Res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  try {
    const body =
      typeof req.body === "string"
        ? (JSON.parse(req.body) as {
            audioBase64: string;
            mimeType?: string;
            lang?: VoiceLang;
          })
        : (req.body as {
            audioBase64: string;
            mimeType?: string;
            lang?: VoiceLang;
          });
    const apiKey =
      (
        globalThis as { process?: { env?: Record<string, string | undefined> } }
      ).process?.env?.SARVAM_API_KEY || "";
    const out = await runSarvamStt(body, apiKey);
    res.status(out.status).json(out.data);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "STT error",
    });
  }
}
