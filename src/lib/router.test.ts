import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routeToPath } from './router.ts';
import { decodeKitParam, encodeKitParam } from './storage.ts';

test('구역, 상세, 레시피, 북마크 경로를 정확히 파싱한다', () => {
  assert.deepEqual(parseRoute('/life', ''), { view: 'zone', zone: 'life' });
  assert.deepEqual(parseRoute('/builder/', ''), { view: 'zone', zone: 'builder' });
  assert.deepEqual(parseRoute('/arena', '?highlight=ar-seed-linkhub'), {
    view: 'arena',
    highlightId: 'ar-seed-linkhub',
  });
  assert.deepEqual(parseRoute('/r/dg-kma-vilage', ''), { view: 'item', id: 'dg-kma-vilage' });
  assert.deepEqual(parseRoute('/recipe/rc-life-move-check', ''), {
    view: 'recipe',
    id: 'rc-life-move-check',
  });
  assert.deepEqual(parseRoute('/saved', '?kit=lf-gov24,dg-kma-vilage'), {
    view: 'saved',
    sharedKitParam: 'lf-gov24,dg-kma-vilage',
  });
  assert.equal(routeToPath({ view: 'item', id: 'lf-gov24' }), '/r/lf-gov24');
});

test('공유 URL kit 파라미터는 안전한 ID 형식만 허용한다', () => {
  const encoded = encodeKitParam(['lf-gov24', 'bad/id', 'dg-kma', 'lf-gov24']);
  assert.equal(encoded, 'lf-gov24,dg-kma');
  assert.deepEqual(decodeKitParam('lf-gov24,<script>,dg-kma'), ['lf-gov24', 'dg-kma']);
});
