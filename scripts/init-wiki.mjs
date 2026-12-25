#!/usr/bin/env node
/**
 * LLM Wiki scaffolder — 빈 지식 베이스 골격을 대상 폴더에 설치한다.
 *
 *   node init-wiki.mjs --target <dir> [--purpose "<한 줄>"] [--force] [--dry-run]
 *
 * 기본은 non-destructive: 이미 있는 파일은 건너뛴다(skip). --force 일 때만 덮어쓴다.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.join(HERE, '..', 'assets', 'template');

const DEFAULT_PURPOSE =
  '이 볼트는 <목적을 여기에 한 줄로 적으세요 — 무엇을 위해 이 지식 베이스를 운영하는가>.';

// 템플릿 경로 → 대상 경로 재매핑 (스킬 폴더가 스캐너에 잡히지 않게 우회 저장한 것을 되돌림)
const REMAP = [['claude-skills', path.join('.claude', 'skills')]];

// 비어 있는 채로 만들어 둘 폴더 (.gitkeep 로 유지)
const EMPTY_DIRS = ['raw', 'wiki/summaries', 'wiki/entities', 'wiki/concepts'];

function parseArgs(argv) {
  const out = { target: null, purpose: null, force: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--target' || a === '-t') out.target = argv[++i];
    else if (a === '--purpose' || a === '-p') out.purpose = argv[++i];
    else if (a === '--force' || a === '-f') out.force = true;
    else if (a === '--dry-run' || a === '-n') out.dryRun = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (!a.startsWith('-') && !out.target) out.target = a;
    else throw new Error(`알 수 없는 인자: ${a}`);
  }
  return out;
}

function walk(dir, base = '') {
  const files = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? path.join(base, e.name) : e.name;
    if (e.isDirectory()) files.push(...walk(path.join(dir, e.name), rel));
    else files.push(rel);
  }
  return files;
}

function remap(rel) {
  for (const [from, to] of REMAP) {
    if (rel === from || rel.startsWith(from + path.sep)) {
      return to + rel.slice(from.length);
    }
  }
  return rel;
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.target) {
    console.log(
      'usage: node init-wiki.mjs --target <dir> [--purpose "<한 줄>"] [--force] [--dry-run]'
    );
    process.exit(args.help ? 0 : 1);
  }

  if (!fs.existsSync(TEMPLATE)) {
    console.error(`템플릿을 찾을 수 없습니다: ${TEMPLATE}`);
    process.exit(1);
  }

  const target = path.resolve(args.target);
  const purpose = (args.purpose || '').trim() || DEFAULT_PURPOSE;
  const date = today();
  const vars = { PURPOSE: purpose, DATE: date };

  const created = [];
  const skipped = [];
  const overwritten = [];

  const write = (relPath, content) => {
    const dest = path.join(target, relPath);
    const exists = fs.existsSync(dest);
    if (exists && !args.force) {
      skipped.push(relPath);
      return;
    }
    if (!args.dryRun) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, content, 'utf8');
    }
    (exists ? overwritten : created).push(relPath);
  };

  // 1) 템플릿 파일 복사 (+ 플레이스홀더 치환)
  for (const rel of walk(TEMPLATE)) {
    let content = fs.readFileSync(path.join(TEMPLATE, rel), 'utf8');
    for (const [k, v] of Object.entries(vars)) {
      content = content.split(`{{${k}}}`).join(v);
    }
    write(remap(rel), content);
  }

  // 2) 빈 폴더 (.gitkeep 으로 유지)
  for (const d of EMPTY_DIRS) {
    write(path.join(...d.split('/'), '.gitkeep'), '');
  }

  // 3) 리포트
  const label = args.dryRun ? '[dry-run] ' : '';
  console.log(`${label}LLM Wiki 설치 대상: ${target}`);
  console.log(`${label}목적: ${purpose === DEFAULT_PURPOSE ? '(미지정 — 플레이스홀더)' : purpose}`);
  console.log('');
  const list = (title, arr) => {
    if (!arr.length) return;
    console.log(`${title} (${arr.length}):`);
    for (const f of arr.sort()) console.log(`  ${f}`);
    console.log('');
  };
  list('생성됨', created);
  list('덮어씀 (--force)', overwritten);
  list('건너뜀 (이미 있음)', skipped);

  if (skipped.length && !args.force) {
    console.log('※ 건너뛴 파일을 교체하려면 --force 를 붙여 다시 실행하세요.');
  }
  console.log('다음 단계: 기존 자료를 raw/ 로 옮기려면 `node move-to-raw.mjs --target <dir> --dry-run` 으로 계획을 보고 실행한 뒤,');
  console.log('          `/llm-wiki ingest raw/` 로 흡수하세요.');
}

main();
