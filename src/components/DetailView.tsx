import {
  APPROVAL_LABEL,
  COMMERCIAL_LABEL,
  KIND_LABEL,
  PRICING_LABEL,
  SITE_META,
  ZONES,
} from '../config/taxonomy';
import { getRecipesForItem, getRelatedItems } from '../lib/catalog';
import { isSafeOutboundUrl } from '../lib/security';
import type { LinkItem, Recipe, ZoneId } from '../types';
import { ArrowLeftIcon, BookmarkIcon, ExternalIcon, ShieldCheckIcon } from './Icons';
import { LinkCard } from './LinkCard';

interface DetailViewProps {
  item: LinkItem;
  allItems: LinkItem[];
  recipes: Recipe[];
  savedIds: Set<string>;
  onToggleSave: (id: string) => void;
  onBackToZone: (zone: ZoneId) => void;
  onOpenDetail: (id: string) => void;
  onOpenRecipe: (id: string) => void;
}

export function DetailView({
  item,
  allItems,
  recipes,
  savedIds,
  onToggleSave,
  onBackToZone,
  onOpenDetail,
  onOpenRecipe,
}: DetailViewProps) {
  const connectedRecipes = getRecipesForItem(item.id, recipes);
  const related = getRelatedItems(item, allItems, 4);
  const reportUrl = `${SITE_META.repoUrl}/issues/new?title=${encodeURIComponent(
    `[링크 제보] ${item.name} (${item.id})`
  )}&body=${encodeURIComponent(
    `- 항목 ID: ${item.id}\n- 현재 링크: ${item.targetUrl}\n- 변경·오류 내용:\n`
  )}`;

  return (
    <div className="container main-content">
      <div className="subpage-wrap">
        <button
          type="button"
          className="back-btn"
          onClick={() => onBackToZone(item.zone)}
        >
          <ArrowLeftIcon />
          <span>{ZONES[item.zone].label} 목록으로</span>
        </button>

        <section className="detail-panel">
          <div className="card-badges-top">
            <span
              className={`badge ${
                item.zone === 'builder' ? 'badge-kind-builder' : 'badge-kind-life'
              }`}
            >
              {ZONES[item.zone].label} · {KIND_LABEL[item.kind]}
            </span>
            <span className="badge badge-neutral">{item.category}</span>
            {item.domainVerified && (
              <span className="badge badge-verified">
                <ShieldCheckIcon />
                공식 도메인 확인됨 ({item.officialDomain})
              </span>
            )}
          </div>

          <h1 className="detail-title">{item.name}</h1>
          <div className="card-provider" style={{ marginBottom: 12 }}>
            <span>제공처: {item.provider}</span>
            {item.nameEn && (
              <>
                <span>·</span>
                <span>{item.nameEn}</span>
              </>
            )}
            <span>·</span>
            <span>확인일: {item.verifiedAt}</span>
          </div>

          <p className="detail-summary">{item.summary}</p>

          {item.kind === 'api-apply' && (
            <div className="security-callout">
              <strong>보안 안내 — 공식 신청 페이지 다이렉트 연결</strong>
              링크허브는 보안상 API 호출 엔드포인트, 파라미터, 인증키를 직접 표기하거나 중계하지
              않습니다. 아래 버튼을 눌러 공식 제공처({item.officialDomain})에서 안전하게 인증키를
              발급받고 최신 문서를 확인하세요.
            </div>
          )}

          <div className="detail-cta-row">
            {isSafeOutboundUrl(item.targetUrl) && (
              <a
                href={item.targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`primary-link-btn ${item.zone}`}
              >
                <span>
                  {item.kind === 'api-apply'
                    ? '공식 사이트에서 API 신청하기'
                    : '공식 사이트 바로가기'}
                </span>
                <ExternalIcon />
              </a>
            )}
            {item.docsUrl && isSafeOutboundUrl(item.docsUrl) && (
              <a
                href={item.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="secondary-btn"
              >
                <span>공식 문서·콘솔</span>
                <ExternalIcon />
              </a>
            )}
            {item.pricingUrl && isSafeOutboundUrl(item.pricingUrl) && (
              <a
                href={item.pricingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="secondary-btn"
              >
                <span>공식 요금·약관</span>
                <ExternalIcon />
              </a>
            )}
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onToggleSave(item.id)}
            >
              <BookmarkIcon filled={savedIds.has(item.id)} />
              <span>{savedIds.has(item.id) ? '작업대에 저장됨' : '내 작업대에 담기'}</span>
            </button>
          </div>

          <div className="spec-grid">
            <div className="spec-box">
              <div className="spec-label">요금 · 무료 범위</div>
              <div className="spec-value">{PRICING_LABEL[item.pricing.tier]}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                {item.pricing.freeNote}
              </div>
            </div>
            <div className="spec-box">
              <div className="spec-label">가입 · 발급 방식</div>
              <div className="spec-value">
                {item.access.signupRequired ? '로그인·가입 필요' : '무가입 바로 이용'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                {APPROVAL_LABEL[item.access.approvalType]}
                {item.access.localOnly ? ' · 서버 업로드 없는 브라우저 로컬 처리' : ''}
              </div>
            </div>
            <div className="spec-box">
              <div className="spec-label">상업·출처 이용 조건</div>
              <div className="spec-value">{COMMERCIAL_LABEL[item.pricing.commercialUse]}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                최종 정책은 공식 사이트 약관을 따릅니다.
              </div>
            </div>
            <div className="spec-box">
              <div className="spec-label">공식 도메인 · 권역</div>
              <div className="spec-value">{item.officialDomain}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4 }}>
                {item.region === 'KR' ? '대한민국 공식 서비스' : '글로벌 서비스'} · ID `{item.id}`
              </div>
            </div>
          </div>

          <div className="tag-list">
            {item.tags.map((tag) => (
              <span key={tag} className="tag-chip">
                #{tag}
              </span>
            ))}
          </div>

          <div
            style={{
              marginTop: 22,
              paddingTop: 16,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              fontSize: '0.82rem',
              color: 'var(--ink-soft)',
            }}
          >
            <span>참고용 안내: 요금·정책·주소가 바뀌었을 수 있으니 공식 사이트를 최종 확인하세요.</span>
            <a
              href={reportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="ghost-btn"
            >
              깨진 링크 · 정보 수정 제보
            </a>
          </div>
        </section>

        {connectedRecipes.length > 0 && (
          <section style={{ marginTop: 28 }}>
            <div className="section-header">
              <h2 className="section-title">이 링크가 포함된 활용 조합 레시피</h2>
            </div>
            <div className="recipe-grid">
              {connectedRecipes.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="recipe-card"
                  onClick={() => onOpenRecipe(r.id)}
                >
                  <div>
                    <div className="recipe-badge-row">
                      <span
                        className={`badge ${
                          r.zone === 'builder' ? 'badge-kind-builder' : 'badge-kind-life'
                        }`}
                      >
                        레시피 · {r.steps.length}단계
                      </span>
                      <span style={{ color: 'var(--ink-soft)' }}>{r.audience}</span>
                    </div>
                    <h3 style={{ marginTop: 8 }}>{r.title}</h3>
                    <p style={{ marginTop: 4 }}>{r.subtitle}</p>
                  </div>
                  <div className="recipe-footer">
                    <span>순서대로 공식 링크 열기</span>
                    <span>자세히 →</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {related.length > 0 && (
          <section style={{ marginTop: 28 }}>
            <div className="section-header">
              <h2 className="section-title">함께 확인하면 좋은 공식 링크</h2>
            </div>
            <div className="card-grid">
              {related.map((rel) => (
                <LinkCard
                  key={rel.id}
                  item={rel}
                  saved={savedIds.has(rel.id)}
                  onToggleSave={onToggleSave}
                  onOpenDetail={onOpenDetail}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
