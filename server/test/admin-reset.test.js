// Platform yöneticisi: kurumdaki kişinin şifresini sıfırlama. DB'ye karşı çalışır.
// Çalıştırma: cd server && DB_NAME=DgsTouch DB_PORT=0 node --test test/admin-reset.test.js
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { app } from '../src/app.js';
import { query } from '../src/db.js';

let server, base;
const sfx = (Date.now() + 41).toString(36);
class Client {
  constructor() { this.cookie = ''; }
  async call(method, path, body) {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie: this.cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.getSetCookie?.().find(c => c.startsWith('dgs_token'));
    if (sc) this.cookie = sc.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  }
}
const [ADM, OWN, STU] = [new Client(), new Client(), new Client()];
let inst, ids = {}, names = {}; const pw = 'Sahip1234x';

async function mkUser(name, role, instId, isAdmin = 0) {
  const h = await bcrypt.hash(pw, 4); const username = `${name}_${sfx}`.slice(0, 30);
  const [u] = await query(`INSERT INTO dbo.Users (Username, Email, PasswordHash, InstitutionId, Role, FullName, IsAdmin) OUTPUT INSERTED.Id VALUES (@u,@e,@h,@i,@r,@f,@a)`,
    { u: username, e: `${name}.${sfx}@test.local`, h, i: instId, r: role, f: 'Ad ' + name, a: isAdmin });
  ids[name] = u.Id; names[name] = username;
}

test.before(async () => {
  server = app.listen(0); base = `http://127.0.0.1:${server.address().port}/api`;
  inst = (await query(`INSERT INTO dbo.Institutions (Name, Slug) OUTPUT INSERTED.Id VALUES (@n,@s)`, { n: 'Sifirla Kurum', s: `r1${sfx}`.slice(0, 40) }))[0].Id;
  await mkUser('adm', 'student', null, 1); await mkUser('own', 'owner', inst); await mkUser('stu', 'student', inst); await mkUser('solo', 'student', null);
  for (const [c, k] of [[ADM, 'adm'], [OWN, 'own'], [STU, 'stu']]) assert.equal((await c.call('POST', '/auth/login', { identifier: names[k], password: pw })).status, 200);
});
test.after(async () => {
  await query(`DELETE FROM dbo.Users WHERE Email LIKE '%.${sfx}@test.local'`);
  await query(`DELETE FROM dbo.Institutions WHERE Id=${inst}`);
  server.close(); setTimeout(() => process.exit(0), 100);
});

test('şifre sıfırlama: yalnız platform yöneticisi; kurum yöneticisi/öğrenci erişemez', async () => {
  assert.equal((await OWN.call('POST', `/admin/users/${ids.stu}/reset-password`)).status, 404);
  assert.equal((await STU.call('POST', `/admin/users/${ids.own}/reset-password`)).status, 404);
  assert.equal((await new Client().call('POST', `/admin/users/${ids.stu}/reset-password`)).status, 401);
});

test('şifre sıfırlama: yeni şifre çalışır, eskisi geçmez, açık oturum düşer, ilk girişte değiştirme istenir', async () => {
  const r = await ADM.call('POST', `/admin/users/${ids.stu}/reset-password`);
  assert.equal(r.status, 200); assert.equal(r.json.username, names.stu); assert.ok(r.json.password.length >= 8);
  assert.equal((await STU.call('GET', '/auth/me')).status, 401);                                               // eski oturum düştü
  assert.notEqual((await new Client().call('POST', '/auth/login', { identifier: names.stu, password: pw })).status, 200);
  const ok = new Client(); assert.equal((await ok.call('POST', '/auth/login', { identifier: names.stu, password: r.json.password })).status, 200);
  const [u] = await query(`SELECT MustChangePassword FROM dbo.Users WHERE Id=@i`, { i: ids.stu }); assert.equal(!!u.MustChangePassword, true);
});

test('şifre sıfırlama: platform yöneticisi ve bireysel hesap reddedilir, olmayan kayıt 404', async () => {
  assert.equal((await ADM.call('POST', `/admin/users/${ids.adm}/reset-password`)).status, 400);
  assert.equal((await ADM.call('POST', `/admin/users/${ids.solo}/reset-password`)).status, 400);
  assert.equal((await ADM.call('POST', '/admin/users/999999999/reset-password')).status, 404);
});
