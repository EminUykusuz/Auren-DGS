// Optik okuyucu çekirdeği: karar kuralları ve fotoğraf kalite kontrolü (saf JS; DB gerekmez).
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, decideStudentNo, decideBooklet, assessPhoto, normalizeSize, MIN_BALLOONS } from '../../client/src/omr/reader.js';

test('decide: tek dolu, boş, çoklu, belirsiz', () => {
  assert.deepEqual(decide([2, 25, 1, 0, 3]), { s: 'dolu', pick: 'B' });
  assert.deepEqual(decide([1, 0, 2, 1, 0]), { s: 'boş', pick: '' });
  assert.deepEqual(decide([30, 28, 0, 0, 0]), { s: 'çoklu', pick: 'AB' });
  assert.equal(decide([9, 0, 0, 1, 0]).s, 'belirsiz');
  assert.deepEqual(decide([2, 25, 12, 0, 3]).s, 'belirsiz', 'dolu yanında zayıf ikinci iz öğretmene sorulur');
});
test('öğrenci no ve kitapçık kararları', () => {
  const cols = [0, 1, 2, 3, 4, 5].map(d => Array.from({ length: 10 }, (_, i) => (i === d ? 30 : 1)));
  assert.equal(decideStudentNo(cols).map(x => x.pick).join(''), '012345');
  assert.equal(decideBooklet([1, 1, 20, 0]).pick, 'C');
  assert.equal(decideBooklet([0, 0, 0, 0]).s, 'boş');
});
test('normalizeSize: uzun kenar hedefe iner, oran korunur', () => {
  const r = normalizeSize({ w: 4000, h: 3000, gray: new Uint8Array(4000 * 3000).fill(128) }, 2000);
  assert.equal(r.w, 2000); assert.equal(r.h, 1500); assert.equal(r.gray[100], 128);
});
test('assessPhoto: boş/karanlık/eksik fotoğraf uyarı verir, yeterli balon varsa temiz', () => {
  const flat = (v, w = 1500, h = 1200) => ({ w, h, gray: new Uint8Array(w * h).fill(v) });
  const none = assessPhoto(flat(120), []);
  assert.equal(none.level, 'error'); assert.ok(none.warnings.some(x => /balon/.test(x)));
  assert.ok(assessPhoto(flat(30), new Array(MIN_BALLOONS)).warnings.some(x => /karanlık/.test(x)));
  assert.ok(assessPhoto(flat(250), new Array(MIN_BALLOONS)).warnings.some(x => /parlak/.test(x)));
  assert.ok(assessPhoto(flat(120, 600, 500), new Array(MIN_BALLOONS)).warnings.some(x => /Çözünürlük/.test(x)));
  const img = flat(0); for (let i = 0; i < img.gray.length; i++) img.gray[i] = i % 2 ? 60 : 200;   // yeterli kontrast
  const ok = assessPhoto(img, new Array(1500)); assert.equal(ok.level, 'ok'); assert.deepEqual(ok.warnings, []);
});
