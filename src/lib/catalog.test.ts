import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOverrides, extractChoseong, filterItems } from './catalog.ts';
import type { LinkItem } from '../types.ts';

const SAMPLE: LinkItem[] = [
  {
    id: 'lf-iros',
    zone: 'life',
    kind: 'public-portal',
    name: '대법원 인터넷등기소',
    summary: '등기부등본 열람·발급 공식 사이트',
    provider: '대법원',
    category: '부동산·주거',
    tags: ['등기부등본', '전월세'],
    targetUrl: 'https://www.iros.go.kr/',
    officialDomain: 'www.iros.go.kr',
    domainVerified: true,
    region: 'KR',
    pricing: { tier: 'freemium', freeNote: '열람 700원', commercialUse: 'allowed' },
    access: { signupRequired: false, approvalType: 'none' },
    health: { status: 'ok' },
    verifiedAt: '2026-12-30',
  },
  {
    id: 'dg-kma',
    zone: 'builder',
    kind: 'api-apply',
    name: '기상청 단기예보 API 신청',
    summary: '공공데이터포털 공식 신청 페이지',
    provider: '기상청',
    category: '공공 API 신청',
    tags: ['날씨', '기상청'],
    targetUrl: 'https://www.data.go.kr/data/15084084/openapi.do',
    officialDomain: 'www.data.go.kr',
    domainVerified: true,
    region: 'KR',
    pricing: { tier: 'free', freeNote: '무료', commercialUse: 'attribution' },
    access: { signupRequired: true, approvalType: 'instant' },
    health: { status: 'ok' },
    verifiedAt: '2026-12-30',
  },
  {
    id: 'lf-pdf24',
    zone: 'life',
    crossZone: true,
    kind: 'life-tool',
    name: 'PDF24 Tools',
    summary: '무가입 무료 PDF 도구',
    provider: 'PDF24',
    category: '일상 무료 도구',
    tags: ['PDF', '무가입'],
    targetUrl: 'https://tools.pdf24.org/ko/',
    officialDomain: 'tools.pdf24.org',
    domainVerified: true,
    region: 'GLOBAL',
    pricing: { tier: 'free', freeNote: '무료', commercialUse: 'allowed' },
    access: { signupRequired: false, approvalType: 'none' },
    health: { status: 'ok' },
    verifiedAt: '2026-12-30',
  },
];

test('한글 초성 검색을 지원한다', () => {
  assert.equal(extractChoseong('기상청'), 'ㄱㅅㅊ');
  const res = filterItems(SAMPLE, {
    zone: 'builder',
    searchAllZones: false,
    query: 'ㄱㅅㅊ',
    category: 'all',
    kind: 'all',
    pricing: 'all',
    noSignupOnly: false,
    commercialOnly: false,
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].id, 'dg-kma');
});

test('구역 분리와 crossZone, 전체 구역 검색 토글이 정확히 동작한다', () => {
  const lifeOnly = filterItems(SAMPLE, {
    zone: 'life',
    searchAllZones: false,
    query: '',
    category: 'all',
    kind: 'all',
    pricing: 'all',
    noSignupOnly: false,
    commercialOnly: false,
  });
  assert.deepEqual(
    lifeOnly.map((x) => x.id).sort(),
    ['lf-iros', 'lf-pdf24']
  );

  const builderWithCross = filterItems(SAMPLE, {
    zone: 'builder',
    searchAllZones: false,
    query: '',
    category: 'all',
    kind: 'all',
    pricing: 'all',
    noSignupOnly: false,
    commercialOnly: false,
  });
  // 주 구역(builder) 항목이 crossZone 항목보다 먼저 정렬된다
  assert.equal(builderWithCross[0].id, 'dg-kma');
  assert.equal(builderWithCross[1].id, 'lf-pdf24');

  const allZones = filterItems(SAMPLE, {
    zone: 'builder',
    searchAllZones: true,
    query: '등기',
    category: 'all',
    kind: 'all',
    pricing: 'all',
    noSignupOnly: false,
    commercialOnly: false,
  });
  assert.equal(allZones.length, 1);
  assert.equal(allZones[0].id, 'lf-iros');
});

test('overrides.json의 hide, patch, manual을 순서대로 병합한다', () => {
  const merged = applyOverrides(SAMPLE, {
    hide: ['lf-pdf24'],
    patch: { 'dg-kma': { summary: '수정된 요약' } },
    manual: [
      {
        ...SAMPLE[0],
        id: 'manual-test',
        name: '수동 등록 링크',
      },
    ],
  });
  assert.equal(merged.some((x) => x.id === 'lf-pdf24'), false);
  assert.equal(merged.find((x) => x.id === 'dg-kma')?.summary, '수정된 요약');
  assert.equal(merged.find((x) => x.id === 'manual-test')?.manual, true);
});

test('정렬 모드(free-first, recommended)가 정상 동작한다', () => {
  const extItem: LinkItem = {
    ...SAMPLE[1],
    id: 'ext-global-weather',
    name: 'Global Weather',
    featured: true,
  };
  const rec = filterItems([extItem, SAMPLE[1]], {
    zone: 'builder',
    searchAllZones: false,
    query: '',
    category: 'all',
    kind: 'all',
    pricing: 'all',
    noSignupOnly: false,
    commercialOnly: false,
    sortBy: 'recommended',
  });
  // 큐레이션(non-ext) 항목이 확장(ext-) 항목보다 우선 정렬된다
  assert.equal(rec[0].id, 'dg-kma');

  const freeFirst = filterItems(SAMPLE, {
    zone: 'life',
    searchAllZones: false,
    query: '',
    category: 'all',
    kind: 'all',
    pricing: 'all',
    noSignupOnly: false,
    commercialOnly: false,
    sortBy: 'free-first',
  });
  assert.equal(freeFirst[0].id, 'lf-pdf24');
});
