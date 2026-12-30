import { useRef, useState } from 'react';
import { SITE_META } from '../config/taxonomy';
import { decodeKitParam, encodeKitParam } from '../lib/storage';
import type { LinkItem, ZoneId } from '../types';
import { LinkCard } from './LinkCard';

interface SavedViewProps {
  allItems: LinkItem[];
  savedIds: Set<string>;
  sharedKitParam: string | null;
  onToggleSave: (id: string) => void;
  onImportKit: (ids: string[]) => void;
  onClearSaved: () => void;
  onOpenDetail: (id: string) => void;
  onGoZone: (zone: ZoneId) => void;
}

export function SavedView({
  allItems,
  savedIds,
  sharedKitParam,
  onToggleSave,
  onImportKit,
  onClearSaved,
  onOpenDetail,
  onGoZone,
}: SavedViewProps) {
  const [zoneFilter, setZoneFilter] = useState<'all' | ZoneId>('all');
  const [copied, setCopied] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const itemMap = new Map(allItems.map((it) => [it.id, it]));
  const sharedIds = decodeKitParam(sharedKitParam).filter((id) => itemMap.has(id));
  const allSavedItems = Array.from(savedIds)
    .map((id) => itemMap.get(id))
    .filter((it): it is LinkItem => Boolean(it));
  const lifeSavedCount = allSavedItems.filter((it) => it.zone === 'life').length;
  const builderSavedCount = allSavedItems.filter((it) => it.zone === 'builder').length;
  const savedItems = allSavedItems.filter(
    (it) => zoneFilter === 'all' || it.zone === zoneFilter
  );

  const handleCopyShareUrl = async () => {
    const param = encodeKitParam(Array.from(savedIds));
    const url = `${SITE_META.url}/saved?kit=${encodeURIComponent(param)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      window.prompt('아래 링크를 복사해 공유하세요:', url);
    }
  };

  const handleExportJson = () => {
    const payload = {
      service: 'linkhub',
      exportedAt: new Date().toISOString(),
      ids: Array.from(savedIds),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `linkhub-bookmarks-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rawIds: unknown[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.ids)
          ? parsed.ids
          : [];
      const valid = rawIds.filter(
        (id): id is string => typeof id === 'string' && itemMap.has(id)
      );
      if (valid.length === 0) {
        setImportNotice('가져올 수 있는 유효한 북마크 ID가 없습니다.');
      } else {
        onImportKit(valid);
        setImportNotice(`백업 파일에서 북마크 ${valid.length}건을 불러왔습니다.`);
      }
    } catch {
      setImportNotice('JSON 파일 형식을 읽지 못했습니다.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <>
      <section className="zone-hero">
        <div className="container">
          <div className="hero-top">
            <div className="hero-copy">
              <div className="hero-eyebrow saved">북마크 · 브라우저 로컬 저장</div>
              <h1 className="hero-title">자주 쓰는 공식 링크와 API 신청 북마크</h1>
              <p className="hero-desc">
                회원가입 없이 이 브라우저(localStorage)에만 안전하게 저장됩니다. 서버로 전송되지
                않으며, 내 북마크 묶음을 URL 한 줄이나 JSON 파일로 공유·백업할 수 있습니다.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {savedIds.size > 0 && (
                <>
                  <button
                    type="button"
                    className="primary-link-btn"
                    style={{ flex: '0 0 auto' }}
                    onClick={handleCopyShareUrl}
                  >
                    {copied ? '공유 URL이 복사되었습니다!' : '북마크 공유 URL 복사'}
                  </button>
                  <button type="button" className="secondary-btn" onClick={handleExportJson}>
                    JSON 백업
                  </button>
                </>
              )}
              <button
                type="button"
                className="secondary-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                JSON 불러오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={handleImportFile}
              />
              {savedIds.size > 0 && (
                <button type="button" className="secondary-btn" onClick={onClearSaved}>
                  전체 비우기
                </button>
              )}
            </div>
          </div>

          <div className="category-pills">
            <button
              type="button"
              className={`pill ${zoneFilter === 'all' ? 'active' : ''}`}
              onClick={() => setZoneFilter('all')}
            >
              전체 ({allSavedItems.length})
            </button>
            <button
              type="button"
              className={`pill ${zoneFilter === 'life' ? 'active life' : ''}`}
              onClick={() => setZoneFilter('life')}
            >
              생활·공공 ({lifeSavedCount})
            </button>
            <button
              type="button"
              className={`pill ${zoneFilter === 'builder' ? 'active builder' : ''}`}
              onClick={() => setZoneFilter('builder')}
            >
              빌더·개발 ({builderSavedCount})
            </button>
          </div>
        </div>
      </section>

      <div className="container main-content">
        {importNotice && (
          <div className="banner-box">
            <span>{importNotice}</span>
            <button type="button" className="ghost-btn" onClick={() => setImportNotice(null)}>
              닫기
            </button>
          </div>
        )}

        {sharedIds.length > 0 && (
          <div className="banner-box">
            <div>
              <strong>공유받은 북마크 묶음 ({sharedIds.length}개)</strong>
              <div>아래 링크들을 내 북마크에 한 번에 추가할 수 있습니다.</div>
            </div>
            <button
              type="button"
              className="primary-link-btn"
              style={{ flex: '0 0 auto' }}
              onClick={() => onImportKit(sharedIds)}
            >
              내 북마크에 {sharedIds.length}개 가져오기
            </button>
          </div>
        )}

        {savedItems.length === 0 ? (
          <div className="empty-state">
            <h3>아직 저장된 북마크가 없습니다</h3>
            <p>
              각 카드 오른쪽 위 북마크 버튼을 누르면 자주 여는 공식 사이트와 API 신청 페이지를
              여기에 모아둘 수 있습니다.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 18 }}>
              <button
                type="button"
                className="primary-link-btn life"
                style={{ flex: '0 0 auto' }}
                onClick={() => onGoZone('life')}
              >
                생활·공공 둘러보기
              </button>
              <button
                type="button"
                className="primary-link-btn builder"
                style={{ flex: '0 0 auto' }}
                onClick={() => onGoZone('builder')}
              >
                빌더·개발 둘러보기
              </button>
            </div>
          </div>
        ) : (
          <div className="card-grid">
            {savedItems.map((item) => (
              <LinkCard
                key={item.id}
                item={item}
                saved={savedIds.has(item.id)}
                onToggleSave={onToggleSave}
                onOpenDetail={onOpenDetail}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
