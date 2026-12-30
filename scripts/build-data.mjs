import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateLinkUrl } from './lib/security.mjs';

const ROOT = process.cwd();
const DATA_DIR = resolve(ROOT, 'data');
const OUT_DIR = resolve(ROOT, 'public/data');

async function readJson(filePath, fallback = null) {
  if (!existsSync(filePath)) return fallback;
  return JSON.parse(await readFile(filePath, 'utf8'));
}

function assertNotEmpty(label, count, prevCount) {
  if (count === 0 && (prevCount ?? 0) >= 5) {
    throw new Error(`${label}: 0건 가드 발동 (직전 ${prevCount}건) — 직전 데이터를 유지합니다.`);
  }
}

function normalizeItems(rawItems, zone, healthMap, warnings) {
  const seenIds = new Set();
  const seenUrls = new Set();
  const normalized = [];

  for (const item of rawItems) {
    if (!item.id || seenIds.has(item.id)) {
      throw new Error(`중복되거나 비어 있는 ID 발견: ${item.id}`);
    }
    seenIds.add(item.id);

    const check = validateLinkUrl(item.targetUrl, { kind: item.kind });
    if (!check.ok) {
      throw new Error(`[보안 검증 실패] ${item.id} (${item.name}): ${check.reason}`);
    }

    if (item.docsUrl) {
      const docsCheck = validateLinkUrl(item.docsUrl, { kind: 'builder-tool' });
      if (!docsCheck.ok) {
        throw new Error(`[보안 검증 실패] ${item.id} docsUrl: ${docsCheck.reason}`);
      }
    }

    if (item.pricingUrl) {
      const priceCheck = validateLinkUrl(item.pricingUrl, { kind: 'builder-tool' });
      if (!priceCheck.ok) {
        throw new Error(`[보안 검증 실패] ${item.id} pricingUrl: ${priceCheck.reason}`);
      }
    }

    const urlKey = item.targetUrl.replace(/\/$/, '').toLowerCase();
    if (seenUrls.has(urlKey)) {
      warnings.push(`중복 URL 감지(${zone}): ${item.id} → ${item.targetUrl}`);
    }
    seenUrls.add(urlKey);

    if (!check.domainVerified) {
      warnings.push(`공식 도메인 미등록(${zone}): ${item.id} (${check.domain})`);
    }

    const health = healthMap?.[item.id] ?? {
      status: 'unchecked',
      note: '주간 자동 점검 대기 중',
    };

    normalized.push({
      ...item,
      zone,
      officialDomain: check.domain,
      domainVerified: check.domainVerified,
      health,
    });
  }

  return normalized;
}

async function main() {
  const startedAt = Date.now();
  await mkdir(OUT_DIR, { recursive: true });

  const prevRunLog = (await readJson(resolve(OUT_DIR, 'run-log.json'))) ?? {
    last: null,
    history: [],
  };
  const healthMap = (await readJson(resolve(OUT_DIR, 'health.json'))) ?? {};

  const rawLife = await readJson(resolve(DATA_DIR, 'seed-life.json'), []);
  const rawBuilder = await readJson(resolve(DATA_DIR, 'seed-builder.json'), []);
  const rawRecipes = await readJson(resolve(DATA_DIR, 'recipes.json'), []);

  assertNotEmpty('seed-life', rawLife.length, prevRunLog.last?.lifeCount);
  assertNotEmpty('seed-builder', rawBuilder.length, prevRunLog.last?.builderCount);

  const warnings = [];
  const lifeItems = normalizeItems(rawLife, 'life', healthMap, warnings);
  const builderItems = normalizeItems(rawBuilder, 'builder', healthMap, warnings);

  const allIds = new Set([...lifeItems, ...builderItems].map((it) => it.id));
  for (const recipe of rawRecipes) {
    for (const step of recipe.steps) {
      if (!allIds.has(step.itemId)) {
        throw new Error(`레시피 ${recipe.id}가 존재하지 않는 항목 ID(${step.itemId})를 참조합니다.`);
      }
    }
  }

  const nowIso = new Date().toISOString();

  await writeFile(
    resolve(OUT_DIR, 'curated-life.json'),
    JSON.stringify({ generatedAt: nowIso, zone: 'life', count: lifeItems.length, items: lifeItems }, null, 2) + '\n'
  );

  await writeFile(
    resolve(OUT_DIR, 'curated-builder.json'),
    JSON.stringify(
      { generatedAt: nowIso, zone: 'builder', count: builderItems.length, items: builderItems },
      null,
      2
    ) + '\n'
  );

  await writeFile(
    resolve(OUT_DIR, 'recipes.json'),
    JSON.stringify({ generatedAt: nowIso, count: rawRecipes.length, recipes: rawRecipes }, null, 2) + '\n'
  );

  const allItems = [...lifeItems, ...builderItems];
  const verifiedCount = allItems.filter((it) => it.domainVerified).length;
  const healthSummary = { ok: 0, warn: 0, dead: 0, unchecked: 0 };
  for (const it of allItems) {
    healthSummary[it.health.status] = (healthSummary[it.health.status] ?? 0) + 1;
  }

  const extData = await readJson(resolve(OUT_DIR, 'extended-apis.json'), null);
  const extendedApiCount = extData?.count ?? 0;

  const entry = {
    runAt: nowIso,
    type: 'build-data',
    durationMs: Date.now() - startedAt,
    lifeCount: lifeItems.length,
    builderCount: builderItems.length,
    extendedApiCount,
    recipeCount: rawRecipes.length,
    verifiedDomainRatio: allItems.length ? Math.round((verifiedCount / allItems.length) * 1000) / 10 : 0,
    healthSummary,
    warnings,
  };

  const nextLog = {
    last: entry,
    history: [entry, ...(prevRunLog.history ?? [])].slice(0, 30),
  };

  await writeFile(resolve(OUT_DIR, 'run-log.json'), JSON.stringify(nextLog, null, 2) + '\n');

  console.log(
    `[build-data] 완료: 생활·공공 ${lifeItems.length}건, 빌더·개발 ${builderItems.length}건, 확장 API ${extendedApiCount}건, 레시피 ${rawRecipes.length}건 (공식 도메인 검증 ${entry.verifiedDomainRatio}%)`
  );
  if (warnings.length) {
    console.warn('[build-data] 경고:', warnings);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
