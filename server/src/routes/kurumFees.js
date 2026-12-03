// Kurum ücret takibi: öğrenci ücret planı, tahsilat (makbuz numaralı), veli bilgisi. Yalnızca kurum yöneticisi (öğretmen göremez).
// Her sorgu InstitutionId ile süzülür; başka kurumun öğrencisi/tahsilatı 404 döner.
import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { requireOwner, validate, wrap } from '../security.js';
import { standing, moneyWords, addMonths } from '../fees-lib.js';
import { sendXlsx } from '../xlsx.js';

const r = Router();
const idParam = z.object({ id: z.coerce.number().int().positive() });
const todayTR = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const money = z.number().finite().min(0).max(10_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => !Number.isNaN(Date.parse(s)), 'Geçersiz tarih');
const phone = z.string().trim().max(20).regex(/^[0-9+()\s-]*$/, 'Telefon yalnız rakam ve + ( ) - içerebilir');
const isDup = (e) => e?.number === 2627 || e?.number === 2601;

async function student(req, id) {
  const [s] = await query(`SELECT u.Id, u.FullName, u.Username, u.StudentNo, u.ClassId, c.Name AS ClassName
    FROM dbo.Users u LEFT JOIN dbo.Classes c ON c.Id=u.ClassId WHERE u.Id=@id AND u.Role='student' AND u.InstitutionId=@inst`, { id, inst: req.institutionId });
  return s;
}
const nameOf = (s) => s.FullName || s.Username;

// ---------- Liste ----------
const iso = (d) => (d ? d.toISOString().slice(0, 10) : null);
// Kurumun tüm öğrencileri + plan + durum (liste, rapor ve Excel ortak kullanır)
async function loadStandings(req) {
  const rows = await query(`SELECT u.Id, u.FullName, u.Username, u.StudentNo, c.Name AS ClassName, u.IsDisabled,
      f.TotalFee, f.Installments, f.FirstDueDate, f.ParentName, f.ParentPhone, f.Phone,
      ISNULL((SELECT SUM(p.Amount) FROM dbo.FeePayments p WHERE p.UserId=u.Id AND p.VoidedAt IS NULL), 0) AS Paid
    FROM dbo.Users u LEFT JOIN dbo.Classes c ON c.Id=u.ClassId LEFT JOIN dbo.StudentFees f ON f.UserId=u.Id
    WHERE u.Role='student' AND u.InstitutionId=@inst ORDER BY c.Name, u.FullName`, { inst: req.institutionId });
  const today = todayTR();
  return rows.map(s => ({
    id: s.Id, name: nameOf(s), studentNo: s.StudentNo, className: s.ClassName, isDisabled: !!s.IsDisabled, hasPlan: s.TotalFee != null,
    parentName: s.ParentName, parentPhone: s.ParentPhone, phone: s.Phone,
    st: standing({ total: Number(s.TotalFee ?? 0), installments: s.Installments ?? 1, firstDue: iso(s.FirstDueDate), paid: Number(s.Paid), today }),
  }));
}
r.get('/', ...requireOwner, wrap(async (req, res) => {
  const students = (await loadStandings(req)).map(({ st, ...s }) => ({ ...s, total: st.total, paid: st.paid, remaining: st.remaining, overdue: st.overdue, nextDue: st.nextDue }));
  const sum = (k) => Math.round(students.reduce((a, s) => a + s[k], 0) * 100) / 100;
  res.json({ students, totals: { total: sum('total'), paid: sum('paid'), remaining: sum('remaining'), overdue: sum('overdue'), lateCount: students.filter(s => s.overdue > 0).length } });
}));

// ---------- Rapor: seçilen ayın tahsilatı + önümüzdeki 14 günün vadeleri + gecikenler ----------
r.get('/report', ...requireOwner, validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }), 'query'), wrap(async (req, res) => {
  const today = todayTR(), month = req.query.month ?? today.slice(0, 7), next = addMonths(month + '-01', 1);
  const pays = await query(`SELECT p.Amount, p.Method, p.PaidAt FROM dbo.FeePayments p WHERE p.InstitutionId=@inst AND p.VoidedAt IS NULL AND p.PaidAt >= @a AND p.PaidAt < @b`, { inst: req.institutionId, a: month + '-01', b: next });
  const byMethod = {}, byDay = {}; let total = 0;
  for (const p of pays) { const a = Number(p.Amount); total += a; byMethod[p.Method] = (byMethod[p.Method] ?? 0) + a; const d = iso(p.PaidAt).slice(8); byDay[d] = (byDay[d] ?? 0) + a; }
  const r2 = (n) => Math.round(n * 100) / 100, horizon = new Date(Date.parse(today) + 14 * 864e5).toISOString().slice(0, 10);
  const upcoming = [], late = [];
  for (const s of await loadStandings(req)) {
    if (s.isDisabled) continue;
    for (const t of s.st.schedule) {
      if (t.rest <= 0 || !t.due) continue;
      const row = { id: s.id, name: s.name, className: s.className, parentName: s.parentName, parentPhone: s.parentPhone, seq: t.seq, due: t.due, amount: t.rest };
      if (t.status === 'late') late.push(row); else if (t.due <= horizon) upcoming.push(row);
    }
  }
  const byDue = (a, b) => a.due.localeCompare(b.due);
  res.json({ month, total: r2(total), count: pays.length, byMethod: Object.fromEntries(Object.entries(byMethod).map(([k, v]) => [k, r2(v)])),
    byDay: Object.entries(byDay).sort().map(([day, v]) => ({ day: Number(day), amount: r2(v) })), upcoming: upcoming.sort(byDue), late: late.sort(byDue) });
}));

// ---------- Excel: öğrenci özeti + taksitler + tahsilatlar ----------
r.get('/export.xlsx', ...requireOwner, wrap(async (req, res) => {
  const stu = await loadStandings(req);
  const pays = await query(`SELECT TOP 20000 p.ReceiptNo, CONVERT(char(10), p.PaidAt, 23) AS PaidAt, u.FullName, u.Username, c.Name AS ClassName, p.Amount, p.Method, p.Note, p.CreatedByName, p.VoidedAt, p.VoidReason
    FROM dbo.FeePayments p JOIN dbo.Users u ON u.Id=p.UserId LEFT JOIN dbo.Classes c ON c.Id=u.ClassId WHERE p.InstitutionId=@inst ORDER BY p.ReceiptNo DESC`, { inst: req.institutionId });
  const M = { nakit: 'Nakit', havale: 'Havale/EFT', kart: 'Kredi kartı', diger: 'Diğer' }, d = (x) => (x ? x.split('-').reverse().join('.') : '');
  const ST = { paid: 'Ödendi', late: 'Gecikti', open: 'Bekliyor' };
  sendXlsx(res, 'ucret-takibi', [
    { name: 'Öğrenciler', widths: [26, 10, 12, 22, 16, 14, 14, 14, 14, 14], rows: [
      ['Öğrenci', 'No', 'Sınıf', 'Veli', 'Veli telefonu', 'Toplam (₺)', 'Ödenen (₺)', 'Kalan (₺)', 'Geciken (₺)', 'Sıradaki vade'],
      ...stu.map(s => [s.name, s.studentNo ?? '', s.className ?? '', s.parentName ?? '', s.parentPhone ?? '', s.st.total, s.st.paid, s.st.remaining, s.st.overdue, d(s.st.nextDue)]),
      ['TOPLAM', '', '', '', '', ...['total', 'paid', 'remaining', 'overdue'].map(k => Math.round(stu.reduce((a, s) => a + s.st[k], 0) * 100) / 100), ''],
    ] },
    { name: 'Taksitler', widths: [26, 12, 6, 12, 14, 14, 12], rows: [
      ['Öğrenci', 'Sınıf', '#', 'Vade', 'Tutar (₺)', 'Ödenen (₺)', 'Durum'],
      ...stu.filter(s => s.hasPlan).flatMap(s => s.st.schedule.map(t => [s.name, s.className ?? '', t.seq, d(t.due), t.amount, t.paid, ST[t.status]])),
    ] },
    { name: 'Tahsilatlar', widths: [12, 12, 26, 12, 14, 14, 26, 18, 10, 26], rows: [
      ['Makbuz no', 'Tarih', 'Öğrenci', 'Sınıf', 'Tutar (₺)', 'Şekil', 'Açıklama', 'Alan', 'Durum', 'İptal nedeni'],
      ...pays.map(p => [String(p.ReceiptNo).padStart(6, '0'), d(p.PaidAt), p.FullName || p.Username, p.ClassName ?? '', Number(p.Amount), M[p.Method] ?? p.Method, p.Note ?? '', p.CreatedByName ?? '', p.VoidedAt ? 'İptal' : 'Geçerli', p.VoidReason ?? '']),
    ] },
  ]);
}));

// ---------- Bir öğrencinin planı, taksit durumu ve tahsilatları ----------
r.get('/:id', ...requireOwner, validate(idParam, 'params'), wrap(async (req, res) => {
  const s = await student(req, req.params.id); if (!s) return res.status(404).json({ error: 'Öğrenci bulunamadı' });
  const [f] = await query(`SELECT TotalFee, Installments, FirstDueDate, ParentName, ParentPhone, Phone, Note FROM dbo.StudentFees WHERE UserId=@id`, { id: s.Id });
  const pays = await query(`SELECT Id, ReceiptNo, Amount, PaidAt, Method, Note, CreatedByName, VoidedAt, VoidReason FROM dbo.FeePayments WHERE UserId=@id ORDER BY PaidAt DESC, Id DESC`, { id: s.Id });
  const paid = pays.filter(p => !p.VoidedAt).reduce((a, p) => a + Number(p.Amount), 0);
  const st = standing({ total: Number(f?.TotalFee ?? 0), installments: f?.Installments ?? 1, firstDue: f?.FirstDueDate ? f.FirstDueDate.toISOString().slice(0, 10) : null, paid, today: todayTR() });
  res.json({
    student: { id: s.Id, name: nameOf(s), studentNo: s.StudentNo, className: s.ClassName },
    plan: { totalFee: Number(f?.TotalFee ?? 0), installments: f?.Installments ?? 1, firstDueDate: f?.FirstDueDate ? f.FirstDueDate.toISOString().slice(0, 10) : null,
      parentName: f?.ParentName ?? '', parentPhone: f?.ParentPhone ?? '', phone: f?.Phone ?? '', note: f?.Note ?? '', exists: !!f },
    standing: st,
    payments: pays.map(p => ({ id: p.Id, receiptNo: p.ReceiptNo, amount: Number(p.Amount), paidAt: p.PaidAt.toISOString().slice(0, 10), method: p.Method, note: p.Note ?? '', by: p.CreatedByName ?? '', voided: !!p.VoidedAt, voidReason: p.VoidReason ?? '' })),
  });
}));

// ---------- Plan kaydet (ücret + taksit + veli bilgisi) ----------
r.put('/:id', ...requireOwner, validate(idParam, 'params'), validate(z.object({
  totalFee: money, installments: z.number().int().min(1).max(24), firstDueDate: isoDate.nullish(),
  parentName: z.string().trim().max(80).optional(), parentPhone: phone.optional(), phone: phone.optional(), note: z.string().trim().max(300).optional(),
}).strict()), wrap(async (req, res) => {
  const s = await student(req, req.params.id); if (!s) return res.status(404).json({ error: 'Öğrenci bulunamadı' });
  const b = req.body, n = (v) => (v ? v : null);
  await query(`MERGE dbo.StudentFees AS t USING (SELECT @id AS UserId) AS s ON t.UserId=s.UserId
    WHEN MATCHED THEN UPDATE SET TotalFee=@fee, Installments=@n, FirstDueDate=@due, ParentName=@pn, ParentPhone=@pp, Phone=@ph, Note=@note, UpdatedAt=SYSUTCDATETIME()
    WHEN NOT MATCHED THEN INSERT (UserId, InstitutionId, TotalFee, Installments, FirstDueDate, ParentName, ParentPhone, Phone, Note) VALUES (@id, @inst, @fee, @n, @due, @pn, @pp, @ph, @note);`,
    { id: s.Id, inst: req.institutionId, fee: b.totalFee, n: b.installments, due: b.firstDueDate ?? null, pn: n(b.parentName), pp: n(b.parentPhone), ph: n(b.phone), note: n(b.note) });
  res.json({ ok: true });
}));

// ---------- Tahsilat ekle: makbuz numarası kurum içinde artan; yarış durumunda tekrar denenir ----------
r.post('/:id/payments', ...requireOwner, validate(idParam, 'params'), validate(z.object({
  amount: z.number().finite().positive().max(10_000_000), paidAt: isoDate, method: z.enum(['nakit', 'havale', 'kart', 'diger']).default('nakit'), note: z.string().trim().max(200).optional(),
}).strict()), wrap(async (req, res) => {
  const s = await student(req, req.params.id); if (!s) return res.status(404).json({ error: 'Öğrenci bulunamadı' });
  const b = req.body, amount = Math.round(b.amount * 100) / 100;
  if (amount <= 0) return res.status(400).json({ error: 'Tutar en az 0,01 olmalı' });
  const [who] = await query(`SELECT FullName, Username FROM dbo.Users WHERE Id=@me`, { me: req.userId });
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const out = await tx(async q => {
        const [m] = await q(`SELECT ISNULL(MAX(ReceiptNo),0)+1 AS Next FROM dbo.FeePayments WITH (UPDLOCK, HOLDLOCK) WHERE InstitutionId=@inst`, { inst: req.institutionId });
        const [p] = await q(`INSERT INTO dbo.FeePayments (InstitutionId, UserId, ReceiptNo, Amount, PaidAt, Method, Note, CreatedBy, CreatedByName)
          OUTPUT INSERTED.Id, INSERTED.ReceiptNo VALUES (@inst,@u,@no,@a,@d,@m,@note,@me,@by)`,
          { inst: req.institutionId, u: s.Id, no: m.Next, a: amount, d: b.paidAt, m: b.method, note: b.note || null, me: req.userId, by: (who?.FullName || who?.Username || '').slice(0, 80) });
        return p;
      });
      return res.status(201).json({ id: out.Id, receiptNo: out.ReceiptNo });
    } catch (e) { if (!isDup(e) || attempt === 3) throw e; }
  }
}));

// ---------- İptal (silinmez: makbuz numarası boşalmasın, kayıt izi kalsın) ----------
r.post('/payments/:id/void', ...requireOwner, validate(idParam, 'params'), validate(z.object({ reason: z.string().trim().min(2).max(200) }).strict()), wrap(async (req, res) => {
  const [p] = await query(`SELECT Id, VoidedAt FROM dbo.FeePayments WHERE Id=@id AND InstitutionId=@inst`, { id: req.params.id, inst: req.institutionId });
  if (!p) return res.status(404).json({ error: 'Tahsilat bulunamadı' });
  if (p.VoidedAt) return res.status(409).json({ error: 'Bu tahsilat zaten iptal edilmiş' });
  await query(`UPDATE dbo.FeePayments SET VoidedAt=SYSUTCDATETIME(), VoidReason=@r WHERE Id=@id`, { id: p.Id, r: req.body.reason });
  res.json({ ok: true });
}));

// ---------- Makbuz verisi (yazdırma sayfası bunu çizer) ----------
r.get('/payments/:id/receipt', ...requireOwner, validate(idParam, 'params'), wrap(async (req, res) => {
  const [p] = await query(`SELECT p.Id, p.ReceiptNo, p.Amount, p.PaidAt, p.Method, p.Note, p.CreatedByName, p.VoidedAt, p.UserId, u.FullName, u.Username, u.StudentNo, c.Name AS ClassName,
      i.Name AS InstName, f.ParentName
    FROM dbo.FeePayments p JOIN dbo.Users u ON u.Id=p.UserId LEFT JOIN dbo.Classes c ON c.Id=u.ClassId
    JOIN dbo.Institutions i ON i.Id=p.InstitutionId LEFT JOIN dbo.StudentFees f ON f.UserId=p.UserId
    WHERE p.Id=@id AND p.InstitutionId=@inst`, { id: req.params.id, inst: req.institutionId });
  if (!p) return res.status(404).json({ error: 'Tahsilat bulunamadı' });
  const [sum] = await query(`SELECT ISNULL(SUM(Amount),0) AS Paid FROM dbo.FeePayments WHERE UserId=@u AND VoidedAt IS NULL AND (PaidAt < @d OR (PaidAt=@d AND Id<=@id))`, { u: p.UserId, d: p.PaidAt, id: p.Id });
  const [f] = await query(`SELECT TotalFee FROM dbo.StudentFees WHERE UserId=@u`, { u: p.UserId });
  const total = Number(f?.TotalFee ?? 0), paidToDate = Number(sum.Paid);
  res.json({ institution: p.InstName, receiptNo: p.ReceiptNo, amount: Number(p.Amount), amountWords: moneyWords(Number(p.Amount)), paidAt: p.PaidAt.toISOString().slice(0, 10),
    method: p.Method, note: p.Note ?? '', by: p.CreatedByName ?? '', voided: !!p.VoidedAt,
    student: { name: p.FullName || p.Username, studentNo: p.StudentNo, className: p.ClassName, parentName: p.ParentName ?? '' },
    balance: { total, paidToDate, remaining: Math.max(0, Math.round((total - paidToDate) * 100) / 100) } });
}));

export default r;
