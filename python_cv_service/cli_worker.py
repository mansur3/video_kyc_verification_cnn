"""
Stdin/Stdout JSON CLI bridge invoked safely via execFile('python3', ['python_cv_service/cli_worker.py'])
by the Express orchestration backend. Never prints raw image payloads to stderr/logs.
"""

from __future__ import annotations

import json
import sys

from cv_pipeline import run_video_kyc_pipeline


def main() -> None:
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            raise ValueError("Empty JSON input on stdin.")
        payload = json.loads(raw)
        result = run_video_kyc_pipeline(payload)
        sys.stdout.write(json.dumps(result))
    except Exception as exc:  # noqa: BLE001
        sys.stderr.write(f"video_kyc_worker_error: {exc}\n")
        sys.exit(1)


if __name__ == "__main__":
    main()
