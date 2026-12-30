import type { LinkItem, LinkKind, OverridesFile, PricingTier, Recipe, ZoneId } from '../types';

export type SortMode = 'recommended' | 'name' | 'free-first';

export interface FilterState {
  zone: ZoneId;
  searchAllZones: boolean;
  query: string;
  category: string;
  kind: LinkKind | 'all';
  pricing: PricingTier | 'all';
  noSignupOnly: boolean;
  commercialOnly: boolean;
  sortBy?: SortMode;
}

const CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ',
  'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

export function extractChoseong(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      out += CHOSEONG[Math.floor((code - 0xac00) / 588)];
    } else {
      out += ch.toLowerCase();
    }
  }
  return out;
}

export function applyOverrides(items: LinkItem[], ov: OverridesFile | null | undefined): LinkItem[] {
  if (!ov) return items;
  const hide = new Set(ov.hide ?? []);
  const out = items
    .filter((item) => !hide.has(item.id))
    .map((item) => (ov.patch?.[item.id] ? { ...item, ...ov.patch[item.id] } : item));
  const ids = new Set(out.map((item) => item.id));
  for (const manualItem of ov.manual ?? []) {
    if (manualItem?.id && !ids.has(manualItem.id) && !hide.has(manualItem.id)) {
      out.push({ ...manualItem, manual: true });
    }
  }
  return out;
}

export function matchesQuery(item: LinkItem, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  const haystack = [
    item.name,
    item.nameEn ?? '',
    item.summary,
    item.provider,
    item.category,
    item.officialDomain,
    ...item.tags,
  ]
    .join(' ')
    .toLowerCase();
  const choseongHaystack = extractChoseong(
    [item.name, item.provider, item.category, ...item.tags].join(' ')
  );

  return tokens.every((tok) => {
    if (haystack.includes(tok)) return true;
    // 한글 초성 검색 지원 (예: "ㄱㅅㅊ" → 기상청, "ㄷㄱㅂ" → 등기부등본)
    if (/^[ㄱ-ㅎ]+$/.test(tok)) {
      return choseongHaystack.includes(tok);
    }
    return false;
  });
}

const PRICING_ORDER: Record<PricingTier, number> = {
  free: 0,
  freemium: 1,
  paid: 2,
};

export function filterItems(items: LinkItem[], filters: FilterState): LinkItem[] {
  const sortBy = filters.sortBy ?? 'recommended';

  return items
    .filter((item) => {
      if (!filters.searchAllZones) {
        if (item.zone !== filters.zone && !item.crossZone) return false;
      }
      if (filters.category !== 'all' && item.category !== filters.category) return false;
      if (filters.kind !== 'all' && item.kind !== filters.kind) return false;
      if (filters.pricing !== 'all' && item.pricing.tier !== filters.pricing) return false;
      if (filters.noSignupOnly && item.access.signupRequired) return false;
      if (
        filters.commercialOnly &&
        item.pricing.commercialUse !== 'allowed' &&
        item.pricing.commercialUse !== 'attribution'
      ) {
        return false;
      }
      return matchesQuery(item, filters.query);
    })
    .sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name, 'ko');
      }
      if (sortBy === 'free-first') {
        const tierDiff = PRICING_ORDER[a.pricing.tier] - PRICING_ORDER[b.pricing.tier];
        if (tierDiff !== 0) return tierDiff;
        const signDiff = Number(a.access.signupRequired) - Number(b.access.signupRequired);
        if (signDiff !== 0) return signDiff;
        return a.name.localeCompare(b.name, 'ko');
      }
      // 추천순: 현재 주 구역 우선 → 큐레이션(non-ext) 우선 → 추천(featured) 우선 → 이름순
      const aPrimary = a.zone === filters.zone ? 1 : 0;
      const bPrimary = b.zone === filters.zone ? 1 : 0;
      if (aPrimary !== bPrimary) return bPrimary - aPrimary;
      const aCurated = a.id.startsWith('ext-') ? 0 : 1;
      const bCurated = b.id.startsWith('ext-') ? 0 : 1;
      if (aCurated !== bCurated) return bCurated - aCurated;
      const aFeat = a.featured ? 1 : 0;
      const bFeat = b.featured ? 1 : 0;
      if (aFeat !== bFeat) return bFeat - aFeat;
      return a.name.localeCompare(b.name, 'ko');
    });
}

export function getRecipesForItem(itemId: string, recipes: Recipe[]): Recipe[] {
  return recipes.filter((r) => r.steps.some((s) => s.itemId === itemId));
}

export function getRelatedItems(target: LinkItem, allItems: LinkItem[], limit = 4): LinkItem[] {
  const tagSet = new Set(target.tags);
  return allItems
    .filter((it) => it.id !== target.id && (it.zone === target.zone || it.category === target.category))
    .map((it) => {
      let score = 0;
      if (it.category === target.category) score += 3;
      if (it.kind === target.kind) score += 2;
      for (const t of it.tags) {
        if (tagSet.has(t)) score += 1;
      }
      return { it, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.it);
}
