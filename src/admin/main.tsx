import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SITE_META } from '../config/taxonomy';
import type { CatalogFile, LinkItem, RunLogFile } from '../types';
import '../styles/app.css';

function AdminApp() {
  const [log, setLog] = useState<RunLogFile | null>(null);
  const [items, setItems] = useState<LinkItem[]>([]);
  const [error, setError] = useState<string | null>(null);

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

  const flagged = items.filter((it) => it.health.status === 'warn' || it.health.status === 'dead');
  const unverified = items.filter((it) => !it.domainVerified);

  return (
    <div className="container main-content">
      <div className="subpage-wrap">
        <div className="section-header" style={{ marginBottom: 20 }}>
          <div>
            <h1 className="detail-title" style={{ marginTop: 0 }}>
              링크허브 운영 현황 (읽기 전용)
            </h1>
            <p className="hero-desc">
              별도 관리자 서버 없이 JSON 빌드 이력과 링크 점검 상태를 확인합니다. 수정은 GitHub에서{' '}
              <code>public/data/overrides.json</code> 또는 <code>data/seed-*.json</code>을 편집해
              커밋하세요.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <a href="/life" className="secondary-btn">
              서비스로 돌아가기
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
              <div className="spec-value">{flagged.length}건</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', marginTop: 4 }}>
                정상 {log.last.healthSummary?.ok ?? 0} · 대기{' '}
                {log.last.healthSummary?.unchecked ?? 0}
              </div>
            </div>
          </div>
        )}

        <section className="detail-panel" style={{ marginBottom: 20 }}>
          <h2 className="section-title" style={{ marginBottom: 12 }}>
            점검 필요 / 접속 불가 링크 ({flagged.length}건)
          </h2>
          {flagged.length === 0 ? (
            <p className="hero-desc">현재 이상이 감지된 링크가 없습니다.</p>
          ) : (
            <div className="recipe-step-list">
              {flagged.map((it) => (
                <div key={it.id} className="recipe-step-item">
                  <div>
                    <strong>
                      {it.name} ({it.id})
                    </strong>
                    <div className="card-provider">
                      <span className="domain-mono">{it.officialDomain}</span>
                      <span>{it.health.note}</span>
                    </div>
                  </div>
                  <span className={`badge ${it.health.status === 'dead' ? 'badge-dead' : 'badge-warn'}`}>
                    {it.health.status} {it.health.httpCode ?? ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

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
