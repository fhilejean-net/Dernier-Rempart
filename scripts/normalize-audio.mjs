/**
 * G9 — loudness / true-peak gate for every shipped audio file.
 *
 * Measures each file under public/audio with ffmpeg's EBU R128 meter
 * (`loudnorm` in analysis mode) and writes docs/audio-loudness.json:
 *
 *   - integrated loudness in LUFS (target −16 LUFS, tolerance ±3 LU)
 *   - true peak in dBTP (must stay below −1 dBTP)
 *
 * The script fails (exit 1) when a sample is too loud, too quiet or clips.
 * It never re-encodes a file: the binaries and their licences stay untouched.
 *
 * ffmpeg is not installed in the development sandbox and there is no root to
 * add it. In that case the gate prints SKIPPED and exits 0, and the report
 * records the reason rather than inventing measurements. CI installs ffmpeg
 * so the gate is real there.
 *
 *   node scripts/normalize-audio.mjs
 *   FFMPEG=/path/to/ffmpeg node scripts/normalize-audio.mjs
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const AUDIO_DIR = join(ROOT, 'public', 'audio');
const REPORT = join(ROOT, 'docs', 'audio-loudness.json');
const TARGET_LUFS = -16;
const LUFS_TOLERANCE = 3;
const MAX_TRUE_PEAK = -1;

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (/\.(mp3|wav|ogg|m4a)$/i.test(entry)) out.push(path);
  }
  return out.sort();
}

function ffmpegPath() {
  const candidate = process.env.FFMPEG || 'ffmpeg';
  const probe = spawnSync(candidate, ['-version'], { encoding: 'utf8' });
  if (probe.status !== 0) return null;
  return candidate;
}

function measure(ffmpeg, file) {
  // `loudnorm` prints a JSON block on stderr; parsing the last brace block is
  // enough and avoids a second full decode just to read integrated loudness.
  const result = spawnSync(
    ffmpeg,
    ['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', `loudnorm=I=${TARGET_LUFS}:TP=${MAX_TRUE_PEAK}:LRA=11:print_format=json`, '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  );
  const log = `${result.stderr ?? ''}\n${result.stdout ?? ''}`;
  const start = log.lastIndexOf('{');
  const end = log.lastIndexOf('}');
  if (start === -1 || end <= start) {
    return { ok: false, error: 'sortie ffmpeg illisible', log: log.slice(-800) };
  }
  let data;
  try {
    data = JSON.parse(log.slice(start, end + 1));
  } catch {
    return { ok: false, error: 'JSON loudnorm illisible', log: log.slice(-800) };
  }
  const lufs = Number(data.input_i);
  const truePeak = Number(data.input_tp);
  if (!Number.isFinite(lufs) || !Number.isFinite(truePeak)) {
    return { ok: false, error: 'mesures non finies', log: log.slice(-800) };
  }
  return {
    ok: true,
    lufs: Number(lufs.toFixed(2)),
    truePeak: Number(truePeak.toFixed(2)),
    lra: Number.isFinite(Number(data.input_lra)) ? Number(Number(data.input_lra).toFixed(2)) : null,
    threshold: Number.isFinite(Number(data.input_thresh)) ? Number(Number(data.input_thresh).toFixed(2)) : null,
  };
}

function main() {
  if (!existsSync(AUDIO_DIR)) {
    console.error(`dossier absent : ${AUDIO_DIR}`);
    process.exit(1);
  }
  const files = walk(AUDIO_DIR);
  const ffmpeg = ffmpegPath();
  if (!ffmpeg) {
    const report = {
      generatedAt: new Date().toISOString(),
      skipped: true,
      reason:
        "ffmpeg introuvable : la mesure LUFS/vraie crête n'a pas été faite. Installe ffmpeg (ou passe FFMPEG=/chemin/ffmpeg) ; en CI le job audio l'installe.",
      targetLufs: TARGET_LUFS,
      lufsTolerance: LUFS_TOLERANCE,
      maxTruePeak: MAX_TRUE_PEAK,
      files: files.map((file) => ({ file: relative(ROOT, file), measured: false })),
    };
    mkdirSync(join(ROOT, 'docs'), { recursive: true });
    writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
    console.log('SKIPPED — ffmpeg absent, aucune mesure inventée.');
    console.log(`rapport écrit : ${relative(ROOT, REPORT)}`);
    return 0;
  }

  const rows = [];
  const failures = [];
  for (const file of files) {
    const name = relative(ROOT, file);
    const result = measure(ffmpeg, file);
    if (!result.ok) {
      failures.push(`${name} : ${result.error}`);
      rows.push({ file: name, measured: false, error: result.error });
      continue;
    }
    const lufsOk = Math.abs(result.lufs - TARGET_LUFS) <= LUFS_TOLERANCE;
    const peakOk = result.truePeak < MAX_TRUE_PEAK;
    rows.push({
      file: name,
      measured: true,
      lufs: result.lufs,
      truePeak: result.truePeak,
      lra: result.lra,
      threshold: result.threshold,
      lufsOk,
      peakOk,
    });
    if (!lufsOk) {
      failures.push(`${name} : ${result.lufs} LUFS, écart ${(result.lufs - TARGET_LUFS).toFixed(1)} LU > ±${LUFS_TOLERANCE}`);
    }
    if (!peakOk) failures.push(`${name} : crête ${result.truePeak} dBTP ≥ ${MAX_TRUE_PEAK} dBTP`);
  }

  const report = {
    generatedAt: new Date().toISOString(),
    skipped: false,
    ffmpeg: execFileSync(ffmpeg, ['-version'], { encoding: 'utf8' }).split('\n')[0].trim(),
    targetLufs: TARGET_LUFS,
    lufsTolerance: LUFS_TOLERANCE,
    maxTruePeak: MAX_TRUE_PEAK,
    files: rows,
    summary: {
      total: rows.length,
      measured: rows.filter((row) => row.measured).length,
      failed: failures.length,
    },
  };
  mkdirSync(join(ROOT, 'docs'), { recursive: true });
  writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`${rows.length} fichiers mesurés, ${failures.length} en échec`);
  for (const failure of failures) console.log(`  ✘ ${failure}`);
  if (failures.length) {
    console.log('::error title=audio::' + failures.join(' | ').slice(0, 6000));
    return 1;
  }
  return 0;
}

process.exit(main());
