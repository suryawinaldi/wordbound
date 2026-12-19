"""Offline audit of bundled audio using FFmpeg. No network or credentials."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import subprocess
import array

root = Path(__file__).resolve().parents[1]
clips = json.loads((root / "src/features/hero-hunt/selection-clips.json").read_text())

def audit(clip):
    path = root / "public" / clip["src"].lstrip("/")
    data = subprocess.check_output([
        "ffmpeg", "-v", "error", "-xerror", "-i", str(path),
        "-ac", "1", "-ar", "16000", "-f", "s16le", "-"
    ])
    samples = array.array("h", data)
    if len(samples) < 3200 or max(map(abs, samples)) < 100:
        raise ValueError("Silent or truncated recording for " + clip["name"])
    return dict(name=clip["name"], seconds=round(len(samples)/16000, 3),
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                pcm=hashlib.sha256(data).hexdigest())

with ThreadPoolExecutor(max_workers=4) as workers:
    rows = list(workers.map(audit, clips))
if len({r.pop("pcm") for r in rows}) != len(rows):
    raise ValueError("Duplicate decoded audio")
print(json.dumps(rows, indent=2))
