#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import process from 'node:process';

const FIREBASE_PROJECT = 'pescecane-granprix';
const VALID_MODES = new Set(['rules', 'dev', 'prod', 'both']);

const args = process.argv.slice(2);
const mode = args.find((arg) => !arg.startsWith('-')) ?? 'both';
const skipTests = args.includes('--skip-tests');
const allowDirty = args.includes('--allow-dirty');

if (!VALID_MODES.has(mode)) {
  console.error(
    `Modalità non valida: "${mode}". Usa una tra: rules, dev, prod, both.`,
  );
  process.exit(1);
}

function runCommand(command, commandArgs, label) {
  console.log(`\n=== ${label} ===`);
  const useShell = process.platform === 'win32';
  const result = spawnSync(command, commandArgs, {
    stdio: 'inherit',
    shell: useShell,
  });
  if (result.error) {
    console.error(`Errore esecuzione "${command}": ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function readGitInfo() {
  try {
    const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      encoding: 'utf8',
    }).trim();
    const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      encoding: 'utf8',
    }).trim();
    const status = execFileSync('git', ['status', '--porcelain'], {
      encoding: 'utf8',
    }).trim();
    return { branch, commit, isDirty: status.length > 0 };
  } catch {
    return { branch: 'unknown', commit: 'unknown', isDirty: false };
  }
}

const git = readGitInfo();
console.log(
  `Pescecane Grand Prix Deploy Runner | target=${mode} | branch=${git.branch} | commit=${git.commit}`,
);

if ((mode === 'prod' || mode === 'both') && git.isDirty && !allowDirty) {
  console.error(
    'Deploy PROD bloccato: il working tree Git ha modifiche non committate. Fai commit prima del rilascio PROD (oppure usa --allow-dirty).',
  );
  process.exit(1);
}

if (mode !== 'rules' && !skipTests) {
  runCommand('npx', ['ng', 'test', '--watch=false'], 'Unit Tests (Vitest)');
}

if (mode === 'dev' || mode === 'both') {
  runCommand('npm', ['run', 'build:dev'], 'Build DEV (environments/dev)');
}

if (mode === 'prod' || mode === 'both') {
  runCommand('npm', ['run', 'build:prod'], 'Build PROD (environments/prod)');
}

const deployOnlyMap = {
  rules: 'firestore:rules,firestore:indexes',
  dev: 'firestore:rules,firestore:indexes,hosting:dev',
  prod: 'firestore:rules,firestore:indexes,hosting:prod',
  both: 'firestore:rules,firestore:indexes,hosting:dev,hosting:prod',
};

runCommand(
  'npx',
  ['firebase', 'deploy', '--only', deployOnlyMap[mode], '--project', FIREBASE_PROJECT],
  `Firebase Deploy (${deployOnlyMap[mode]})`,
);

console.log('\n=== Deploy Completato ===');
if (mode === 'dev' || mode === 'both') {
  console.log('- DEV Live:  https://pescecane-granprix-dev.web.app');
  console.log('- DEV TV:    https://pescecane-granprix-dev.web.app/tv');
}
if (mode === 'prod' || mode === 'both') {
  console.log('- PROD Live: https://pescecane-granprix.web.app');
  console.log('- PROD TV:   https://pescecane-granprix.web.app/tv');
}
