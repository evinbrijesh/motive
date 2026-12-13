"""Quick local verification script for Sarvam AI (reads SARVAM_API_KEY from .env)."""

import os
from pathlib import Path
from sarvamai import SarvamAI


def load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))


def main() -> None:
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        raise SystemExit(
            "SARVAM_API_KEY is empty. Paste your key into .env and re-run."
        )

    client = SarvamAI(api_subscription_key=api_key)
    response = client.chat.completions(
        model="sarvam-105b-conversations",
        messages=[
            {
                "role": "system",
                "content": "You are Motive, a calm Malayalam home physiotherapy companion.",
            },
            {
                "role": "user",
                "content": "നമസ്കാരം, എനിക്ക് ഇന്ന് കാൽമുട്ട് വ്യായാമം തുടങ്ങാൻ ചെറിയ പേടിയുണ്ട്.",
            },
        ],
    )
    print(response.choices[0].message.content)


if __name__ == "__main__":
    main()
