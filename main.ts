// main.ts — entry point for the Skyward Rings submission.
// Copies the static game and its screenshots into the output directory and
// writes the dossier that describes them. Run with Node 22:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

for (const part of ['game', 'screenshots']) {
  const source = join(here, part);
  if (!existsSync(source)) {
    throw new Error(`Skyward Rings: missing ${part}/ next to main.ts`);
  }
  mkdirSync(join(outputDir, part), { recursive: true });
  cpSync(source, join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Skyward Rings: game/, screenshots/ and dossier.json written to ${outputDir}`);
