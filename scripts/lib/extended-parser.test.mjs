import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePublicApiLists } from '../fetch-extended-apis.mjs';

test('해외 API 목록 파서가 비-HTTPS·엔드포인트 URL을 보안 차단하고 공식 포털만 추출한다', () => {
  const sampleMd = `
### Weather
| API | Description | Auth | HTTPS | CORS |
|---|---|---|---|---|
| [Safe Weather](https://weather-portal.example/docs) | Good portal | \`apiKey\` | Yes | Yes |
| [Plain HTTP](http://insecure.example/docs) | Bad HTTP | No | No | Yes |
| [Raw Endpoint](https://api.odcloud.kr/api/test/v1) | Blocked endpoint | No | Yes | Yes |
| [Duplicate](https://developers.kakao.com/) | Already curated | No | Yes | Yes |
`;
  const existing = new Set(['https://developers.kakao.com']);
  const { items, skippedSecurity } = parsePublicApiLists(sampleMd, existing);

  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'ext-safe-weather');
  assert.equal(items[0].tags.includes('날씨'), true);
  assert.equal(skippedSecurity, 2);
});
