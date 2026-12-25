#!/usr/bin/env node
/**
 * 기존 자료를 raw/ 로 옮긴다 — LLM Wiki 설치 직후, 볼트 최상위에 있던 자료를 원본 계층으로 모은다.
 *
 *   node move-to-raw.mjs --target <dir> [--dry-run] [--keep <이름>]... [--include <이름>]...
 *
 * 최상위에 남기는 것:
 *   - raw/, wiki/, CLAUDE.md, AGENTS.md, GEMINI.md (위키 구조와 스키마)
 *   - 점(.)으로 시작하는 항목 (.obsidian, .claude, .git 등 도구 설정)
 *   - 옵시디언 플러그인이 설정 폴더로 쓰는 최상위 폴더 (.obsidian/plugins/x/data.json,
 *     .obsidian/templates.json 에서 찾음) — --include 로 강제로 옮길 수 있다
 *   - --keep 으로 지정한 항목
 * 나머지 최상위 파일·폴더는 이름 그대로 raw/ 아래로 옮긴다. 같은 이름이 raw/ 에 있으면 건너뛴다.
 *
 * 함께 옮기므로 옮긴 자료끼리의 상대경로 링크는 유지된다. 옮기기 전후로 마크다운 상대경로
 * 링크(](…))의 깨짐 수를 세어 새로 깨진 링크를 보고한다.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ALWAYS_KEEP = new Set(['raw', 'wiki', 'CLAUDE.md', 'AGENTS.md', 'GEMINI.md']);

function parseArgs(argv) {
  const out = { target: null, dryRun: false, keep: [], include: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--target' || a === '-t') out.target = argv[++i];
    else if (a === '--dry-run' || a === '-n') out.dryRun = true;
    else if (a === '--keep') out.keep.push(argv[++i]);
    else if (a === '--include') out.include.push(argv[++i]);
    else if (a === '--help' || a === '-h') out.help = true;
    else if (!a.startsWith('-') && !out.target) out.target = a;
    else throw new Error(`알 수 없는 인자: ${a}`);
  }
  return out;
}

function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

// 옵시디언 플러그인 설정에서 "폴더"로 지정된 최상위 폴더 이름을 모은다.
function pluginFolders(target) {
  const found = new Map(); // 최상위 이름 → 근거
  const topDirs = new Set(
    fs.readdirSync(target, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
  );
  const collect = (obj, source) => {
    if (Array.isArray(obj)) return obj.forEach((v) => collect(v, source));
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string' && /folder|dir|path/i.test(k)) {
        const first = v.replace(/^\.?[\\/]+/, '').split(/[\\/]/)[0];
        if (first && !first.startsWith('.') && topDirs.has(first) && !found.has(first)) {
          found.set(first, `${source} (${k}: "${v}")`);
        }
      } else if (v && typeof v === 'object') {
        collect(v, source);
      }
    }
  };
  const readJson = (p) => {
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      return null;
    }
  };
  const pluginsDir = path.join(target, '.obsidian', 'plugins');
  if (isDir(pluginsDir)) {
    for (const id of fs.readdirSync(pluginsDir)) {
      const data = readJson(path.join(pluginsDir, id, 'data.json'));
      if (data) collect(data, `플러그인 ${id}`);
    }
  }
  const templates = readJson(path.join(target, '.obsidian', 'templates.json'));
  if (templates) collect(templates, '옵시디언 템플릿 설정');
  return found;
}

function countFiles(p) {
  if (!isDir(p)) return 1;
  let n = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    n += e.isDirectory() ? countFiles(path.join(p, e.name)) : 1;
  }
  return n;
}

function* markdownFiles(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* markdownFiles(p);
    else if (e.name.endsWith('.md')) yield p;
  }
}

const MD_LINK = /\]\(<([^>]+)>\)|\]\(([^)<\s]+)\)/g;
const WIKI_LINK = /\[\[([^\]|#]+)/g;

// 깨진 마크다운 상대경로 링크 목록. key 는 이동과 무관하게 비교할 수 있도록 raw/ 접두를 뗀 경로로 만든다.
function brokenLinks(target, movedNames) {
  const broken = new Map();
  let total = 0;
  for (const file of markdownFiles(target)) {
    let txt;
    try {
      txt = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    let rel = path.relative(target, file).split(path.sep).join('/');
    const parts = rel.split('/');
    if (parts[0] === 'raw' && movedNames.has(parts[1])) rel = parts.slice(1).join('/');
    for (const m of txt.matchAll(MD_LINK)) {
      let t = m[1] || m[2];
      if (/^[a-z][a-z0-9+.-]*:/i.test(t) || t.startsWith('#')) continue;
      t = t.split('#')[0];
      try {
        t = decodeURIComponent(t);
      } catch {}
      if (!t) continue;
      total++;
      if (!fs.existsSync(path.resolve(path.dirname(file), t))) broken.set(`${rel}\t${t}`, true);
    }
  }
  return { total, broken };
}

// 옮긴 폴더 이름으로 시작하는 경로형 위키링크([[폴더/노트]]) — 옵시디언에서 확인이 필요하다.
function pathWikiLinks(target, movedNames) {
  const hits = [];
  for (const file of markdownFiles(target)) {
    let txt;
    try {
      txt = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const m of txt.matchAll(WIKI_LINK)) {
      const first = m[1].trim().split('/')[0];
      if (m[1].includes('/') && movedNames.has(first)) {
        hits.push(`${path.relative(target, file)} → [[${m[1].trim()}]]`);
      }
    }
  }
  return hits;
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
      'usage: node move-to-raw.mjs --target <dir> [--dry-run] [--keep <이름>]... [--include <이름>]...'
    );
    process.exit(args.help ? 0 : 1);
  }

  const target = path.resolve(args.target);
  if (target === path.parse(target).root || target === os.homedir()) {
    console.error(`거부: ${target} 은(는) 드라이브 루트나 홈 폴더입니다. 볼트 폴더를 지정하세요.`);
    process.exit(1);
  }
  if (!isDir(path.join(target, 'raw')) || !isDir(path.join(target, 'wiki'))) {
    console.error(`거부: ${target} 에 raw/ 와 wiki/ 가 없습니다. 먼저 init-wiki.mjs 로 설치하세요.`);
    process.exit(1);
  }

  const plugin = pluginFolders(target);
  const keepArg = new Set(args.keep);
  const includeArg = new Set(args.include);

  const toMove = [];
  const kept = [];
  const skipped = [];
  for (const e of fs.readdirSync(target, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const name = e.name;
    if (name.startsWith('.')) continue; // 도구 설정은 보고하지 않고 둔다
    if (ALWAYS_KEEP.has(name)) continue;
    if (keepArg.has(name)) {
      kept.push(`${name}  — --keep 지정`);
      continue;
    }
    if (plugin.has(name) && !includeArg.has(name)) {
      kept.push(`${name}  — ${plugin.get(name)}`);
      continue;
    }
    if (fs.existsSync(path.join(target, 'raw', name))) {
      skipped.push(`${name}  — raw/${name} 이(가) 이미 있음`);
      continue;
    }
    toMove.push({ name, files: countFiles(path.join(target, name)) });
  }

  const movedNames = new Set(toMove.map((m) => m.name));
  const label = args.dryRun ? '[dry-run] ' : '';
  const totalFiles = toMove.reduce((s, m) => s + m.files, 0);

  console.log(`${label}대상 볼트: ${target}`);
  console.log('');
  console.log(`${label}raw/ 로 옮길 항목 (${toMove.length}개, 파일 ${totalFiles}개):`);
  if (!toMove.length) console.log('  (없음)');
  for (const m of toMove) console.log(`  ${m.name}  (파일 ${m.files}개)`);
  console.log('');
  if (kept.length) {
    console.log(`최상위에 남기는 항목 (${kept.length}개, 옮기려면 --include <이름>):`);
    for (const k of kept) console.log(`  ${k}`);
    console.log('');
  }
  if (skipped.length) {
    console.log(`건너뛴 항목 (${skipped.length}개):`);
    for (const s of skipped) console.log(`  ${s}`);
    console.log('');
  }

  if (args.dryRun || !toMove.length) {
    if (!toMove.length) console.log('옮길 자료가 없습니다.');
    return;
  }

  const before = brokenLinks(target, movedNames);

  for (const m of toMove) {
    fs.renameSync(path.join(target, m.name), path.join(target, 'raw', m.name));
  }

  let lost = 0;
  for (const m of toMove) {
    const n = countFiles(path.join(target, 'raw', m.name));
    if (n !== m.files) {
      lost++;
      console.log(`⚠️ 파일 수 불일치: ${m.name} — 이동 전 ${m.files}, 이동 후 ${n}`);
    }
  }

  const after = brokenLinks(target, movedNames);
  const newlyBroken = [...after.broken.keys()].filter((k) => !before.broken.has(k));
  const wiki = pathWikiLinks(target, movedNames);

  console.log(`이동 완료: ${toMove.length}개 항목, 파일 ${totalFiles}개${lost ? ' (⚠️ 불일치 있음)' : ' (파일 수 일치)'}`);
  console.log(
    `마크다운 상대경로 링크 ${after.total}개 — 깨짐: 이동 전 ${before.broken.size}개 → 이동 후 ${after.broken.size}개`
  );
  if (newlyBroken.length) {
    console.log(`⚠️ 이동으로 새로 깨진 링크 ${newlyBroken.length}개 (최대 10개 표시):`);
    for (const k of newlyBroken.slice(0, 10)) console.log(`  ${k.replace('\t', ' → ')}`);
  } else {
    console.log('이동으로 새로 깨진 링크 없음');
  }
  if (wiki.length) {
    console.log(`⚠️ 옮긴 폴더를 경로로 가리키는 위키링크 ${wiki.length}개 — 옵시디언에서 열리는지 확인 (최대 10개):`);
    for (const w of wiki.slice(0, 10)) console.log(`  ${w}`);
  }
  console.log('');
  console.log('log.md 맨 위에 남길 줄:');
  console.log(
    `- ${today()}  move: 기존 자료 ${toMove.length}개 항목(파일 ${totalFiles}개)을 볼트 최상위에서 raw/로 이동 (→ ${toMove
      .map((m) => `raw/${m.name}`)
      .join(', ')})`
  );
}

main();
