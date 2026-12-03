// SAT: net kuralı (yanlış götürmez), bölümler, müfredat ve uçtan uca deneme kaydı. DB'ye karşı çalışır (migration 016 gerekir).
// Çalıştırma: cd server && DB_NAME=DgsTouch DB_PORT=0 node --test test/sat.test.js
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { net, sectionNets } from '../src/calc.js';
import { EXAM_TYPES, PARTS, WRONG_DIV, TOPIC_KEYS, partOf, publicConfig } from '../src/exams.js';
import { app } from '../src/app.js';
import { query } from '../src/db.js';

test('SAT net: yanlış puan götürmez', () => {
  assert.equal(net(40, 10, WRONG_DIV.SAT), 40);
  assert.equal(net(0, 54, WRONG_DIV.SAT), 0);
  assert.equal(WRONG_DIV.DGS, 4); assert.equal(WRONG_DIV.LGS, 3);                       // diğerleri değişmedi
  assert.equal(net(30, 4), 29);
});
test('SAT: iki bölüm (Reading & Writing 54, Math 44), her bölümün müfredatı var', () => {
  assert.ok(EXAM_TYPES.includes('SAT'));
  const def = partOf('SAT', 'SAT');
  assert.deepEqual(def.sections.map(s => [s.key, s.max]), [['reading', 54], ['math', 44]]);
  for (const s of def.sections) { assert.ok(TOPIC_KEYS.SAT.SAT[s.key].size > 0, s.key + ' müfredatsız'); assert.ok(s.key.length <= 10, 'SectionKey VARCHAR(10)'); }
  for (const set of Object.values(TOPIC_KEYS.SAT.SAT)) for (const v of set) assert.ok(v.length <= 60, 'TopicKey VARCHAR(60)');
  assert.ok(publicConfig().types.some(t => t.id === 'SAT'));
  assert.deepEqual(Object.keys(PARTS.SAT), ['SAT']);
});
test('SAT bölüm netleri ve toplam', () => {
  const def = partOf('SAT', 'SAT');
  const r = sectionNets(def.sections, { reading: { correct: 40, wrong: 10 }, math: { correct: 30, wrong: 8 } }, WRONG_DIV.SAT);
  assert.equal(r.nets.reading, 40); assert.equal(r.nets.math, 30); assert.equal(r.totalNet, 70);
});

// Uçtan uca: SAT hesabı aç, deneme kaydet (DB kısıtları SAT'ı kabul ediyor mu), başka sınav türü karışmıyor mu
let server, base; const sfx = (Date.now() + 53).toString(36);
class Client {
  constructor() { this.cookie = ''; }
  async call(method, path, body) {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie: this.cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.getSetCookie?.().find(c => c.startsWith('dgs_token')); if (sc) this.cookie = sc.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  }
}
test('SAT hesabı: kayıt, deneme, çalışma oturumu', async () => {
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}/api`;
  const u = `sat_${sfx}`.slice(0, 30), C = new Client();
  try {
    const reg = await C.call('POST', '/auth/register', { username: u, email: `${u}@test.local`, password: 'Sat12345xx', examTrack: 'SAT' });
    assert.equal(reg.status, 201); assert.equal(reg.json.user.examMode, 'SAT');
    const ex = await C.call('POST', '/exams', { examType: 'SAT', part: 'SAT', examName: 'SAT Deneme 1', examDate: new Date().toISOString().slice(0, 10), results: { reading: { correct: 40, wrong: 10 }, math: { correct: 30, wrong: 8 } }, errors: [] });
    assert.equal(ex.status, 201, JSON.stringify(ex.json));
    const list = await C.call('GET', '/exams?examType=SAT&part=SAT');
    assert.equal(list.status, 200); assert.equal(list.json.exams.length, 1); assert.equal(Number(list.json.exams[0].totalNet ?? list.json.exams[0].TotalNet), 70);
    const ses = await C.call('POST', '/sessions', { examType: 'SAT', part: 'SAT', subjectKey: 'math', topicKey: 'linear-eq-one', durationMinutes: 30, questionsSolved: 20, correctCount: 15, wrongCount: 5, studyDate: new Date().toISOString().slice(0, 10) });
    assert.equal(ses.status, 201, JSON.stringify(ses.json));
    assert.equal((await C.call('POST', '/exams', { examType: 'DGS', part: 'DGS', examName: 'x', examDate: new Date().toISOString().slice(0, 10), results: {}, errors: [] })).status, 400);   // SAT hesabı DGS verisi yazamaz
    assert.equal((await C.call('PUT', '/profile/track', { examTrack: 'LGS' })).status, 403);                                                                                    // LGS kilidi bozulmadı
  } finally {
    await query(`DELETE FROM dbo.Users WHERE Username=@u`, { u });
    server.close(); setTimeout(() => process.exit(0), 100);
  }
});
