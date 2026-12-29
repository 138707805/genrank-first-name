#!/usr/bin/env node
// 주간 스냅샷 갱신 — GenRank.com API v2 를 2회 부른다: /runs(측정 주 확정) + /categories(업종 657개, leaders 보유 635개).
// 만드는 파일: data/categories-ko.json (응답 원본, 기록용) · src/data/snapshot.json (앱이 쓰는 축약본)
//
// 사용법
//   GENRANK_API_KEY=grk_... node scripts/refresh-snapshot.mjs
//   node scripts/refresh-snapshot.mjs --from data/categories-ko.json --week 2026-12-27 --methodology 7.3   (호출 0)
//
// 일요일(KST)은 주간 측정일이라 하루 한도가 100회로 내려간다. 이 스크립트는 2회면 끝난다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const API = 'https://www.genrank.com/api/v2';
const RAW_OUT = 'data/categories-ko.json';
const SNAP_OUT = 'src/data/snapshot.json';
const EXPECTED_LEADERS = 635;

const args = process.argv.slice(2);
const opt = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : undefined;
};

async function apiGet(path, key) {
  const res = await fetch(`${API}/${path}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status} ${text.slice(0, 200)}`);
  const left = res.headers.get('x-quota-remaining');
  const monthLeft = res.headers.get('x-quota-month-remaining');
  console.log(`  GET /${path} → 200 · 남은 한도 오늘 ${left ?? '?'} / 이번 달 ${monthLeft ?? '?'}`);
  return JSON.parse(text);
}

let raw;
let week = opt('--week');
let methodology = opt('--methodology');
const from = opt('--from');

if (from) {
  raw = JSON.parse(readFileSync(from, 'utf8'));
} else {
  const key = process.env.GENRANK_API_KEY;
  if (!key) {
    console.error('GENRANK_API_KEY 환경 변수가 필요합니다. (vault 의 GENRANK_API_KEY)');
    process.exit(1);
  }
  const runs = await apiGet('runs?language=ko&weeks=4', key);
  const completed = (runs.runs ?? [])
    .filter((r) => r.status === 'completed' && (r.scope ?? 'national') === 'national' && (r.language ?? 'ko') === 'ko' && r.week_start)
    .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
  if (!completed.length) throw new Error('완료된 national·ko 측정 주가 없습니다');
  week = completed[0].week_start;
  methodology = methodology ?? runs.meta?.methodology_version ?? null;
  raw = await apiGet('categories?language=ko&limit=1000', key);
}

if (!raw || !Array.isArray(raw.categories)) throw new Error('categories 응답 형식이 아닙니다');
methodology = methodology ?? raw.meta?.methodology_version ?? null;
if (!week) throw new Error('측정 주(week_start)를 정하지 못했습니다 (--week 또는 API /runs)');

const total = raw.total ?? raw.categories.length;
if (raw.categories.length !== total) throw new Error(`categories 길이(${raw.categories.length})가 total(${total})과 다릅니다`);

const withLeaders = raw.categories.filter((c) => Array.isArray(c.leaders) && c.leaders.length > 0);
if (withLeaders.length < 500) throw new Error(`leaders 보유 업종이 ${withLeaders.length}개뿐입니다`);
if (withLeaders.length !== EXPECTED_LEADERS) console.warn(`  ! leaders 보유 업종 ${withLeaders.length}개 (지난 주 기준 ${EXPECTED_LEADERS}개)`);

const snapshot = {
  meta: {
    week_start: week,
    methodology_version: methodology,
    generated_at: raw.meta?.generated_at ?? new Date().toISOString(),
    api_version: raw.meta?.api_version ?? 'v2',
    language: raw.meta?.language ?? 'ko',
    total_categories: total,
    categories_with_leaders: withLeaders.length,
  },
  categories: withLeaders.map((c) => ({
    key: c.key,
    name_ko: c.name_ko,
    level: c.level,
    parent_key: c.parent_key ?? null,
    // id(UUID)는 앱에서 쓰지 않아 뺀다(브라우저로 내려가는 JSON을 줄이기 위해). 이름은 slug·name 으로 맞춘다.
    leaders: c.leaders.slice(0, 3).map((l) => ({ slug: l.slug, name: l.name })),
  })),
};

for (const p of [RAW_OUT, SNAP_OUT]) mkdirSync(dirname(p), { recursive: true });
writeFileSync(RAW_OUT, JSON.stringify(raw, null, 1) + '\n');
writeFileSync(SNAP_OUT, JSON.stringify(snapshot) + '\n');

const top1 = withLeaders.map((c) => c.leaders[0].name);
console.log(`  업종 ${total}개 중 leaders 보유 ${withLeaders.length}개 · 1위 고유 이름 ${new Set(top1).size}개`);
console.log(`  측정 주 ${week} · 방법론 ${methodology} · generated_at ${snapshot.meta.generated_at}`);
console.log(`  → ${RAW_OUT} (${(JSON.stringify(raw).length / 1024).toFixed(0)}KB) · ${SNAP_OUT} (${(JSON.stringify(snapshot).length / 1024).toFixed(0)}KB)`);
