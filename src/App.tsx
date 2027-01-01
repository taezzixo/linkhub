import { useEffect, useMemo, useRef, useState } from 'react';
import { ArenaView } from './components/ArenaView';
import { CategoryBoardGrid } from './components/CategoryBoardGrid';
import { DetailView } from './components/DetailView';
import { ExternalIcon, LogoMark, SearchIcon, ShieldCheckIcon } from './components/Icons';
import { LinkCard } from './components/LinkCard';
import { RecipeView } from './components/RecipeView';
import { SavedView } from './components/SavedView';
import { SITE_META, ZONES } from './config/taxonomy';
import { applyOverrides, filterItems, type SortMode } from './lib/catalog';
import { parseRoute, routeToPath, type Route } from './lib/router';
import {
  loadLastZone,
  loadSavedIds,
  persistLastZone,
  persistSavedIds,
} from './lib/storage';
import type {
  CatalogFile,
  ExtendedCatalogFile,
  LinkItem,
  LinkKind,
  OverridesFile,
  PricingTier,
  Recipe,
  RecipesFile,
  ZoneId,
} from './types';

const PAGE_SIZE = 48;

export function App() {
  const [route, setRoute] = useState<Route>(() =>
    parseRoute(window.location.pathname, window.location.search, loadLastZone())
  );
  const [curatedItems, setCuratedItems] = useState<LinkItem[]>([]);
  const [extendedItems, setExtendedItems] = useState<LinkItem[]>([]);
  const [extendedLoaded, setExtendedLoaded] = useState(false);
  const [extendedLoading, setExtendedLoading] = useState(false);
  const [includeExtended, setIncludeExtended] = useState(false);
  const [overrides, setOverrides] = useState<OverridesFile | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 구역 탐색 필터 상태
  const [query, setQuery] = useState('');
  const [searchAllZones, setSearchAllZones] = useState(false);
  const [category, setCategory] = useState('all');
  const [kind, setKind] = useState<LinkKind | 'all'>('all');
  const [pricing, setPricing] = useState<PricingTier | 'all'>('all');
  const [noSignupOnly, setNoSignupOnly] = useState(false);
  const [commercialOnly, setCommercialOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('recommended');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  // 북마크(localStorage) & 보안 원칙 모달
  const [savedList, setSavedList] = useState<string[]>(() => loadSavedIds());
  const [arenaCount, setArenaCount] = useState<number | null>(null);
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const autoIncludeExtendedForSearch =
    route.view === 'zone' &&
    route.zone === 'builder' &&
    query.trim().length >= 2 &&
    extendedLoaded;
  const effectiveIncludeExtended = includeExtended || autoIncludeExtendedForSearch;

  const items = useMemo(() => {
    const base = effectiveIncludeExtended ? [...curatedItems, ...extendedItems] : curatedItems;
    return applyOverrides(base, overrides);
  }, [curatedItems, extendedItems, effectiveIncludeExtended, overrides]);

  const allKnownItems = useMemo(() => {
    const base = extendedLoaded ? [...curatedItems, ...extendedItems] : curatedItems;
    return applyOverrides(base, overrides);
  }, [curatedItems, extendedItems, extendedLoaded, overrides]);

  const savedSet = useMemo(() => new Set(savedList), [savedList]);
  const itemMap = useMemo(() => new Map(allKnownItems.map((it) => [it.id, it])), [allKnownItems]);
  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  const loadExtendedApis = async () => {
    if (extendedLoaded || extendedLoading) return;
    setExtendedLoading(true);
    try {
      const res = await fetch('/data/extended-apis.json');
      if (res.ok) {
        const data = (await res.json()) as ExtendedCatalogFile;
        setExtendedItems(data.items ?? []);
        setExtendedLoaded(true);
      }
    } finally {
      setExtendedLoading(false);
    }
  };

  const toggleIncludeExtended = async () => {
    if (!includeExtended && !extendedLoaded) {
      await loadExtendedApis();
    }
    setIncludeExtended((v) => !v);
    setVisibleLimit(PAGE_SIZE);
  };

  const navigate = (next: Route) => {
    const path = routeToPath(next);
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState(null, '', path);
    }
    if (next.view === 'zone') {
      persistLastZone(next.zone);
      setCategory('all');
      setKind('all');
      setSearchAllZones(false);
      setVisibleLimit(PAGE_SIZE);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname, window.location.search, loadLastZone()));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // 상세 페이지·북마크에 ext-* ID가 있거나 빌더·개발에서 2글자 이상 검색 시 확장 카탈로그 자동 지연 로드
  useEffect(() => {
    const needsExtForRoute = route.view === 'item' && route.id.startsWith('ext-');
    const needsExtForSaved =
      route.view === 'saved' &&
      (savedList.some((id) => id.startsWith('ext-')) ||
        Boolean(route.sharedKitParam?.includes('ext-')));
    const needsExtForBuilderSearch =
      route.view === 'zone' && route.zone === 'builder' && query.trim().length >= 2;
    if (
      (needsExtForRoute || needsExtForSaved || needsExtForBuilderSearch) &&
      !extendedLoaded &&
      !extendedLoading
    ) {
      void loadExtendedApis();
    }
  }, [route, savedList, query, extendedLoaded, extendedLoading]);

  // '/' 단축키로 검색창 즉시 포커스
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
        }
      }
      if (e.key === 'Escape' && showSecurityModal) {
        setShowSecurityModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSecurityModal]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [lifeRes, builderRes, recipeRes, ovRes] = await Promise.all([
          fetch('/data/curated-life.json'),
          fetch('/data/curated-builder.json'),
          fetch('/data/recipes.json'),
          fetch('/data/overrides.json').catch(() => null),
        ]);
        if (!lifeRes.ok || !builderRes.ok || !recipeRes.ok) {
          throw new Error('데이터 파일을 불러오지 못했습니다.');
        }
        const [lifeData, builderData, recipeData] = (await Promise.all([
          lifeRes.json(),
          builderRes.json(),
          recipeRes.json(),
        ])) as [CatalogFile, CatalogFile, RecipesFile];
        const ovData = ovRes && ovRes.ok ? ((await ovRes.json()) as OverridesFile) : null;
        if (!active) return;
        setCuratedItems([...lifeData.items, ...builderData.items]);
        setOverrides(ovData);
        setRecipes(recipeData.recipes);
        fetch('/api/arena/items?period=week')
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { totalApproved?: number } | null) => {
            if (active && typeof d?.totalApproved === 'number') {
              setArenaCount(d.totalApproved);
            }
          })
          .catch(() => {});
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : '알 수 없는 오류');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  // 라우트별 페이지 제목 갱신
  useEffect(() => {
    if (route.view === 'zone') {
      document.title = `${ZONES[route.zone].label} · ${SITE_META.name}`;
    } else if (route.view === 'arena') {
      document.title = `사이트 랭킹 아레나 · ${SITE_META.name}`;
    } else if (route.view === 'saved') {
      document.title = `북마크 · ${SITE_META.name}`;
    } else if (route.view === 'item') {
      const it = itemMap.get(route.id);
      document.title = it ? `${it.name} · ${SITE_META.name}` : SITE_META.name;
    } else if (route.view === 'recipe') {
      const rc = recipeMap.get(route.id);
      document.title = rc ? `${rc.title} · ${SITE_META.name}` : SITE_META.name;
    }
  }, [route, itemMap, recipeMap]);

  const toggleSave = (id: string) => {
    setSavedList((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      persistSavedIds(next);
      return next;
    });
  };

  const saveAll = (ids: string[]) => {
    setSavedList((prev) => {
      const next = Array.from(new Set([...ids, ...prev]));
      persistSavedIds(next);
      return next;
    });
  };

  const clearSaved = () => {
    if (!window.confirm('저장된 북마크를 모두 비울까요?')) return;
    setSavedList([]);
    persistSavedIds([]);
  };

  const activeZone: ZoneId = route.view === 'zone' ? route.zone : loadLastZone();
  const zoneMeta = ZONES[activeZone];

  const zoneCounts = useMemo(
    () => ({
      life: items.filter((it) => it.zone === 'life' || it.crossZone).length,
      builder: items.filter((it) => it.zone === 'builder' || it.crossZone).length,
    }),
    [items]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (route.view !== 'zone') return counts;
    for (const it of items) {
      if (it.zone !== route.zone && !it.crossZone) continue;
      counts[it.category] = (counts[it.category] ?? 0) + 1;
    }
    return counts;
  }, [items, route]);

  const filteredItems = useMemo(() => {
    if (route.view !== 'zone') return [];
    return filterItems(items, {
      zone: route.zone,
      searchAllZones,
      query,
      category,
      kind,
      pricing,
      noSignupOnly,
      commercialOnly,
      sortBy,
    });
  }, [
    items,
    route,
    searchAllZones,
    query,
    category,
    kind,
    pricing,
    noSignupOnly,
    commercialOnly,
    sortBy,
  ]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit]
  );

  const zoneRecipes = useMemo(() => {
    if (route.view !== 'zone') return [];
    return recipes.filter((r) => r.zone === route.zone);
  }, [recipes, route]);

  const hasActiveFilter =
    Boolean(query.trim()) ||
    category !== 'all' ||
    kind !== 'all' ||
    pricing !== 'all' ||
    noSignupOnly ||
    commercialOnly;

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setKind('all');
    setPricing('all');
    setNoSignupOnly(false);
    setCommercialOnly(false);
    setSearchAllZones(false);
    setSortBy('recommended');
    setVisibleLimit(PAGE_SIZE);
  };

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <button
            type="button"
            className="brand"
            onClick={() => navigate({ view: 'zone', zone: activeZone })}
          >
            <span className="brand-mark">
              <LogoMark />
            </span>
            <span>{SITE_META.name}</span>
            <span className="brand-sub">midas-box.com</span>
          </button>

          <nav className="zone-nav" aria-label="구역 전환">
            <button
              type="button"
              className={`zone-tab ${route.view === 'zone' && route.zone === 'life' ? 'active' : ''}`}
              data-zone="life"
              onClick={() => navigate({ view: 'zone', zone: 'life' })}
            >
              <span>생활·공공</span>
              <span className="tab-count">{zoneCounts.life}</span>
            </button>
            <button
              type="button"
              className={`zone-tab ${
                route.view === 'zone' && route.zone === 'builder' ? 'active' : ''
              }`}
              data-zone="builder"
              onClick={() => navigate({ view: 'zone', zone: 'builder' })}
            >
              <span>빌더·개발</span>
              <span className="tab-count">{zoneCounts.builder}</span>
            </button>
            <button
              type="button"
              className={`zone-tab ${route.view === 'arena' ? 'active' : ''}`}
              data-zone="arena"
              onClick={() => navigate({ view: 'arena', highlightId: null })}
            >
              <span>사이트 랭킹 아레나</span>
              {arenaCount !== null && <span className="tab-count">{arenaCount}</span>}
            </button>
            <button
              type="button"
              className={`zone-tab ${route.view === 'saved' ? 'active' : ''}`}
              data-zone="saved"
              onClick={() => navigate({ view: 'saved', sharedKitParam: null })}
            >
              <span>북마크</span>
              <span className="tab-count">{savedList.length}</span>
            </button>
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setShowSecurityModal(true)}
            >
              <ShieldCheckIcon />
              <span>보안 원칙</span>
            </button>
            <a
              href={`${SITE_META.repoUrl}/issues/new?title=${encodeURIComponent(
                '[링크 추천] '
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ghost-btn"
            >
              링크 제안
            </a>
          </div>
        </div>
      </header>

      <main>
        {loading && (
          <div className="container main-content">
            <div className="empty-state">검증된 공식 링크 목록을 불러오는 중입니다...</div>
          </div>
        )}

        {!loading && error && (
          <div className="container main-content">
            <div className="empty-state">
              <h3>데이터를 불러오지 못했습니다</h3>
              <p>{error}</p>
            </div>
          </div>
        )}

        {!loading && !error && route.view === 'zone' && (
          <>
            <section className="zone-hero">
              <div className="container">
                <div className="hero-top">
                  <div className="hero-copy">
                    <div className={`hero-eyebrow ${route.zone}`}>
                      <ShieldCheckIcon />
                      <span>
                        {zoneMeta.label} 구역 · 공식 도메인 검증 링크 수록
                      </span>
                    </div>
                    <h1 className="hero-title">{zoneMeta.headline}</h1>
                    <p className="hero-desc">{zoneMeta.description}</p>
                  </div>

                  <div className="hero-trust-box">
                    <ShieldCheckIcon />
                    <div>
                      <strong>
                        {route.zone === 'builder'
                          ? 'API 엔드포인트·키 비표기 원칙'
                          : '피싱·유사 사칭 사이트 차단'}
                      </strong>
                      <span>
                        {route.zone === 'builder'
                          ? '모든 API는 공식 발급·신청 페이지로만 안전하게 다이렉트 이동합니다.'
                          : '정부·공공기관(*.go.kr, *.or.kr)과 검증된 무료 도구만 직접 연결합니다.'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="search-bar-wrap">
                  <div className="search-row">
                    <div className="search-input-box">
                      <SearchIcon className="search-icon" />
                      <input
                        ref={searchInputRef}
                        id="hub-search-input"
                        type="search"
                        className="search-input"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setVisibleLimit(PAGE_SIZE);
                        }}
                        placeholder={`${zoneMeta.searchPlaceholder} (단축키 /, 초성 검색 지원)`}
                        aria-label="링크 검색"
                      />
                      {query && (
                        <button
                          type="button"
                          className="search-clear"
                          onClick={() => setQuery('')}
                        >
                          지우기
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      className="scope-toggle"
                      aria-pressed={searchAllZones}
                      onClick={() => {
                        setSearchAllZones((v) => !v);
                        setCategory('all');
                        setVisibleLimit(PAGE_SIZE);
                      }}
                    >
                      <span>{searchAllZones ? '전체 구역 검색 중' : `${zoneMeta.label}만 검색`}</span>
                    </button>

                    {route.zone === 'builder' && (
                      <button
                        type="button"
                        className="scope-toggle"
                        aria-pressed={effectiveIncludeExtended}
                        disabled={extendedLoading}
                        onClick={() => void toggleIncludeExtended()}
                      >
                        <span>
                          {extendedLoading
                            ? '확장 API 불러오는 중...'
                            : includeExtended
                              ? `해외 확장 API 포함됨 (+${extendedItems.length})`
                              : autoIncludeExtendedForSearch
                                ? `검색 시 해외 API 자동 포함 (+${extendedItems.length})`
                                : `해외 확장 API (+${extendedLoaded ? extendedItems.length : 742}) 포함`}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="filter-strip">
                    <div className="category-pills" role="group" aria-label="카테고리 필터">
                      <button
                        type="button"
                        className={`pill ${category === 'all' ? `active ${route.zone}` : ''}`}
                        onClick={() => {
                          setCategory('all');
                          setVisibleLimit(PAGE_SIZE);
                        }}
                      >
                        전체 ({zoneCounts[route.zone]})
                      </button>
                      {!searchAllZones &&
                        zoneMeta.categories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            className={`pill ${category === cat ? `active ${route.zone}` : ''}`}
                            onClick={() => {
                              setCategory(cat);
                              setVisibleLimit(PAGE_SIZE);
                            }}
                          >
                            {cat} ({categoryCounts[cat] ?? 0})
                          </button>
                        ))}
                    </div>

                    <div className="quick-filters" role="group" aria-label="조건 필터">
                      {route.zone === 'builder' && (
                        <button
                          type="button"
                          className="check-chip"
                          aria-pressed={kind === 'api-apply'}
                          onClick={() =>
                            setKind((prev) => (prev === 'api-apply' ? 'all' : 'api-apply'))
                          }
                        >
                          API 공식 신청만
                        </button>
                      )}
                      <button
                        type="button"
                        className="check-chip"
                        aria-pressed={pricing === 'free'}
                        onClick={() => setPricing((prev) => (prev === 'free' ? 'all' : 'free'))}
                      >
                        완전 무료
                      </button>
                      <button
                        type="button"
                        className="check-chip"
                        aria-pressed={noSignupOnly}
                        onClick={() => setNoSignupOnly((v) => !v)}
                      >
                        무가입
                      </button>
                      <button
                        type="button"
                        className="check-chip"
                        aria-pressed={commercialOnly}
                        onClick={() => setCommercialOnly((v) => !v)}
                      >
                        상업 이용 가능
                      </button>
                      <select
                        aria-label="정렬 기준"
                        className="sort-select"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortMode)}
                      >
                        <option value="recommended">추천순</option>
                        <option value="free-first">무료·무가입 우선</option>
                        <option value="name">이름순</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <div className="container main-content">
              {!hasActiveFilter && !searchAllZones && !includeExtended && zoneRecipes.length > 0 && (
                <section className="recipe-section">
                  <div className="section-header">
                    <h2 className="section-title">목적별 공식 링크 조합 레시피</h2>
                    <span className="section-meta">
                      순서대로 열어 바로 해결하는 {zoneRecipes.length}개 묶음
                    </span>
                  </div>
                  <div className="recipe-grid">
                    {zoneRecipes.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="recipe-card"
                        onClick={() => navigate({ view: 'recipe', id: r.id })}
                      >
                        <div>
                          <div className="recipe-badge-row">
                            <span
                              className={`badge ${
                                r.zone === 'builder'
                                  ? 'badge-kind-builder'
                                  : 'badge-kind-life'
                              }`}
                            >
                              {r.steps.length}단계 묶음
                            </span>
                            <span style={{ color: 'var(--ink-soft)' }}>{r.audience}</span>
                          </div>
                          <h3 style={{ marginTop: 8 }}>{r.title}</h3>
                          <p style={{ marginTop: 4 }}>{r.subtitle}</p>
                        </div>
                        <div className="recipe-footer">
                          <span>공식 링크 한 번에 열기</span>
                          <span>자세히 →</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {route.zone === 'builder' && (
                <div className="ext-portal-strip">
                  <div>
                    <strong>더 많은 국내 공공 OpenAPI(1.2만 건+)를 찾으시나요?</strong>
                    <span>
                      {' '}
                      공공데이터포털 공식 검색 페이지로 바로 이동해 키워드로 검색·신청할 수
                      있습니다.
                    </span>
                  </div>
                  <a
                    href={
                      query.trim()
                        ? `https://www.data.go.kr/tcs/dss/selectDataSetList.do?dType=API&keyword=${encodeURIComponent(
                            query.trim()
                          )}`
                        : 'https://www.data.go.kr/tcs/dss/selectDataSetList.do?dType=API'
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="secondary-btn"
                  >
                    <span>
                      {query.trim()
                        ? `공공데이터포털에서 "${query.trim()}" API 검색`
                        : '공공데이터포털 OpenAPI 전체 검색'}
                    </span>
                    <ExternalIcon />
                  </a>
                </div>
              )}

              <section>
                <div className="section-header">
                  <h2 className="section-title">
                    {searchAllZones
                      ? '전체 구역 검색 결과'
                      : category === 'all'
                        ? `${zoneMeta.label} 구분별 게시판`
                        : `${category} 전체 보기`}
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="section-meta">
                      총 {filteredItems.length}건
                      {category !== 'all' && filteredItems.length > visibleItems.length
                        ? ` (${visibleItems.length}건 표시 중)`
                        : ''}
                    </span>
                    {category !== 'all' && (
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => {
                          setCategory('all');
                          setVisibleLimit(PAGE_SIZE);
                        }}
                      >
                        ← 전체 게시판
                      </button>
                    )}
                    {hasActiveFilter && (
                      <button type="button" className="ghost-btn" onClick={resetFilters}>
                        필터 초기화
                      </button>
                    )}
                  </div>
                </div>

                {filteredItems.length === 0 ? (
                  <div className="empty-state">
                    <h3>조건에 맞는 공식 링크가 없습니다</h3>
                    <p>
                      검색어를 줄이거나{' '}
                      {!searchAllZones ? '“전체 구역 검색”으로 넓혀서' : '필터를 초기화해서'} 다시
                      찾아보세요.
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                      {route.zone === 'builder' && !effectiveIncludeExtended && (
                        <button
                          type="button"
                          className="primary-link-btn builder"
                          style={{ flex: '0 0 auto' }}
                          onClick={() => void toggleIncludeExtended()}
                        >
                          해외 확장 API (+{extendedLoaded ? extendedItems.length : 742}) 포함해 찾기
                        </button>
                      )}
                      {!searchAllZones && (
                        <button
                          type="button"
                          className="primary-link-btn"
                          style={{ flex: '0 0 auto' }}
                          onClick={() => {
                            setSearchAllZones(true);
                            setCategory('all');
                          }}
                        >
                          전체 구역에서 검색
                        </button>
                      )}
                      <button type="button" className="secondary-btn" onClick={resetFilters}>
                        필터 초기화
                      </button>
                    </div>
                  </div>
                ) : category === 'all' && !searchAllZones && !includeExtended && !query.trim() ? (
                  <CategoryBoardGrid
                    zone={route.zone}
                    categories={zoneMeta.categories}
                    items={filteredItems}
                    savedIds={savedSet}
                    rowsPerBoard={6}
                    onSelectCategory={(cat) => {
                      setCategory(cat);
                      setVisibleLimit(PAGE_SIZE);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onOpenDetail={(id) => navigate({ view: 'item', id })}
                    onToggleSave={toggleSave}
                  />
                ) : (
                  <>
                    <div className="card-grid">
                      {visibleItems.map((item) => (
                        <LinkCard
                          key={item.id}
                          item={item}
                          saved={savedSet.has(item.id)}
                          onToggleSave={toggleSave}
                          onOpenDetail={(id) => navigate({ view: 'item', id })}
                        />
                      ))}
                    </div>
                    {filteredItems.length > visibleItems.length && (
                      <div style={{ textAlign: 'center', marginTop: 24 }}>
                        <button
                          type="button"
                          className="secondary-btn"
                          style={{ padding: '0 22px', height: 42 }}
                          onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                        >
                          더 보기 ({filteredItems.length - visibleItems.length}건 남음)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </section>
            </div>
          </>
        )}

        {!loading && !error && route.view === 'item' && (() => {
          const item = itemMap.get(route.id);
          if (!item && extendedLoading) {
            return (
              <div className="container main-content">
                <div className="empty-state">확장 API 상세 정보를 불러오는 중입니다...</div>
              </div>
            );
          }
          if (!item) {
            return (
              <div className="container main-content">
                <div className="empty-state">
                  <h3>해당 링크를 찾을 수 없습니다</h3>
                  <button
                    type="button"
                    className="primary-link-btn"
                    style={{ flex: '0 0 auto', marginTop: 14 }}
                    onClick={() => navigate({ view: 'zone', zone: activeZone })}
                  >
                    목록으로 돌아가기
                  </button>
                </div>
              </div>
            );
          }
          return (
            <DetailView
              item={item}
              allItems={allKnownItems}
              recipes={recipes}
              savedIds={savedSet}
              onToggleSave={toggleSave}
              onBackToZone={(zone) => navigate({ view: 'zone', zone })}
              onOpenDetail={(id) => navigate({ view: 'item', id })}
              onOpenRecipe={(id) => navigate({ view: 'recipe', id })}
            />
          );
        })()}

        {!loading && !error && route.view === 'recipe' && (() => {
          const recipe = recipeMap.get(route.id);
          if (!recipe) {
            return (
              <div className="container main-content">
                <div className="empty-state">
                  <h3>해당 레시피를 찾을 수 없습니다</h3>
                  <button
                    type="button"
                    className="primary-link-btn"
                    style={{ flex: '0 0 auto', marginTop: 14 }}
                    onClick={() => navigate({ view: 'zone', zone: activeZone })}
                  >
                    목록으로 돌아가기
                  </button>
                </div>
              </div>
            );
          }
          return (
            <RecipeView
              recipe={recipe}
              itemMap={itemMap}
              savedIds={savedSet}
              onToggleSave={toggleSave}
              onSaveAll={saveAll}
              onBackToZone={(zone) => navigate({ view: 'zone', zone })}
              onOpenDetail={(id) => navigate({ view: 'item', id })}
            />
          );
        })()}

        {route.view === 'arena' && (
          <ArenaView
            highlightId={route.highlightId}
            onTotalChange={setArenaCount}
          />
        )}

        {!loading && !error && route.view === 'saved' && (
          <SavedView
            allItems={allKnownItems}
            savedIds={savedSet}
            sharedKitParam={route.sharedKitParam}
            onToggleSave={toggleSave}
            onImportKit={saveAll}
            onClearSaved={clearSaved}
            onOpenDetail={(id) => navigate({ view: 'item', id })}
            onGoZone={(zone) => navigate({ view: 'zone', zone })}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <strong style={{ color: 'var(--ink)' }}>
              {SITE_META.name} ({SITE_META.domain})
            </strong>
            <div style={{ marginTop: 4 }}>
              참고용 공식 링크 안내 서비스입니다. 모든 API 항목은 보안상 공식 발급·신청 페이지로만
              연결하며, 요금·정책의 최종 기준은 각 공식 사이트를 따릅니다.
            </div>
          </div>
          <div className="footer-links">
            <a href="/life" onClick={(e) => { e.preventDefault(); navigate({ view: 'zone', zone: 'life' }); }}>
              생활·공공
            </a>
            <a href="/builder" onClick={(e) => { e.preventDefault(); navigate({ view: 'zone', zone: 'builder' }); }}>
              빌더·개발
            </a>
            <a href="/arena" onClick={(e) => { e.preventDefault(); navigate({ view: 'arena', highlightId: null }); }}>
              사이트 랭킹 아레나
            </a>
            <a href="/saved" onClick={(e) => { e.preventDefault(); navigate({ view: 'saved', sharedKitParam: null }); }}>
              북마크
            </a>
            <a href="/admin.html">운영 현황</a>
            <a href={SITE_META.repoUrl} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
          </div>
        </div>
      </footer>

      {showSecurityModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="security-modal-title"
          onClick={() => setShowSecurityModal(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 id="security-modal-title">링크허브 보안·신뢰 운영 원칙</h2>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-muted)' }}>
              사칭 사이트와 API 키 유출 위험을 원천 차단하기 위해 아래 4가지 원칙을 자동 검사로
              강제합니다.
            </p>
            <ul className="modal-list">
              <li>
                <strong>API 자체 비표기·공식 신청 다이렉트 연결:</strong> 호출 엔드포인트,
                파라미터, 샘플 키를 표기하거나 프록시 중계하지 않으며 오직 공식 신청·문서
                페이지로만 연결합니다.
              </li>
              <li>
                <strong>HTTPS 및 공식 도메인 검증:</strong> 정부·공공기관(<code>*.go.kr</code>,{' '}
                <code>*.or.kr</code>)과 공식 개발자 포털 도메인 화이트리스트를 대조합니다.
              </li>
              <li>
                <strong>주간 링크 생존·변조 점검:</strong> 404 폐쇄나 낯선 외부 도메인으로의
                리다이렉트 변조를 주기적으로 자동 탐지합니다.
              </li>
              <li>
                <strong>개인정보 무수집:</strong> 북마크는 브라우저{' '}
                <code>localStorage</code>에만 저장되며 서버로 전송하지 않습니다.
              </li>
            </ul>
            <button
              type="button"
              className="primary-link-btn"
              style={{ width: '100%' }}
              onClick={() => setShowSecurityModal(false)}
            >
              확인했습니다
            </button>
          </div>
        </div>
      )}
    </>
  );
}
