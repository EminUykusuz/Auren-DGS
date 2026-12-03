// Kurum ücret takibi: saf hesaplar (taksit, vade, yazıyla tutar) ve API (yetki, IDOR, makbuz no, iptal).
// Çalıştırma: cd server && DB_NAME=DgsTouch DB_PORT=0 node --test test/fees.test.js   (migration 017 gerekir)
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { addMonths, schedule, standing, moneyWords } from '../src/fees-lib.js';
import { app } from '../src/app.js';
import { query } from '../src/db.js';

test('addMonths: ay sonu taşması son güne çekilir', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(addMonths('2026-11-15', 3), '2027-02-15');
});
test('schedule: kuruş farkı son taksitte, toplam tutar korunur', () => {
  const s = schedule(1000, 3, '2026-09-01');
  assert.deepEqual(s.map(x => x.amount), [333.33, 333.33, 333.34]);
  assert.deepEqual(s.map(x => x.due), ['2026-09-01', '2026-10-01', '2026-11-01']);
  assert.equal(Math.round(s.reduce((a, x) => a + x.amount, 0) * 100), 100000);
});
test('standing: tahsilat en eski taksite gider; geciken ve sıradaki vade', () => {
  const st = standing({ total: 3000, installments: 3, firstDue: '2026-09-01', paid: 1500, today: '2026-10-15' });
  assert.deepEqual(st.schedule.map(x => x.status), ['paid', 'late', 'open']);
  assert.equal(st.overdue, 500); assert.equal(st.remaining, 1500); assert.equal(st.nextDue, '2026-11-01');
  const over = standing({ total: 100, installments: 1, firstDue: null, paid: 130, today: '2026-01-01' });
  assert.equal(over.remaining, 0); assert.equal(over.overpaid, 30);
});
test('moneyWords: yazıyla tutar', () => {
  assert.equal(moneyWords(1250.5), 'Bin İki Yüz Elli Türk Lirası Elli Kuruş');
  assert.equal(moneyWords(100), 'Yüz Türk Lirası');
  assert.equal(moneyWords(2000), 'İki Bin Türk Lirası');
  assert.equal(moneyWords(0.5), 'Elli Kuruş');
  assert.equal(moneyWords(1000000), 'Bir Milyon Türk Lirası');
});

let server, base; const sfx = (Date.now() + 71).toString(36);
class Client {
  constructor() { this.cookie = ''; }
  async call(method, path, body) {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie: this.cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.getSetCookie?.().find(c => c.startsWith('dgs_token')); if (sc) this.cookie = sc.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  }
}
const pw = 'Sahip1234x';
async function mk(name, role, inst, cls = null) {
  const [u] = await query(`INSERT INTO dbo.Users (Username, Email, PasswordHash, InstitutionId, Role, ClassId, FullName) OUTPUT INSERTED.Id VALUES (@u,@e,@h,@i,@r,@c,@f)`,
    { u: `${name}_${sfx}`.slice(0, 30), e: `${name}.${sfx}@test.local`, h: await bcrypt.hash(pw, 4), i: inst, r: role, c: cls, f: name });
  return { id: u.Id, username: `${name}_${sfx}`.slice(0, 30) };
}
test('ücret API: yetki, plan, tahsilat, makbuz, iptal, kurumlar arası yalıtım', async () => {
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}/api`;
  const [OWN, TEA, OTH] = [new Client(), new Client(), new Client()];
  const i1 = (await query(`INSERT INTO dbo.Institutions (Name, Slug) OUTPUT INSERTED.Id VALUES (@n,@s)`, { n: 'Ücret Kurum 1', s: `f1${sfx}`.slice(0, 40) }))[0].Id;
  const i2 = (await query(`INSERT INTO dbo.Institutions (Name, Slug) OUTPUT INSERTED.Id VALUES (@n,@s)`, { n: 'Ücret Kurum 2', s: `f2${sfx}`.slice(0, 40) }))[0].Id;
  try {
    const o = await mk('fown', 'owner', i1), t = await mk('ftea', 'teacher', i1), x = await mk('foth', 'owner', i2), s = await mk('fstu', 'student', i1), s2 = await mk('fstu2', 'student', i2);
    for (const [c, u] of [[OWN, o], [TEA, t], [OTH, x]]) assert.equal((await c.call('POST', '/auth/login', { identifier: u.username, password: pw })).status, 200);
    assert.equal((await TEA.call('GET', '/kurum/fees')).status, 404, 'öğretmen ücreti göremez');
    assert.equal((await OWN.call('PUT', `/kurum/fees/${s.id}`, { totalFee: 12000, installments: 4, firstDueDate: '2026-09-01', parentName: 'Veli Test', parentPhone: '0532 111 22 33' })).status, 200);
    assert.equal((await OWN.call('PUT', `/kurum/fees/${s.id}`, { totalFee: -1, installments: 4 })).status, 400);
    assert.equal((await OWN.call('PUT', `/kurum/fees/${s.id}`, { totalFee: 5, installments: 99 })).status, 400);
    assert.equal((await OTH.call('GET', `/kurum/fees/${s.id}`)).status, 404, 'başka kurum göremez');
    assert.equal((await OTH.call('PUT', `/kurum/fees/${s.id}`, { totalFee: 1, installments: 1 })).status, 404);
    assert.equal((await OTH.call('POST', `/kurum/fees/${s.id}/payments`, { amount: 10, paidAt: '2026-09-01' })).status, 404);
    assert.equal((await OWN.call('GET', `/kurum/fees/${s2.id}`)).status, 404, 'başka kurumun öğrencisi');
    const p1 = await OWN.call('POST', `/kurum/fees/${s.id}/payments`, { amount: 3000, paidAt: '2026-09-01', method: 'nakit' });
    const p2 = await OWN.call('POST', `/kurum/fees/${s.id}/payments`, { amount: 1500.5, paidAt: '2026-10-02', method: 'havale', note: 'Ekim taksiti' });
    assert.equal(p1.status, 201); assert.equal(p1.json.receiptNo, 1); assert.equal(p2.json.receiptNo, 2);
    assert.equal((await OWN.call('POST', `/kurum/fees/${s.id}/payments`, { amount: 0, paidAt: '2026-10-02' })).status, 400);
    const d = (await OWN.call('GET', `/kurum/fees/${s.id}`)).json;
    assert.equal(d.standing.paid, 4500.5); assert.equal(d.standing.remaining, 7499.5); assert.equal(d.payments.length, 2);
    const rc = (await OWN.call('GET', `/kurum/fees/payments/${p2.json.id}/receipt`)).json;
    assert.equal(rc.receiptNo, 2); assert.equal(rc.amountWords, 'Bin Beş Yüz Türk Lirası Elli Kuruş');
    assert.equal(rc.balance.paidToDate, 4500.5); assert.equal(rc.institution, 'Ücret Kurum 1');
    assert.equal((await OTH.call('GET', `/kurum/fees/payments/${p2.json.id}/receipt`)).status, 404);
    assert.equal((await OTH.call('POST', `/kurum/fees/payments/${p1.json.id}/void`, { reason: 'deneme' })).status, 404);
    assert.equal((await OWN.call('POST', `/kurum/fees/payments/${p1.json.id}/void`, { reason: 'Yanlış girildi' })).status, 200);
    assert.equal((await OWN.call('POST', `/kurum/fees/payments/${p1.json.id}/void`, { reason: 'tekrar' })).status, 409);
    assert.equal((await OWN.call('GET', `/kurum/fees/${s.id}`)).json.standing.paid, 1500.5, 'iptal edilen sayılmaz');
    const p3 = await OWN.call('POST', `/kurum/fees/${s.id}/payments`, { amount: 10, paidAt: '2026-10-03' });
    assert.equal(p3.json.receiptNo, 3, 'iptal edilen numara yeniden kullanılmaz');
    const rep = (await OWN.call('GET', '/kurum/fees/report?month=2026-10')).json;
    assert.equal(rep.total, 1500.5 + 10); assert.equal(rep.count, 2); assert.equal(rep.byMethod.havale, 1500.5);
    assert.ok(Array.isArray(rep.upcoming) && Array.isArray(rep.late));
    assert.equal((await OWN.call('GET', '/kurum/fees/report?month=bozuk')).status, 400);
    assert.equal((await TEA.call('GET', '/kurum/fees/report')).status, 404);
    const xl = await fetch(base + '/kurum/fees/export.xlsx', { headers: { cookie: OWN.cookie } });
    assert.equal(xl.status, 200); assert.match(xl.headers.get('content-type'), /spreadsheetml/); assert.equal((await xl.arrayBuffer()).byteLength > 500, true);
    assert.equal((await fetch(base + '/kurum/fees/export.xlsx', { headers: { cookie: TEA.cookie } })).status, 404);
    const list = (await OWN.call('GET', '/kurum/fees')).json;
    assert.equal(list.students.length, 1); assert.equal(list.students[0].parentName, 'Veli Test');
  } finally {
    await query(`DELETE FROM dbo.Users WHERE InstitutionId IN (${i1}, ${i2})`);
    await query(`DELETE FROM dbo.Institutions WHERE Id IN (${i1}, ${i2})`);
    server.close(); setTimeout(() => process.exit(0), 100);
  }
});
