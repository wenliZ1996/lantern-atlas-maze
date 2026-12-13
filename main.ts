// Lantern Atlas — make.fun entry point (Node 22, standard library only).
//
// The game itself is the static site under game/ (index.html plus ES modules,
// no network, no dependencies). This program hands it in: it copies game/ and
// screenshots/ beside this file into the output directory (/output in the
// grader, MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there with the
// vendored make.fun library, so the dossier matches what the scorer rebuilds.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('lantern-atlas: game/index.html is missing beside main.ts');
  process.exit(1);
}
const shots = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((name) => !name.startsWith('.'))
  : [];
if (shots.length < 3 || shots.length > 4) {
  console.error(`lantern-atlas: screenshots/ holds ${shots.length} images, the entry needs 3 or 4`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse, here where the error is visible.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`lantern-atlas: no dossier.json written: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

console.log(`lantern-atlas: copied game/ and screenshots/ (${shots.length} images) to ${out}, wrote dossier.json`);
