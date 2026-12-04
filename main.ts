// KESTREL — the entry program (Node 22, standard library only).
//
// It hands the game in: it copies this repository's game/ and screenshots/
// beside it into the output directory and writes /output/dossier.json, the
// summary the judge reads, using the make.fun library vendored under vendor/.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program is deterministic: the same repository always writes the same
// bytes, so the grader's two runs agree. It never touches the network and it
// never deletes the output directory itself — it only replaces what is inside
// it — so it also works when /output is owned by someone else.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The caps the gate enforces, so a bad entry fails loudly here, not there. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** How many files and bytes a directory tree holds, following no links. */
function measureTree(root: string): { files: number; bytes: number; longestPath: number } {
  let files = 0;
  let bytes = 0;
  let longestPath = 0;
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      longestPath = Math.max(longestPath, Buffer.byteLength(rel));
      if (entry.isDirectory()) {
        walk(join(dir, entry.name), rel);
      } else if (entry.isFile()) {
        files += 1;
        bytes += statSync(join(dir, entry.name)).size;
      } else {
        throw new Error(`game/${rel} is not a plain file or directory`);
      }
    }
  };
  walk(root, '');
  return { files, bytes, longestPath };
}

/** A short, human-readable account of why the dossier could not be built. */
function explainRefusal(out: string): string[] {
  const lines: string[] = [];
  const shotsDir = join(out, 'screenshots');
  if (!existsSync(shotsDir)) {
    lines.push('screenshots/ is missing (it holds the game screenshots)');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.'));
    if (shots.length === 0) lines.push('screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > 4) lines.push(`screenshots/ holds ${shots.length} images (at most 4)`);
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > 262144) lines.push(`screenshots/${name} is ${size} bytes (at most 256 KiB)`);
    }
  }
  const gameDir = join(out, 'game');
  if (!existsSync(gameDir)) {
    lines.push('game/ is missing (it holds the playable game)');
  } else {
    const { files, bytes, longestPath } = measureTree(gameDir);
    if (files > 993) lines.push(`game/ holds ${files} files (at most 993)`);
    if (bytes > 50331648) lines.push(`game/ is ${bytes} bytes (at most 48 MiB)`);
    if (longestPath > 1000) lines.push(`a path under game/ is ${longestPath} bytes (at most 1000)`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) lines.push('game/index.html is missing (the page a browser opens)');
    else if (statSync(index).size > 1048576) lines.push('game/index.html is over 1 MiB');
  }
  return lines;
}

function handIn(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  }
  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, CAPS));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    const reasons = explainRefusal(outputDir);
    const detail = reasons.length > 0 ? reasons.map((line) => `  ${line}`).join('\n') : '  (no local check names the cause)';
    console.error(`main.ts: no dossier.json written: buildDossier refuses this entry:\n${detail}\n(buildDossier stopped at: ${err.message})`);
    process.exitCode = 1;
  }
}

handIn();
