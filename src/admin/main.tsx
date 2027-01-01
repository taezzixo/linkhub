import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SITE_META } from '../config/taxonomy';
import type { ArenaAdminItem, CatalogFile, LinkItem, RunLogFile } from '../types';
import '../styles/app.css';

const ARENA_CATEGORIES = [
  '대시보드·데이터',
  '웹 도구·유틸',
  'AI·웹 서비스',
  '티스토리·블로그',
  '재미·콘텐츠',
];

const TOKEN_STORAGE_KEY = 'linkhub:admin-token';

interface BannedDomainRow {
  domain: string;
  reason: string;
  bannedAt: string;
}

interface AdminOverview {
  counts: { approved: number; flagged: number; banned: number };
  items: ArenaAdminItem[];
  bannedDomains: BannedDomainRow[];
}

function AdminApp() {
  const [log, setLog] = useState<RunLogFile | null>(null);
  const [items, setItems] = useState<LinkItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  // 아레나 관리자 콘솔 상태
  const [tokenInput, setTokenInput] = useState('');
  const [adminToken, setAdminToken] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [statusFilter, setStatusFilter] = useState<'all' | 'flagged' | 'approved' | 'banned'>('all');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [arenaError, setArenaError] = useState<string | null>(null);
  const [arenaMsg, setArenaMsg] = useState<string | null>(null);
  const [loadingArena, setLoadingArena] = useState(false);

  // 수동 도메인 차단 입력
  const [banDomainInput, setBanDomainInput] = useState('');
  const [banDomainReason, setBanDomainReason] = useState('불법·도박·유해 도메인 차단');

  useEffect(() => {
    Promise.all([
      fetch('/data/run-log.json').then((r) => r.json() as Promise<RunLogFile>),
      fetch('/data/curated-life.json').then((r) => r.json() as Promise<CatalogFile>),
      fetch('/data/curated-builder.json').then((r) => r.json() as Promise<CatalogFile>),
    ])
      .then(([runLog, life, builder]) => {
        setLog(runLog);
        setItems([...life.items, ...builder.items]);
      })
      .catch((err) => setError(err instanceof Error ? err.message : '로딩 실패'));
  }, []);

  const loadArenaOverview = useCallback(
    async (tok: string, status: string) => {
      if (!tok) return;
      setLoadingArena(true);
      setArenaError(null);
      try {
        const res = await fetch(
          `/api/admin/arena/overview?status=${encodeURIComponent(status)}`,
          { headers: { authorization: `Bearer ${tok}` } }
        );
        const data = (await res.json()) as AdminOverview & { error?: string };
        if (!res.ok) {
          if (res.status === 401) {
            setAdminToken('');
            window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
          }
          setArenaError(data.error || '관리자 인증에 실패했습니다.');
          setOverview(null);
          return;
        }
        setOverview(data);
      } catch {
        setArenaError('아레나 관리 API에 연결하지 못했습니다.');
      } finally {
        setLoadingArena(false);
      }
    },
    []
  );

  useEffect(() => {
    if (adminToken) {
      void loadArenaOverview(adminToken, statusFilter);
    }
  }, [adminToken, statusFilter, loadArenaOverview]);

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, cleaned);
    setAdminToken(cleaned);
    setTokenInput('');
  };

  const handleLogout = () => {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setAdminToken('');
    setOverview(null);
  };

  const runItemAction = async (
    id: string,
    payload: {
      action: 'ban' | 'approve' | 'delete' | 'recategorize';
      reason?: string;
      banDomain?: boolean;
      category?: string;
    }
  ) => {
    setArenaMsg(null);
    const res = await fetch(`/api/admin/arena/items/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setArenaError(data.error || '처리에 실패했습니다.');
      return;
    }
    setArenaMsg(`항목(${id})에 "${payload.action}" 조치가 완료되었습니다.`);
    void loadArenaOverview(adminToken, statusFilter);
  };

  const handleAddBannedDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banDomainInput.trim()) return;
    const res = await fetch('/api/admin/arena/banned-domains', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ domain: banDomainInput, reason: banDomainReason }),
    });
    const data = (await res.json()) as { error?: string; domain?: string };
    if (!res.ok) {
      setArenaError(data.error || '도메인 차단에 실패했습니다.');
      return;
    }
    setBanDomainInput('');
    setArenaMsg(`도메인 "${data.domain}"을 영구 차단 목록에 추가했습니다.`);
    void loadArenaOverview(adminToken, statusFilter);
  };

  const handleUnbanDomain = async (domain: string) => {
    const res = await fetch(
      `/api/admin/arena/banned-domains/${encodeURIComponent(domain)}`,
      {
        method: 'DELETE',
        headers: { authorization: `Bearer ${adminToken}` },
      }
    );
    if (res.ok) {
      setArenaMsg(`도메인 "${domain}" 차단을 해제했습니다.`);
      void loadArenaOverview(adminToken, statusFilter);
    }
  };

  const flaggedLinks = items.filter(
    (it) => it.health.status === 'warn' || it.health.status === 'dead'
  );
  const unverified = items.filter((it) => !it.domainVerified);

  return (
    <div className="container main-content">
      <div className="subpage-wrap">
        <div className="section-header" style={{ marginBottom: 20 }}>
          <div>
            <h1 className="detail-title" style={{ marginTop: 0 }}>
              링크허브 운영 현황 &amp; 아레나 관리 콘솔
            </h1>
            <p className="hero-desc">
              도감 수집 현황을 확인하고, <strong>사이트 랭킹 아레나</strong>의 신고 접수·불법
              사이트를 1클릭 영구 밴(도메인 차단) 처리할 수 있습니다.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a href="/arena" className="secondary-btn">
              아레나로 이동
            </a>
            <a href="/life" className="secondary-btn">
              서비스 메인
            </a>
            <a
              href={`${SITE_META.repoUrl}/edit/main/public/data/overrides.json`}
              target="_blank"
              rel="noopener noreferrer"
              className="primary-link-btn"
              style={{ flex: '0 0 auto' }}
            >
              overrides.json 편집
            </a>
          </div>
        </div>

        {/* 아레나 신고·밴 관리 섹션 */}
        <section className="detail-panel" style={{ marginBottom: 24 }}>
          <div className="section-header" style={{ marginBottom: 14 }}>
            <h2 className="section-title">사이트 랭킹 아레나 · 신고 검토 &amp; 도메인 영구 밴</h2>
            {adminToken && (
              <button type="button" className="ghost-btn" onClick={handleLogout}>
                관리자 잠금
              </button>
            )}
          </div>

          {!adminToken ? (
            <form
              onSubmit={handleAdminLogin}
              style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
            >
              <input
                type="password"
                className="form-input"
                style={{ flex: '1 1 260px' }}
                placeholder="Cloudflare Worker ADMIN_TOKEN 입력"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                required
              />
              <button
                type="submit"
                className="primary-link-btn arena"
                style={{ flex: '0 0 auto' }}
              >
                관리자 콘솔 열기
              </button>
            </form>
          ) : (
            <>
              {arenaMsg && (
                <div className="banner-box" style={{ marginBottom: 14 }}>
                  <span>{arenaMsg}</span>
                </div>
              )}
              {arenaError && (
                <div
                  className="badge badge-dead"
                  style={{ display: 'block', padding: '10px 12px', marginBottom: 14 }}
                >
                  {arenaError}
                </div>
              )}

              {overview && (
                <>
                  <div className="spec-grid" style={{ marginBottom: 16 }}>
                    <div className="spec-box">
                      <div className="spec-label">정상 노출 (approved)</div>
                      <div className="spec-value">{overview.counts.approved}건</div>
                    </div>
                    <div className="spec-box">
                      <div className="spec-label">신고 자동 격리 (flagged)</div>
                      <div className="spec-value" style={{ color: 'var(--warn)' }}>
                        {overview.counts.flagged}건
                      </div>
                    </div>
                    <div className="spec-box">
                      <div className="spec-label">영구 밴 (banned)</div>
                      <div className="spec-value" style={{ color: 'var(--dead)' }}>
                        {overview.counts.banned}건
                      </div>
                    </div>
                    <div className="spec-box">
                      <div className="spec-label">영구 차단 도메인</div>
                      <div className="spec-value">{overview.bannedDomains.length}개</div>
                    </div>
                  </div>

                  <div className="category-pills" style={{ marginBottom: 16 }}>
                    {(
                      [
                        ['all', '전체'],
                        ['flagged', `신고 격리 (${overview.counts.flagged})`],
                        ['approved', `정상 노출 (${overview.counts.approved})`],
                        ['banned', `영구 밴 (${overview.counts.banned})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className={`pill ${statusFilter === key ? 'active arena' : ''}`}
                        onClick={() => setStatusFilter(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {loadingArena ? (
                    <p className="hero-desc">불러오는 중...</p>
                  ) : overview.items.length === 0 ? (
                    <p className="hero-desc">해당 상태의 등록 사이트가 없습니다.</p>
                  ) : (
                    <div className="recipe-step-list" style={{ marginBottom: 24 }}>
                      {overview.items.map((it) => (
                        <div key={it.id} className="recipe-step-item" style={{ alignItems: 'flex-start' }}>
                          <div style={{ flex: '1 1 300px' }}>
                            <div className="card-badges-top" style={{ marginBottom: 6 }}>
                              <span
                                className={`badge ${
                                  it.status === 'banned'
                                    ? 'badge-dead'
                                    : it.status === 'flagged'
                                      ? 'badge-warn'
                                      : 'badge-verified'
                                }`}
                              >
                                {it.status}
                              </span>
                              <span className="badge badge-neutral">{it.category}</span>
                              <span className="domain-mono">{it.domain}</span>
                              <span className="badge badge-neutral">추천 {it.upvoteCount}</span>
                              {it.reportCount > 0 && (
                                <span className="badge badge-dead">신고 {it.reportCount}건</span>
                              )}
                            </div>
                            <strong>{it.title}</strong>
                            <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)', marginTop: 2 }}>
                              {it.summary} (by {it.makerName})
                            </div>
                            {it.banReason && (
                              <div style={{ fontSize: '0.78rem', color: 'var(--dead)', marginTop: 4 }}>
                                밴 사유: {it.banReason}
                              </div>
                            )}
                            {it.reports.length > 0 && (
                              <div style={{ fontSize: '0.78rem', color: 'var(--warn)', marginTop: 6 }}>
                                신고 내역:{' '}
                                {it.reports
                                  .map((r) => `${r.reason}${r.detail ? `(${r.detail})` : ''}`)
                                  .join(' · ')}
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                            <select
                              className="sort-select"
                              value={it.category}
                              onChange={(e) =>
                                void runItemAction(it.id, {
                                  action: 'recategorize',
                                  category: e.target.value,
                                })
                              }
                            >
                              {ARENA_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>

                            {it.status !== 'approved' && (
                              <button
                                type="button"
                                className="secondary-btn"
                                style={{ height: 32, fontSize: '0.78rem' }}
                                onClick={() => void runItemAction(it.id, { action: 'approve' })}
                              >
                                정상 복구
                              </button>
                            )}

                            {it.status !== 'banned' && (
                              <button
                                type="button"
                                className="primary-link-btn"
                                style={{
                                  flex: '0 0 auto',
                                  height: 32,
                                  fontSize: '0.78rem',
                                  background: 'var(--dead)',
                                }}
                                onClick={() => {
                                  const reason =
                                    window.prompt(
                                      `[${it.domain}] 영구 밴 사유를 입력하세요 (도메인 재등록도 함께 차단됩니다):`,
                                      it.reports[0]?.reason || '불법·유해·스팸 정책 위반'
                                    ) ?? '';
                                  if (!reason.trim()) return;
                                  void runItemAction(it.id, {
                                    action: 'ban',
                                    reason: reason.trim(),
                                    banDomain: true,
                                  });
                                }}
                              >
                                영구 밴 + 도메인 차단
                              </button>
                            )}

                            <button
                              type="button"
                              className="ghost-btn"
                              onClick={() => {
                                if (window.confirm(`"${it.title}" 항목을 완전히 삭제할까요?`)) {
                                  void runItemAction(it.id, { action: 'delete' });
                                }
                              }}
                            >
                              삭제
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 영구 차단 도메인 관리 */}
                  <div style={{ paddingTop: 18, borderTop: '1px solid var(--border)' }}>
                    <h3 className="section-title" style={{ marginBottom: 10 }}>
                      영구 차단 도메인 목록 ({overview.bannedDomains.length}개)
                    </h3>
                    <form
                      onSubmit={(e) => void handleAddBannedDomain(e)}
                      style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}
                    >
                      <input
                        type="text"
                        className="form-input"
                        style={{ flex: '1 1 200px' }}
                        placeholder="차단할 도메인 (예: bad-casino.xyz 또는 spam.tistory.com)"
                        value={banDomainInput}
                        onChange={(e) => setBanDomainInput(e.target.value)}
                      />
                      <input
                        type="text"
                        className="form-input"
                        style={{ flex: '1 1 200px' }}
                        placeholder="차단 사유"
                        value={banDomainReason}
                        onChange={(e) => setBanDomainReason(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="primary-link-btn"
                        style={{ flex: '0 0 auto', background: 'var(--dead)' }}
                      >
                        도메인 차단 추가
                      </button>
                    </form>

                    {overview.bannedDomains.length === 0 ? (
                      <p className="hero-desc">현재 차단된 도메인이 없습니다.</p>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {overview.bannedDomains.map((d) => (
                          <span
                            key={d.domain}
                            className="badge badge-dead"
                            style={{ padding: '6px 10px', gap: 8 }}
                          >
                            <span>
                              {d.domain} ({d.reason})
                            </span>
                            <button
                              type="button"
                              style={{
                                border: 0,
                                background: 'transparent',
                                color: 'inherit',
                                fontWeight: 800,
                                padding: 0,
                              }}
                              onClick={() => void handleUnbanDomain(d.domain)}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </section>

        {error && <div className="empty-state">{error}</div>}

        {log?.last && (
          <div className="spec-grid" style={{ marginBottom: 24 }}>
            <div className="spec-box">
              <div className="spec-label">최근 데이터 빌드</div>
              <div className="spec-value">
                {new Date(log.last.runAt).toLocaleString('ko-KR')}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', marginTop: 4 }}>
                소요 {log.last.durationMs}ms
              </div>
            </div>
            <div className="spec-box">
              <div className="spec-label">등록 링크 (생활 / 빌더)</div>
              <div className="spec-value">
                큐레이션 {log.last.lifeCount + log.last.builderCount}건 ({log.last.lifeCount} /{' '}
                {log.last.builderCount})
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', marginTop: 4 }}>
                해외 확장 API {log.last.extendedApiCount ?? 0}건 · 레시피 {log.last.recipeCount}건
              </div>
            </div>
            <div className="spec-box">
              <div className="spec-label">공식 도메인 검증률</div>
              <div className="spec-value">{log.last.verifiedDomainRatio}%</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', marginTop: 4 }}>
                미등록 도메인 {unverified.length}건
              </div>
            </div>
            <div className="spec-box">
              <div className="spec-label">링크 상태 점검 필요</div>
              <div className="spec-value">{flaggedLinks.length}건</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', marginTop: 4 }}>
                정상 {log.last.healthSummary?.ok ?? 0} · 대기{' '}
                {log.last.healthSummary?.unchecked ?? 0}
              </div>
            </div>
          </div>
        )}

        <section className="detail-panel">
          <h2 className="section-title" style={{ marginBottom: 12 }}>
            최근 실행 로그 ({log?.history.length ?? 0}건)
          </h2>
          <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
            {(log?.history ?? []).slice(0, 10).map((entry, idx) => (
              <div
                key={`${entry.runAt}-${idx}`}
                style={{
                  padding: '8px 0',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  {new Date(entry.runAt).toLocaleString('ko-KR')} · {entry.type}
                </span>
                <span>
                  생활 {entry.lifeCount} / 빌더 {entry.builderCount} / 검증{' '}
                  {entry.verifiedDomainRatio}% / 경고 {entry.warnings.length}건
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

createRoot(document.getElementById('admin-root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>
);
