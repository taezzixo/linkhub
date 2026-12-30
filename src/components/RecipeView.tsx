import { ZONES } from '../config/taxonomy';
import { isSafeOutboundUrl } from '../lib/security';
import type { LinkItem, Recipe, ZoneId } from '../types';
import { ArrowLeftIcon, BookmarkIcon, ExternalIcon, ShieldCheckIcon } from './Icons';

interface RecipeViewProps {
  recipe: Recipe;
  itemMap: Map<string, LinkItem>;
  savedIds: Set<string>;
  onToggleSave: (id: string) => void;
  onSaveAll: (ids: string[]) => void;
  onBackToZone: (zone: ZoneId) => void;
  onOpenDetail: (id: string) => void;
}

export function RecipeView({
  recipe,
  itemMap,
  savedIds,
  onToggleSave,
  onSaveAll,
  onBackToZone,
  onOpenDetail,
}: RecipeViewProps) {
  const stepIds = recipe.steps.map((s) => s.itemId);
  const allSaved = stepIds.every((id) => savedIds.has(id));

  return (
    <div className="container main-content">
      <div className="subpage-wrap">
        <button
          type="button"
          className="back-btn"
          onClick={() => onBackToZone(recipe.zone)}
        >
          <ArrowLeftIcon />
          <span>{ZONES[recipe.zone].label} 목록으로</span>
        </button>

        <section className="detail-panel">
          <div className="card-badges-top">
            <span
              className={`badge ${
                recipe.zone === 'builder' ? 'badge-kind-builder' : 'badge-kind-life'
              }`}
            >
              {ZONES[recipe.zone].label} 조합 레시피
            </span>
            <span className="badge badge-neutral">추천 대상: {recipe.audience}</span>
            <span className="badge badge-neutral">갱신: {recipe.updatedAt}</span>
          </div>

          <h1 className="detail-title">{recipe.title}</h1>
          <p className="detail-summary">{recipe.subtitle}</p>

          <div className="detail-cta-row">
            <button
              type="button"
              className={`primary-link-btn ${recipe.zone}`}
              onClick={() => onSaveAll(stepIds)}
            >
              <BookmarkIcon filled={allSaved} />
              <span>
                {allSaved
                  ? '모든 링크가 내 작업대에 담겨 있습니다'
                  : `이 조합 ${stepIds.length}개 모두 내 작업대에 담기`}
              </span>
            </button>
          </div>

          <div className="recipe-step-list">
            {recipe.steps.map((step, index) => {
              const item = itemMap.get(step.itemId);
              if (!item) return null;
              return (
                <div key={step.itemId} className="recipe-step-item">
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1 }}>
                    <div className="step-num">{index + 1}</div>
                    <div className="step-info">
                      <div className="step-role">{step.role}</div>
                      <button
                        type="button"
                        className="card-title-btn"
                        onClick={() => onOpenDetail(item.id)}
                      >
                        <h3 className="step-title">{item.name}</h3>
                      </button>
                      <div className="card-provider">
                        <span>{item.provider}</span>
                        <span>·</span>
                        <span className="domain-mono">{item.officialDomain}</span>
                        {item.domainVerified && (
                          <span className="badge badge-verified">
                            <ShieldCheckIcon />
                            공식
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className="bookmark-btn"
                      aria-pressed={savedIds.has(item.id)}
                      aria-label={`${item.name} 저장 전환`}
                      onClick={() => onToggleSave(item.id)}
                    >
                      <BookmarkIcon filled={savedIds.has(item.id)} />
                    </button>
                    {isSafeOutboundUrl(item.targetUrl) && (
                      <a
                        href={item.targetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`primary-link-btn ${item.zone}`}
                        style={{ flex: '0 0 auto' }}
                      >
                        <span>{item.kind === 'api-apply' ? '신청 바로가기' : '사이트 열기'}</span>
                        <ExternalIcon />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
