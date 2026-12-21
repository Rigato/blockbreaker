#!/usr/bin/env node
/**
 * Builds the portal targets from one source tree.
 *
 * - bridge (default): dist/ with the Playgama Bridge runtime/config;
 * - clean: dist-clean/ without Playgama or CrazyGames SDK;
 * - yandex: dist-yandex/ with the Yandex Games SDK loaded from the host;
 * - y8: dist-y8/ with the Y8 SDK loaded from its CDN;
 * - lagged: dist-lagged/ with the Lagged SDK loaded from its CDN;
 * - mock: dist-mock/ with the fallback adapter only.
 *
 * Non-bridge targets never ship Playgama assets (public/playgama-bridge.js,
 * config and license).
 *
 * Usage: npm run build             # bridge + clean
 *        npm run build:bridge      # bridge only
 *        npm run build:clean       # clean only
 *        npm run build:yandex      # yandex only
 *        npm run build:y8          # y8 only
 *        npm run build:lagged      # lagged only
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Keep in sync with BUILD_TARGET_CONFIG in src/boot/buildTarget.ts.
const TARGETS = {
  bridge: { outDir: 'dist' },
  clean: { outDir: 'dist-clean' },
  yandex: { outDir: 'dist-yandex' },
  y8: { outDir: 'dist-y8' },
  lagged: { outDir: 'dist-lagged' },
  mock: { outDir: 'dist-mock' },
};

// These files come from public/ and are Playgama-only. They must never reach
// the clean or portal-SDK ZIPs; the package validator checks the same rule
// independently.
const PLAYGAMA_ONLY_PUBLIC_FILES = [
  'playgama-bridge.js',
  'playgama-bridge-config.json',
  'licenses/playgama-bridge-LICENSE.txt',
];

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    env,
    stdio: 'inherit',
    encoding: 'utf8',
  });
  if (result.error || result.status !== 0) {
    const reason = result.error?.message ?? `exit ${result.status}`;
    throw new Error(`${command} ${args.join(' ')} failed (${reason})`);
  }
}

function walk(directory) {
  const files = [];
  for (const name of readdirSync(directory).sort()) {
    const absolute = path.join(directory, name);
    const stat = statSync(absolute);
    if (stat.isDirectory()) files.push(...walk(absolute));
    else if (stat.isFile()) files.push(absolute);
  }
  return files;
}

function stripSdkAssets(target) {
  if (target === 'bridge') return;

  const { outDir } = TARGETS[target];
  const root = path.join(ROOT, outDir);
  for (const file of PLAYGAMA_ONLY_PUBLIC_FILES) {
    rmSync(path.join(root, file), { force: true });
  }

  if (!existsSync(root)) {
    throw new Error(`${outDir}/ does not exist after the ${target} build`);
  }

  const leftovers = walk(root).filter((file) =>
    path.relative(root, file).toLowerCase().includes('playgama'),
  );
  if (leftovers.length > 0) {
    throw new Error(
      `${target} build still contains Playgama assets:\n  - ${leftovers
        .map((file) => path.relative(root, file))
        .join('\n  - ')}`,
    );
  }
}

function parseTargets(argv) {
  const selected = Object.keys(TARGETS).filter((target) =>
    argv.includes(`--${target}`),
  );
  return selected.length > 0 ? selected : ['bridge', 'clean'];
}

const targets = parseTargets(process.argv.slice(2));

run('npx', ['--no-install', 'tsc', '-b']);

for (const target of targets) {
  const { outDir } = TARGETS[target];
  console.log(`[build] ${target} -> ${outDir}/`);
  run('npx', ['--no-install', 'vite', 'build'], {
    ...process.env,
    BUILD_TARGET: target,
  });

  stripSdkAssets(target);
}

console.log(`[build] OK (${targets.join(' + ')})`);
