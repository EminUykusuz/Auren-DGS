import fs from 'node:fs';
import { getPool, query } from './db.js';

const split = (s) => s.split(/^\s*GO\s*$/gim).map(x => x.trim()).filter(Boolean);
const schema = split(fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
// CREATE DATABASE master üzerinde; sonrası hedef veritabanında çalışır
const master = await getPool('master');
await query(schema[0], {}, master);
await master.close();
const p = await getPool();
for (const b of schema.slice(2)) await query(b, {}, p); // schema[1] = USE

// migrations/*.sql: dosya adı sırasıyla. Uygulananlar dbo.SchemaMigrations'a yazılır ve sonraki dağıtımlarda atlanır.
// İlk çalıştırmada tablo boştur: tüm dosyalar (hepsi idempotent) bir kez daha çalışır ve kaydedilir. Zorla yeniden çalıştırmak için: npm run migrate -- --all
await query(`IF OBJECT_ID(N'dbo.SchemaMigrations') IS NULL CREATE TABLE dbo.SchemaMigrations (Name NVARCHAR(100) NOT NULL PRIMARY KEY, AppliedAt DATETIME2 NOT NULL CONSTRAINT DF_SchemaMig_At DEFAULT SYSUTCDATETIME())`, {}, p);
const done = new Set(process.argv.includes('--all') ? [] : (await query(`SELECT Name FROM dbo.SchemaMigrations`, {}, p)).map(r => r.Name));
const dir = new URL('../migrations/', import.meta.url);
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort() : [];
let ran = 0;
for (const f of files) {
  if (done.has(f)) { console.log(`Migration atlandı (uygulanmış): ${f}`); continue; }
  const batches = split(fs.readFileSync(new URL(f, dir), 'utf8'));
  for (const b of batches) await query(b, {}, p);
  await query(`IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigrations WHERE Name=@n) INSERT INTO dbo.SchemaMigrations (Name) VALUES (@n)`, { n: f }, p);
  ran++; console.log(`Migration uygulandı: ${f} (${batches.length} batch)`);
}
console.log(`Şema uygulandı (${schema.length - 1} batch + ${ran}/${files.length} migration).`);
process.exit(0);
