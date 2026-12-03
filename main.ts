// main.ts — entrypoint for Sunny Day GP — Festival Edition.
// Copies game/ and screenshots/ from this repository into the output directory
// and writes dossier.json using the KIT's buildDossier (never a hand-written one).
// Node 22, standard library only.
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES } from "./vendor/makefun-game.ts";
import type { DossierCaps } from "./vendor/makefun-game.ts";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

function walkFiles(dir: string, base: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.join(base, entry.name);
    if (entry.isDirectory()) walkFiles(full, rel, out);
    else if (entry.isFile()) out.push(rel);
  }
}

function pngSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.length < 24) return null;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

// Walk the output tree ourselves and print EVERY refusal, then fail.
function reportRefusals(outDir: string, err: Error): void {
  const problems: string[] = [];
  problems.push("dossier refused: " + err.message);
  const gameDir = path.join(outDir, "game");
  if (!fs.existsSync(gameDir)) {
    problems.push("missing game/ directory in output");
  } else {
    const files: string[] = [];
    walkFiles(gameDir, "game", files);
    if (files.length > 993) problems.push("too many game files: " + files.length + " > 993");
    let total = 0;
    for (const rel of files) {
      const full = path.join(outDir, rel);
      const st = fs.statSync(full);
      total += st.size;
      if (Buffer.byteLength(rel, "utf8") > 1000) problems.push("game path too long: " + rel);
      if (st.size > 50331648) problems.push("game file oversize: " + rel);
    }
    if (total > 50331648) problems.push("game/ total bytes too large: " + total + " > 50331648");
    const indexHtml = path.join(gameDir, "index.html");
    if (!fs.existsSync(indexHtml)) problems.push("missing game/index.html");
    else if (fs.statSync(indexHtml).size > INDEX_HTML_MAX_BYTES) {
      problems.push("game/index.html over " + INDEX_HTML_MAX_BYTES + " bytes");
    }
  }
  const shotsDir = path.join(outDir, "screenshots");
  if (!fs.existsSync(shotsDir)) {
    problems.push("missing screenshots/ directory in output");
  } else {
    const shots = fs.readdirSync(shotsDir).filter((n) => {
      const f = path.join(shotsDir, n);
      return fs.statSync(f).isFile();
    }).sort();
    if (shots.length < 3 || shots.length > 4) {
      problems.push("screenshot count must be 3 or 4, found " + shots.length);
    }
    if (shots.length > DOSSIER_MAX_IMAGES) {
      problems.push("too many screenshots: " + shots.length + " > " + DOSSIER_MAX_IMAGES);
    }
    for (const name of shots) {
      const full = path.join(shotsDir, name);
      const buf = fs.readFileSync(full);
      const lower = name.toLowerCase();
      const isPng = buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50;
      const isJpeg = buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8;
      if (!lower.endsWith(".png") && !lower.endsWith(".jpg") && !lower.endsWith(".jpeg")) {
        problems.push("bad screenshot name (must be .png/.jpg): " + name);
      }
      if (!isPng && !isJpeg) problems.push("screenshot is not PNG or JPEG: " + name);
      if (buf.length > 262144) problems.push("screenshot over 262144 bytes: " + name + " (" + buf.length + ")");
      if (isPng) {
        const size = pngSize(buf);
        if (!size) problems.push("cannot read PNG dimensions: " + name);
        else {
          const longSide = Math.max(size.w, size.h);
          const shortSide = Math.min(size.w, size.h);
          if (longSide > 1280) problems.push("screenshot long side > 1280: " + name + " (" + size.w + "x" + size.h + ")");
          if (shortSide < 480) problems.push("screenshot short side < 480: " + name + " (" + size.w + "x" + size.h + ")");
        }
      }
    }
  }
  for (const p of problems) console.error("REFUSAL: " + p);
}

function main(): void {
  fs.mkdirSync(OUT, { recursive: true });
  const outGame = path.join(OUT, "game");
  const outShots = path.join(OUT, "screenshots");
  fs.rmSync(outGame, { recursive: true, force: true });
  fs.rmSync(outShots, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, "game"), outGame, { recursive: true });
  fs.cpSync(path.join(ROOT, "screenshots"), outShots, { recursive: true });

  try {
    const bytes = buildDossier(OUT, CAPS);
    if (bytes.length > DOSSIER_MAX_BYTES) {
      throw new DossierError("dossier over DOSSIER_MAX_BYTES: " + bytes.length, "dossier_max_bytes");
    }
    fs.writeFileSync(path.join(OUT, "dossier.json"), bytes);
    console.log("dossier written: " + bytes.length + " bytes -> " + path.join(OUT, "dossier.json"));
  } catch (e) {
    if (e instanceof DossierError) {
      reportRefusals(OUT, e);
      process.exit(1);
    }
    throw e;
  }
}

main();
