import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import integrity from "../docs/audio-integrity.json" with { type: "json" };
import { clueContainsAnswer } from "../src/features/hero-hunt/engine.js";
import { ML_HEROES } from "../src/data/ml-heroes.js";
import { ROSTER } from "../src/features/hero-hunt/content.js";
import { AUDIO_REVIEWS, audioEligibility } from "../src/features/hero-hunt/audio-catalog.js";
import clips from "../src/features/hero-hunt/selection-clips.json" with { type: "json" };
import { existsSync, writeFileSync } from "node:fs";
const hashes = new Set();
if (clips.length !== ROSTER.length || integrity.length !== ROSTER.length)
  throw new Error("Catalog and audio integrity manifest must match the roster.");
const rows = ROSTER.map((hero) => {
  const legacy = ML_HEROES.find((item) => item.name === hero.name);
  const bundled = clips.find(clip => clip.name === hero.name);
  const audit = integrity.find(item => item.name === hero.name);
  if (!bundled || !audit || !/^\/audio\/selection\/[a-f0-9]{20}\.mp3$/.test(bundled.src))
    throw new Error("Missing or invalid bundled clip for " + hero.name);
  const hash = createHash("sha256").update(readFileSync("public" + bundled.src)).digest("hex");
  if (hash !== audit.sha256 || hashes.has(hash))
    throw new Error("Changed or duplicated clip for " + hero.name + ". Run the FFmpeg audit and review changes.");
  hashes.add(hash);
  const legacyLine = legacy?.clues.find(line => line.startsWith("Suara Draft Pick:")) || "";
  const review = AUDIO_REVIEWS[hero.id];
  const eligibility = audioEligibility(review);
  if (eligibility.ready && !existsSync(`public${review.localAssetPath}`))
    throw new Error(`Missing reviewed asset: ${hero.id}`);
  return {
    id: hero.id,
    name: hero.name,
    legacyUrlPresent: !!legacy?.audioUrl,
    referencePage: bundled?.source || `${hero.sourceUrl}/Audio`,
    playableClip: bundled?.src || null,
    catalogKind: bundled.kind || "selection",
    durationSeconds: audit.seconds,
    legacyTextMentionsName: clueContainsAnswer(hero, legacyLine),
    trimStartSeconds: bundled.trimStartSeconds || 0,
    kind: review?.kind || "unconfirmed",
    language: review?.language || "unconfirmed",
    skin: review?.skin || "unconfirmed",
    sourceStatus: review?.sourceStatus || "needs_review",
    licenseStatus: review?.licenseStatus || "not_verified",
    playbackStatus: review?.playbackStatus || "not_tested",
    enabled: eligibility.ready,
    blocker: eligibility.reason,
  };
});
const summary = {
  roster: rows.length,
  legacyUrls: rows.filter((row) => row.legacyUrlPresent).length,
  missingLegacyUrls: rows.filter((row) => !row.legacyUrlPresent).length,
  playable: rows.filter(row => row.playableClip).length,
  legacyTextFlags: rows.filter(row => row.legacyTextMentionsName).map(row => row.name),
  ready: rows.filter((row) => row.enabled).length,
};
if (process.argv.includes("--write"))
  writeFileSync("docs/audio-audit.json", `${JSON.stringify({ summary, heroes: rows }, null, 2)}\n`);
console.log(JSON.stringify(summary));
