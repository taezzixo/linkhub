import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { extractDomain, isSuspiciousRedirect } from './lib/security.mjs';

const OUT_DIR = resolve(process.cwd(), 'public/data');
const TIMEOUT_MS = 10000;
const CONCURRENCY = 6;

async function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(await readFile(path, 'utf8'));
}

async function probeUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': 'LinkHubHealthBot/0.1 (+https://linkhub.midas-box.com)' },
    });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'user-agent': 'LinkHubHealthBot/0.1 (+https://linkhub.midas-box.com)' },
      });
    }
    const finalUrl = res.url || url;
    const redirected = isSuspiciousRedirect(url, finalUrl);
    if (redirected) {
      return {
        status: 'warn',
        httpCode: res.status,
        redirectedDomain: extractDomain(finalUrl),
        note: '다른 도메인으로 리다이렉트 감지 (관리자 확인 필요)',
      };
    }
    if (res.status >= 200 && res.status < 400) {
      return { status: 'ok', httpCode: res.status };
    }
    if (res.status === 403 || res.status === 429) {
      return {
        status: 'warn',
        httpCode: res.status,
        note: '봇 차단 응답 (브라우저 직접 접속 확인 권장)',
      };
    }
    return {
      status: 'dead',
      httpCode: res.status,
      note: `HTTP ${res.status} 응답`,
    };
  } catch (err) {
    return {
      status: 'warn',
      note: err?.name === 'AbortError' ? '응답 시간 초과(10초)' : '네트워크 확인 필요',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const life = await readJson(resolve(OUT_DIR, 'curated-life.json'), { items: [] });
  const builder = await readJson(resolve(OUT_DIR, 'curated-builder.json'), { items: [] });
  const prevHealth = await readJson(resolve(OUT_DIR, 'health.json'), {});
  const items = [...life.items, ...builder.items];
  const nowIso = new Date().toISOString();

  const nextHealth = { ...prevHealth };
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      const item = items[idx];
      const result = await probeUrl(item.targetUrl);
      const prev = prevHealth[item.id];
      // 1회 실패만으로 dead 직행하지 않도록 2회 연속 실패 가드 적용
      const status =
        result.status === 'dead' && prev?.status !== 'dead' && prev?.status !== 'warn'
          ? 'warn'
          : result.status;
      nextHealth[item.id] = {
        ...result,
        status,
        checkedAt: nowIso,
      };
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  await writeFile(resolve(OUT_DIR, 'health.json'), JSON.stringify(nextHealth, null, 2) + '\n');
  console.log(`[check-links] ${items.length}건 점검 완료 → public/data/health.json 저장`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
