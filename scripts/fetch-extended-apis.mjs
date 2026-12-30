import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateLinkUrl } from './lib/security.mjs';

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();
const DATA_DIR = resolve(ROOT, 'data');
const OUT_DIR = resolve(ROOT, 'public/data');
const RAW_URL =
  'https://raw.githubusercontent.com/public-api-lists/public-api-lists/master/README.md';

const CATEGORY_KO_TAG = {
  Animals: '동물',
  Anime: '애니메이션',
  'Art & Design': '디자인',
  Authentication: '인증',
  Books: '도서',
  Business: '비즈니스',
  Calendar: '캘린더',
  'Cloud Storage & File Sharing': '클라우드',
  'Currency Exchange': '환율',
  'Data Validation': '검증',
  Development: '개발',
  Dictionaries: '사전',
  'Documents & Productivity': '문서·생산성',
  Email: '이메일',
  Entertainment: '엔터테인먼트',
  Environment: '환경',
  Events: '이벤트',
  Finance: '금융',
  'Food & Drink': '음식·음료',
  'Games & Comics': '게임',
  Geocoding: '지오코딩·지도',
  Government: '정부·공공',
  Health: '건강·의료',
  Jobs: '채용',
  'Machine Learning': 'AI·머신러닝',
  Music: '음악',
  News: '뉴스',
  'Open Data': '오픈데이터',
  'Open Source Projects': '오픈소스',
  Photography: '사진',
  Programming: '프로그래밍',
  'Science & Math': '과학·수학',
  Security: '보안',
  Shopping: '쇼핑',
  Social: '소셜',
  'Sports & Fitness': '스포츠',
  'Test Data': '테스트데이터',
  'Text Analysis': '텍스트분석',
  Tracking: '배송·추적',
  Transportation: '교통',
  'URL Shorteners': 'URL단축',
  Vehicle: '자동차',
  Video: '영상',
  Weather: '날씨',
};

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

async function fetchReadmeText() {
  try {
    const res = await fetch(RAW_URL, {
      headers: { 'user-agent': 'LinkHubCollector/0.2 (+https://linkhub.midas-box.com)' },
    });
    if (res.ok) {
      return await res.text();
    }
  } catch {
    // 네트워크 제한 환경에서는 gh CLI로 폴백
  }
  const { stdout } = await execFileAsync(
    'gh',
    ['api', 'repos/public-api-lists/public-api-lists/contents/README.md', '--jq', '.content'],
    { maxBuffer: 10 * 1024 * 1024 }
  );
  return Buffer.from(stdout.replace(/\s+/g, ''), 'base64').toString('utf8');
}

export function parsePublicApiLists(markdown, existingUrls = new Set()) {
  const lines = markdown.split(/\r?\n/);
  let currentSection = '';
  const items = [];
  const seenIds = new Set();
  const seenUrls = new Set(existingUrls);
  let skippedSecurity = 0;

  for (const line of lines) {
    const heading = line.match(/^###\s+(.+?)\s*$/);
    if (heading) {
      currentSection = heading[1].trim();
      continue;
    }

    if (!currentSection || !line.startsWith('|')) continue;
    const cols = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cols.length < 4) continue;

    const linkMatch = cols[0].match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/);
    if (!linkMatch) continue;

    const name = linkMatch[1].trim();
    const url = linkMatch[2].trim();
    const desc = cols[1].replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
    const authRaw = (cols[2] || '').replace(/`/g, '').trim();
    const httpsRaw = (cols[3] || '').trim().toLowerCase();

    if (httpsRaw === 'no') {
      skippedSecurity++;
      continue;
    }

    const check = validateLinkUrl(url, { kind: 'api-apply' });
    if (!check.ok) {
      skippedSecurity++;
      continue;
    }

    const normUrl = url.replace(/\/$/, '').toLowerCase();
    if (seenUrls.has(normUrl)) continue;
    seenUrls.add(normUrl);

    let baseSlug = slugify(name);
    if (!baseSlug) continue;
    let id = `ext-${baseSlug}`;
    let n = 2;
    while (seenIds.has(id)) {
      id = `ext-${baseSlug}-${n++}`;
    }
    seenIds.add(id);

    const noAuth = !authRaw || authRaw.toLowerCase() === 'no';
    const koTag = CATEGORY_KO_TAG[currentSection];
    const tags = Array.from(
      new Set([currentSection, ...(koTag ? [koTag] : []), '해외API', '공식문서'])
    );

    items.push({
      id,
      zone: 'builder',
      kind: 'api-apply',
      name,
      nameEn: name,
      summary: desc || `${currentSection} 분야 해외 공개 API 공식 포털·문서`,
      provider: `${currentSection} (public-api-lists)`,
      category: '해외 공개 API 신청',
      tags,
      targetUrl: url,
      officialDomain: check.domain,
      domainVerified: check.domainVerified,
      region: 'GLOBAL',
      pricing: {
        tier: 'freemium',
        freeNote: noAuth ? '별도 키 없이 문서 확인·이용 가능(약관 확인)' : `인증 방식: ${authRaw} (무료·유료 한도 공식 확인)`,
        commercialUse: 'check-terms',
      },
      access: {
        signupRequired: !noAuth,
        approvalType: noAuth ? 'none' : 'instant',
      },
      health: { status: 'unchecked' },
      verifiedAt: new Date().toISOString().slice(0, 10),
    });
  }

  return { items, skippedSecurity };
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const outPath = resolve(OUT_DIR, 'extended-apis.json');
  const prev = existsSync(outPath) ? JSON.parse(await readFile(outPath, 'utf8')) : null;
  const curatedBuilder = existsSync(resolve(DATA_DIR, 'seed-builder.json'))
    ? JSON.parse(await readFile(resolve(DATA_DIR, 'seed-builder.json'), 'utf8'))
    : [];

  const existingUrls = new Set(
    curatedBuilder.map((it) => String(it.targetUrl || '').replace(/\/$/, '').toLowerCase())
  );

  const md = await fetchReadmeText();
  const { items, skippedSecurity } = parsePublicApiLists(md, existingUrls);

  // 0건 가드
  if (items.length === 0 && (prev?.count ?? 0) >= 50) {
    throw new Error(
      `extended-apis: 0건 가드 발동 (직전 ${prev.count}건) — 직전 데이터를 유지합니다.`
    );
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    source: 'https://github.com/public-api-lists/public-api-lists',
    license: 'MIT',
    count: items.length,
    skippedSecurity,
    items,
  };

  await writeFile(outPath, JSON.stringify(payload) + '\n', 'utf8');
  console.log(
    `[fetch-extended-apis] 완료: 해외 공식 API 포털 ${items.length}건 저장 (보안 필터 제외 ${skippedSecurity}건)`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
