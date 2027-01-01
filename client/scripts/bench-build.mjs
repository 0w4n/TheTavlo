#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientDir, '..');

const outPath = process.argv[2] || '/tmp/thetavlo/mig/esbuild-oxc&rollup-rolldown/bench/base.json';
const env = { ...process.env, NODE_ENV: 'production', NO_COLOR: '1' };

function sh(cmd, args, opts = {}) {
  return spawnSync(cmd, args, {
    cwd: opts.cwd ?? clientDir,
    env: opts.env ?? env,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 50,
  });
}

function runTimed(label, cmd, args, opts = {}) {
  // Use GNU time for wall-clock and peak RSS (KB) when available.
  const timeBin = '/usr/bin/time';
  const useTime = existsSync(timeBin);
  const wrappedCmd = useTime ? timeBin : cmd;
  const wrappedArgs = useTime ? ['-f', '__METRICS__ elapsed_s=%e max_rss_kb=%M', cmd, ...args] : args;
  const t0 = process.hrtime.bigint();
  const res = spawnSync(wrappedCmd, wrappedArgs, {
    cwd: opts.cwd ?? clientDir,
    env: opts.env ?? env,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 50,
  });
  const t1 = process.hrtime.bigint();
  const wallMs = Number(t1 - t0) / 1e6;
  const stderr = (res.stderr || '') + (res.stdout || '');
  let peakRssKb = null;
  const m = stderr.match(/__METRICS__\s+elapsed_s=([0-9.]+)\s+max_rss_kb=(\d+)/);
  if (m) peakRssKb = Number(m[2]);
  const ok = res.status === 0;
  return { label, ok, wallMs, peakRssKb, status: res.status, signal: res.signal, stderrTail: stderr.slice(-4000) };
}

function clean() {
  const targets = [
    path.join(clientDir, 'dist'),
    path.join(clientDir, 'node_modules', '.vite'),
    // tsbuildinfo caches (tsc -b / composite)
    path.join(clientDir, 'node_modules', '.tmp'),
    path.join(clientDir, 'tsconfig.tsbuildinfo'),
    path.join(clientDir, 'tsconfig.app.tsbuildinfo'),
    path.join(clientDir, 'tsconfig.node.tsbuildinfo'),
  ];
  for (const t of targets) rmSync(t, { recursive: true, force: true });
}

function walkFiles(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(p));
    else if (entry.isFile()) out.push(p);
  }
  return out;
}

function collectBundleSizes(distDir) {
  const files = walkFiles(distDir);
  const assets = files.map((f) => {
    const rel = path.relative(distDir, f).replace(/\\/g, '/');
    const st = statSync(f);
    return { file: rel, bytes: st.size };
  });
  const totalBytes = assets.reduce((s, a) => s + a.bytes, 0);
  const jsBytes = assets.filter((a) => a.file.endsWith('.js')).reduce((s, a) => s + a.bytes, 0);
  const cssBytes = assets.filter((a) => a.file.endsWith('.css')).reduce((s, a) => s + a.bytes, 0);
  const largestChunk = assets
    .filter((a) => a.file.endsWith('.js') || a.file.endsWith('.css'))
    .sort((a, b) => b.bytes - a.bytes)[0] || null;
  return {
    totalBytes,
    jsBytes,
    cssBytes,
    largestChunkBytes: largestChunk ? largestChunk.bytes : 0,
    largestChunkFile: largestChunk ? largestChunk.file : null,
    assetCount: assets.length,
  };
}

function readJsonIfExists(p) {
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
function mean(nums) { return nums.reduce((a, b) => a + b, 0) / nums.length; }
function round(n) { return Math.round(n * 100) / 100; }

function getCommitSha() {
  const r = sh('git', ['rev-parse', 'HEAD'], { cwd: repoRoot });
  return (r.stdout || '').trim() || null;
}
function getBranch() {
  const r = sh('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoRoot });
  return (r.stdout || '').trim() || null;
}
function getViteVersion() {
  const pkg = readJsonIfExists(path.join(clientDir, 'node_modules', 'vite', 'package.json'));
  if (pkg?.version) return pkg.version;
  const r = sh('pnpm', ['exec', 'vite', '--version'], { cwd: clientDir });
  return (r.stdout || r.stderr || '').trim().split(/\s+/).pop() || null;
}

function countWarnings(text) {
  if (!text) return 0;
  const lines = text.split(/\r?\n/);
  let count = 0;
  for (const line of lines) {
    if (/\bwarn(ing)?\b/i.test(line) && !/warn -/.test(line)) count++;
  }
  return count;
}

const metadata = {
  branch: getBranch(),
  commitSha: getCommitSha(),
  timestamp: new Date().toISOString(),
  nodeVersion: process.version,
  viteVersion: getViteVersion(),
  bundler: 'esbuild-rollup',
};

console.log('Metadata:', metadata);

// COLD
console.log('\n== CLEAN (cold) ==');
clean();
console.log('Cleaned: dist, node_modules/.vite, node_modules/.tmp, tsconfig*.tsbuildinfo');

console.log('\n== COLD BUILD (vite build only) ==');
const cold = runTimed('cold', 'pnpm', ['exec', 'vite', 'build'], { cwd: clientDir, env });
console.log(`cold ok=${cold.ok} wallMs=${round(cold.wallMs)} peakRssKb=${cold.peakRssKb}`);
if (!cold.ok) {
  console.error('COLD BUILD FAILED');
  console.error(cold.stderrTail);
  process.exit(1);
}

// WARM x5 (no clean between runs)
const warm = [];
for (let i = 1; i <= 5; i++) {
  console.log(`\n== WARM BUILD ${i}/5 (vite build only, no clean) ==`);
  const r = runTimed(`warm-${i}`, 'pnpm', ['exec', 'vite', 'build'], { cwd: clientDir, env });
  console.log(`warm ${i} ok=${r.ok} wallMs=${round(r.wallMs)} peakRssKb=${r.peakRssKb}`);
  if (!r.ok) {
    console.error(`WARM BUILD ${i} FAILED`);
    console.error(r.stderrTail);
    process.exit(1);
  }
  warm.push(r);
}

// TYPECHECK (separate)
console.log('\n== TYPECHECK (tsc --noEmit -p tsconfig.app.json) ==');
const typecheck = runTimed(
  'typecheck',
  'pnpm',
  ['exec', 'tsc', '--noEmit', '-p', 'tsconfig.app.json'],
  { cwd: clientDir, env: { ...process.env, NO_COLOR: '1' } }
);
console.log(`typecheck ok=${typecheck.ok} wallMs=${round(typecheck.wallMs)} peakRssKb=${typecheck.peakRssKb}`);
if (!typecheck.ok) {
  console.error('TYPECHECK FAILED');
  console.error(typecheck.stderrTail);
  process.exit(1);
}

// Bundle sizes (from dist after last warm build)
const distDir = path.join(clientDir, 'dist');
const bundleSizes = collectBundleSizes(distDir);
const visualizerArtifactPath = 'client/dist/bundle-stats.html';
const visualizerExists = existsSync(path.join(clientDir, 'dist', 'bundle-stats.html'));

const allLogs = [cold, ...warm, typecheck].map((r) => r.stderrTail || '').join('\n');
const warningsCount = countWarnings(allLogs);

const warmBuildsMs = warm.map((r) => round(r.wallMs));
const result = {
  branch: metadata.branch,
  commitSha: metadata.commitSha,
  timestamp: metadata.timestamp,
  nodeVersion: metadata.nodeVersion,
  viteVersion: metadata.viteVersion,
  bundler: metadata.bundler,
  coldBuildMs: round(cold.wallMs),
  coldBuildPeakRssKb: cold.peakRssKb,
  warmBuildsMs,
  warmMedianMs: round(median(warmBuildsMs)),
  warmMeanMs: round(mean(warmBuildsMs)),
  typecheckMs: round(typecheck.wallMs),
  typecheckPeakRssKb: typecheck.peakRssKb,
  typecheckCommand: 'pnpm --filter client exec tsc --noEmit -p tsconfig.app.json',
  bundleSizes: {
    totalBytes: bundleSizes.totalBytes,
    jsBytes: bundleSizes.jsBytes,
    cssBytes: bundleSizes.cssBytes,
    largestChunkBytes: bundleSizes.largestChunkBytes,
    largestChunkFile: bundleSizes.largestChunkFile,
    assetCount: bundleSizes.assetCount,
  },
  visualizerArtifactPath,
  visualizerArtifactExists: visualizerExists,
  visualizerConfig: {
    plugin: 'rollup-plugin-visualizer@^6.0.5',
    template: 'treemap',
    gzipSize: true,
    brotliSize: true,
    open: false,
    filename: 'dist/bundle-stats.html',
  },
  warningsCount,
  environment: {
    NODE_ENV: 'production',
    NO_COLOR: '1',
    platform: process.platform,
    arch: process.arch,
  },
  cacheBehavior: {
    cold: 'Cleaned client/dist, client/node_modules/.vite, client/node_modules/.tmp, and client tsconfig*.tsbuildinfo before the cold build.',
    warm: 'No cleaning between the 5 warm builds; each vite build overwrote dist while node_modules/.vite and other on-disk caches were left intact.',
    typecheck: 'Single tsc --noEmit run measured separately after warm builds; no extra cache clean was performed for the typecheck measurement.',
  },
  notes: [
    'Bundler timing uses `vite build` only (no tsc) to isolate esbuild+Rollup bundling time on the baseline branch.',
    'TypeScript typecheck measured separately via `tsc --noEmit -p tsconfig.app.json` (app project only).',
    'rollup-plugin-visualizer is enabled in vite config for parity across branches; it adds report-generation overhead during build but is configured identically (treemap, gzip+brotli sizes, open=false, dist/bundle-stats.html).',
    'Peak RSS captured via /usr/bin/time -f "%M" (max RSS in KB) when available; wall-clock measured via process.hrtime.bigint().',
    'Build command env: NODE_ENV=production NO_COLOR=1. Warm builds reused on-disk caches (no clean between runs); dist was overwritten each build.',
  ],
};

mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(result, null, 2) + '\n');
console.log(`\nWrote ${outPath}`);
console.log(JSON.stringify({
  coldBuildMs: result.coldBuildMs,
  warmBuildsMs: result.warmBuildsMs,
  warmMedianMs: result.warmMedianMs,
  warmMeanMs: result.warmMeanMs,
  typecheckMs: result.typecheckMs,
  bundleSizes: result.bundleSizes,
  warningsCount: result.warningsCount,
}, null, 2));
