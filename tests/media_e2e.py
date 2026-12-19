"""Decode the shipped audio catalog in Chromium, including the two edited clips."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

base = os.getenv("HUNT_BASE_URL", "http://localhost:5173")
catalog = Path(__file__).resolve().parents[1] / "src/features/hero-hunt/selection-clips.json"
clips = json.loads(catalog.read_text())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"))
    page = browser.new_page()
    page.goto(base + "/play/audio")
    result = page.evaluate("""async clips => {
      const ctx = new AudioContext();
      const hashes = new Set();
      try {
        for (const {name,src} of clips) {
          const response = await fetch(src);
          if (!response.ok) throw Error(name);
          const bytes = await response.arrayBuffer();
          const digest = await crypto.subtle.digest("SHA-256",bytes);
          hashes.add(new Uint8Array(digest).join("-"));
          const audio = await ctx.decodeAudioData(bytes);
          if (audio.duration < .2 || !audio.getChannelData(0).some(x => Math.abs(x) > .01))
            throw Error("Invalid recording: "+name);
        }
        return hashes.size;
      } finally { await ctx.close(); }
    }""", clips)
    assert result == len(clips) == 133
    print(result, "distinct playable clips decoded in Chromium")
    browser.close()
