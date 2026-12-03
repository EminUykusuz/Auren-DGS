import { useMemo, useState } from 'react';
import { UserPlus, Search, Printer, Ban, Download, Loader2, Wallet, TriangleAlert, ChevronDown, ChevronUp, X, MessageCircle, FileSpreadsheet, CalendarClock } from 'lucide-react';
import clsx from 'clsx';
import { get, post, put, today } from '../lib/api.js';
import { useAuth } from '../store.js';
import { useLoad } from '../lib/useLoad.js';
import { downloadCsv, logoUrl } from '../lib/kurum.js';
import { Item, Stat } from '../components/ui.jsx';
import Credentials from '../components/Credentials.jsx';

const Err = ({ children }) => children ? <p role="alert" className="rounded-2xl bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">{children}</p> : null;
const TL = (n) => Number(n ?? 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';
const day = (iso) => iso ? iso.split('-').reverse().join('.') : '—';
const METHOD = { nakit: 'Nakit', havale: 'Havale / EFT', kart: 'Kredi kartı', diger: 'Diğer' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };   // "1.250,50" ve "1250.5" kabul edilir
const numOf = (v) => { const s = String(v).trim(); return /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || s.includes(',') ? num(s) : parseFloat(s); };   // "24.000" = 24000, "24.5" = 24,5

// Makbuz: ayrı pencerede yazdırılır (uygulama kabuğu ve tema yazdırmaya karışmaz). A5 yatay, iki nüsha (kurum + öğrenci).
async function printReceipt(paymentId, inst) {
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) throw new Error('Açılır pencere engellendi; tarayıcıda bu site için izin ver');
  try {
    const r = await get(`/kurum/fees/payments/${paymentId}/receipt`);
    const logo = logoUrl(inst); const logoSrc = logo ? (logo.startsWith('/') ? location.origin + logo : logo) : '';
    const copy = (label) => `<section class="rc">
      <header><div class="brand">${logoSrc ? `<img src="${esc(logoSrc)}" alt="">` : ''}<div><h1>${esc(r.institution)}</h1><p>TAHSİLAT MAKBUZU · ${esc(label)}</p></div></div>
        <div class="no"><span>Makbuz No</span><b>${String(r.receiptNo).padStart(6, '0')}</b><span>Tarih: ${esc(day(r.paidAt))}</span></div></header>
      ${r.voided ? '<div class="void">İPTAL EDİLDİ</div>' : ''}
      <table><tr><th>Öğrenci</th><td>${esc(r.student.name)}${r.student.studentNo ? ` (No: ${esc(r.student.studentNo)})` : ''}${r.student.className ? ` · ${esc(r.student.className)}` : ''}</td></tr>
        ${r.student.parentName ? `<tr><th>Veli</th><td>${esc(r.student.parentName)}</td></tr>` : ''}
        <tr><th>Tutar</th><td class="amt">${esc(TL(r.amount))}</td></tr>
        <tr><th>Yazıyla</th><td>${esc(r.amountWords)}</td></tr>
        <tr><th>Ödeme şekli</th><td>${esc(METHOD[r.method] ?? r.method)}</td></tr>
        ${r.note ? `<tr><th>Açıklama</th><td>${esc(r.note)}</td></tr>` : ''}
        <tr><th>Bu tahsilata kadar ödenen</th><td>${esc(TL(r.balance.paidToDate))} / ${esc(TL(r.balance.total))}</td></tr>
        <tr><th>Kalan bakiye</th><td><b>${esc(TL(r.balance.remaining))}</b></td></tr></table>
      <footer><div>Teslim eden<br><i></i></div><div>Teslim alan${r.by ? ` (${esc(r.by)})` : ''}<br><i></i></div></footer></section>`;
    w.document.open();
    w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Makbuz ${r.receiptNo}</title><style>
      @page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font:13px/1.45 Arial,Helvetica,sans-serif;color:#111}
      .rc{border:1.5px solid #111;border-radius:6px;padding:12px 16px;margin-bottom:10mm;page-break-inside:avoid;position:relative}
      header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1.5px solid #111;padding-bottom:8px;margin-bottom:8px;gap:12px}
      .brand{display:flex;gap:10px;align-items:center}.brand img{max-height:44px;max-width:90px;object-fit:contain}h1{margin:0;font-size:17px}.brand p{margin:2px 0 0;font-size:10px;letter-spacing:.12em;color:#444}
      .no{text-align:right}.no span{display:block;font-size:10px;color:#444}.no b{font-size:19px;letter-spacing:.06em}
      table{width:100%;border-collapse:collapse}th{width:34%;text-align:left;font-weight:600;color:#333;padding:4px 0;vertical-align:top;border-bottom:1px dotted #bbb}td{padding:4px 0;border-bottom:1px dotted #bbb}
      .amt{font-size:17px;font-weight:700}footer{display:flex;justify-content:space-between;margin-top:14px;font-size:11px;color:#333}footer div{width:44%}footer i{display:block;border-bottom:1px solid #111;height:30px}
      .void{position:absolute;top:44%;left:20%;transform:rotate(-12deg);font-size:34px;font-weight:800;color:rgba(200,0,0,.35);border:4px solid rgba(200,0,0,.35);padding:2px 14px;border-radius:8px}
      .bar{position:sticky;top:0;background:#f3f4f6;padding:8px 12px;margin-bottom:12px;display:flex;gap:8px}.bar button{padding:6px 14px;font-size:13px;cursor:pointer}@media print{.bar{display:none}}
    </style></head><body><div class="bar"><button onclick="print()">Yazdır</button><button onclick="close()">Kapat</button></div>${copy('KURUM NÜSHASI')}${copy('ÖĞRENCİ NÜSHASI')}
    <script>addEventListener('load',()=>setTimeout(()=>print(),350))<\/script></body></html>`);
    w.document.close();
  } catch (e) { w.close(); throw e; }
}

// Telefonu WhatsApp biçimine çevirir: 0532 111 22 33 → 905321112233 (geçersizse null)
const waPhone = (v) => { const d = String(v ?? '').replace(/\D/g, ''); if (d.length === 10) return '90' + d; if (d.length === 11 && d.startsWith('0')) return '9' + d; if (d.length === 12 && d.startsWith('90')) return d; return null; };
const waLink = (phone, text) => { const n = waPhone(phone); return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null; };
const reminderText = (inst, who, parent, amount, due, late) =>
  `Sayın ${parent || 'velimiz'}, ${inst} kurumunda ${who} için ${TL(amount)} tutarındaki taksitin vadesi ${late ? 'geçmiştir' : 'yaklaşmaktadır'} (${day(due)}). Ödemenizi iletmenizi rica eder, iyi günler dileriz.`;
const WaBtn = ({ phone, text, label = 'Hatırlat' }) => {
  const href = waLink(phone, text);
  return href ? <a className="btn-ghost !px-2.5 !py-1 text-xs" href={href} target="_blank" rel="noopener noreferrer"><MessageCircle size={12} />{label}</a>
    : <span className="text-xs text-slate-600" title="Veli telefonu yok ya da geçersiz">telefon yok</span>;
};

// ---- Rapor: aylık tahsilat, yaklaşan vadeler, gecikenler (WhatsApp hatırlatma bağlantılı) ----
function Report({ inst }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const { data, error } = useLoad(`/kurum/fees/report?month=${month}`);
  const list = (title, rows, late) => (
    <div><p className="stat-label mb-1.5">{title} ({rows.length})</p>
      {rows.length === 0 ? <p className="text-xs text-slate-600">—</p> : <ul className="max-h-60 space-y-1 overflow-auto">
        {rows.map(r => <li key={r.id + '-' + r.seq} className="flex items-center gap-2 rounded-xl bg-white/[.03] px-3 py-1.5 text-sm">
          <span className="mr-auto min-w-0"><span className="block truncate text-slate-100">{r.name}</span><span className="block truncate text-xs text-slate-500">{[r.className, `${r.seq}. taksit`, day(r.due)].filter(Boolean).join(' · ')}</span></span>
          <span className={clsx('num shrink-0', late ? 'text-red-300' : 'text-slate-200')}>{TL(r.amount)}</span>
          <WaBtn phone={r.parentPhone} text={reminderText(inst.name, r.name, r.parentName, r.amount, r.due, late)} /></li>)}</ul>}
    </div>);
  return (
    <Item className="card space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2"><CalendarClock size={16} className="text-accent" /><h2 className="text-base font-semibold text-slate-50">Rapor</h2></div>
        <input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} aria-label="Ay" className="!w-auto" max={today().slice(0, 7)} />
        <a className="btn-ghost ml-auto" href="/api/kurum/fees/export.xlsx" download><FileSpreadsheet size={15} />Excel (öğrenci + taksit + tahsilat)</a>
      </div>
      {error ? <Err>{error}</Err> : !data ? <p className="text-xs text-slate-500">Yükleniyor…</p> : (<>
        <p className="text-sm text-slate-400">{month.split('-').reverse().join('.')} tahsilatı: <b className="text-lg text-slate-50">{TL(data.total)}</b> <span className="text-xs">({data.count} makbuz)</span>
          {Object.entries(data.byMethod).map(([k, v]) => <span key={k} className="badge ml-2 bg-white/10 text-slate-300">{METHOD[k] ?? k}: {TL(v)}</span>)}</p>
        <div className="grid gap-5 lg:grid-cols-2">{list('Geciken taksitler', data.late, true)}{list('Önümüzdeki 14 gün vadeler', data.upcoming, false)}</div></>)}
    </Item>);
}

// ---- Yeni öğrenci kaydı: hesap + veli bilgisi + ücret planı + isteğe bağlı peşinat (makbuzla) ----
function Register({ classes, inst, onDone }) {
  const blank = { firstName: '', lastName: '', studentNo: '', classId: classes.find(c => !c.isArchived)?.id ?? '', parentName: '', parentPhone: '', phone: '', totalFee: '', installments: '1', firstDueDate: today(), deposit: '', method: 'nakit', print: true };
  const [f, setF] = useState(blank); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF(s => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    const fee = f.totalFee === '' ? 0 : numOf(f.totalFee), dep = f.deposit === '' ? 0 : numOf(f.deposit);
    if (Number.isNaN(fee) || fee < 0) return setErr('Toplam ücret geçerli bir sayı olmalı');
    if (Number.isNaN(dep) || dep < 0) return setErr('Peşinat geçerli bir sayı olmalı');
    if (dep > fee && fee > 0) return setErr('Peşinat toplam ücretten büyük olamaz');
    setBusy(true);
    try {
      const s = await post('/kurum/students', { firstName: f.firstName, lastName: f.lastName, studentNo: f.studentNo || null, classId: f.classId ? Number(f.classId) : null });
      let receipt = null, warn = '';
      try {
        await put(`/kurum/fees/${s.id}`, { totalFee: fee, installments: Number(f.installments), firstDueDate: f.firstDueDate || null, parentName: f.parentName, parentPhone: f.parentPhone, phone: f.phone });
        if (dep > 0) receipt = (await post(`/kurum/fees/${s.id}/payments`, { amount: dep, paidAt: today(), method: f.method, note: 'Kayıt peşinatı' })).id;
      } catch (x) { warn = `Öğrenci hesabı açıldı ama ücret planı kaydedilemedi (${x.message}). Listeden tekrar gir.`; }
      setF(blank);
      if (receipt && f.print) { try { await printReceipt(receipt, inst); } catch (x) { warn = x.message; } }
      onDone(s, warn);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="card space-y-4">
      <div className="flex items-center gap-2"><UserPlus size={16} className="text-accent" /><h2 className="text-base font-semibold text-slate-50">Yeni öğrenci kaydı</h2></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div><label htmlFor="r-fn">Ad</label><input id="r-fn" value={f.firstName} onChange={set('firstName')} required maxLength={40} /></div>
        <div><label htmlFor="r-ln">Soyad</label><input id="r-ln" value={f.lastName} onChange={set('lastName')} required maxLength={40} /></div>
        <div><label htmlFor="r-no">Öğrenci no</label><input id="r-no" value={f.studentNo} onChange={set('studentNo')} maxLength={20} /></div>
        <div><label htmlFor="r-cl">Sınıf</label><select id="r-cl" value={f.classId} onChange={set('classId')}><option value="">Sınıfsız</option>{classes.filter(c => !c.isArchived).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label htmlFor="r-pn">Veli adı soyadı</label><input id="r-pn" value={f.parentName} onChange={set('parentName')} maxLength={80} /></div>
        <div><label htmlFor="r-pp">Veli telefonu</label><input id="r-pp" inputMode="tel" value={f.parentPhone} onChange={set('parentPhone')} maxLength={20} placeholder="05xx xxx xx xx" /></div>
        <div><label htmlFor="r-ph">Öğrenci telefonu</label><input id="r-ph" inputMode="tel" value={f.phone} onChange={set('phone')} maxLength={20} /></div>
        <div />
        <div><label htmlFor="r-fee">Toplam ücret (₺)</label><input id="r-fee" inputMode="decimal" value={f.totalFee} onChange={set('totalFee')} placeholder="örn. 24.000" /></div>
        <div><label htmlFor="r-in">Taksit sayısı</label><select id="r-in" value={f.installments} onChange={set('installments')}>{[1, 2, 3, 4, 5, 6, 8, 9, 10, 12].map(n => <option key={n} value={n}>{n === 1 ? 'Peşin / tek' : n + ' taksit'}</option>)}</select></div>
        <div><label htmlFor="r-due">İlk vade tarihi</label><input id="r-due" type="date" value={f.firstDueDate} onChange={set('firstDueDate')} /></div>
        <div><label htmlFor="r-dep">Peşinat / ilk ödeme (₺)</label><input id="r-dep" inputMode="decimal" value={f.deposit} onChange={set('deposit')} placeholder="boş = yok" /></div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        {f.deposit !== '' && <>
          <div className="flex items-center gap-2"><label htmlFor="r-m" className="!mb-0">Ödeme şekli</label><select id="r-m" value={f.method} onChange={set('method')} className="!w-auto">{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <label className="flex items-center gap-2 !mb-0 text-sm text-slate-300"><input type="checkbox" checked={f.print} onChange={set('print')} className="!w-auto" />Makbuzu hemen yazdır</label></>}
        <button className="btn ml-auto" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}Kaydet ve hesap aç</button>
      </div>
      <Err>{err}</Err>
    </form>
  );
}

// ---- Bir öğrencinin ayrıntısı: plan, taksit tablosu, tahsilat ----
function Detail({ id, inst, onChanged }) {
  const { data, error, reload } = useLoad(`/kurum/fees/${id}`);
  const [plan, setPlan] = useState(null); const [pay, setPay] = useState({ amount: '', paidAt: today(), method: 'nakit', note: '' });
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const p = plan ?? (data && {
    totalFee: data.plan.totalFee ? String(data.plan.totalFee).replace('.', ',') : '', installments: String(data.plan.installments), firstDueDate: data.plan.firstDueDate ?? today(),
    parentName: data.plan.parentName, parentPhone: data.plan.parentPhone, phone: data.plan.phone, note: data.plan.note,
  });
  if (error) return <p className="p-4 text-xs text-red-300">{error}</p>;
  if (!data) return <p className="p-4 text-xs text-slate-500">Yükleniyor…</p>;
  const run = async (fn, after) => { setMsg(''); setBusy(true); try { await fn(); await reload(); onChanged(); after?.(); } catch (e) { setMsg(e.message); } finally { setBusy(false); } };
  const savePlan = (e) => { e.preventDefault(); const fee = p.totalFee === '' ? 0 : numOf(p.totalFee); if (Number.isNaN(fee) || fee < 0) return setMsg('Toplam ücret geçerli bir sayı olmalı');
    run(() => put(`/kurum/fees/${id}`, { totalFee: fee, installments: Number(p.installments), firstDueDate: p.firstDueDate || null, parentName: p.parentName, parentPhone: p.parentPhone, phone: p.phone, note: p.note }), () => setPlan(null)); };
  const addPay = (e) => { e.preventDefault(); const a = numOf(pay.amount); if (!(a > 0)) return setMsg('Tutar sıfırdan büyük olmalı');
    run(async () => { const r = await post(`/kurum/fees/${id}/payments`, { amount: a, paidAt: pay.paidAt, method: pay.method, note: pay.note }); setPay(x => ({ ...x, amount: '', note: '' })); await printReceipt(r.id, inst).catch(x => setMsg(x.message)); }); };
  const voidPay = (pm) => { const reason = prompt(`Makbuz ${pm.receiptNo} (${TL(pm.amount)}) iptal edilsin mi? İptal nedeni:`); if (!reason || reason.trim().length < 2) return; run(() => post(`/kurum/fees/payments/${pm.id}/void`, { reason: reason.trim() })); };
  const st = data.standing, setP = (k) => (e) => setPlan({ ...p, [k]: e.target.value });
  return (
    <div className="space-y-5 p-4 text-sm">
      <div className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={savePlan} className="space-y-3">
          <p className="stat-label">Ücret planı ve veli bilgisi</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label htmlFor={`f-t${id}`}>Toplam ücret (₺)</label><input id={`f-t${id}`} inputMode="decimal" value={p.totalFee} onChange={setP('totalFee')} /></div>
            <div><label htmlFor={`f-i${id}`}>Taksit</label><select id={`f-i${id}`} value={p.installments} onChange={setP('installments')}>{[1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 18, 24].map(n => <option key={n} value={n}>{n}</option>)}</select></div>
            <div><label htmlFor={`f-d${id}`}>İlk vade</label><input id={`f-d${id}`} type="date" value={p.firstDueDate} onChange={setP('firstDueDate')} /></div>
            <div><label htmlFor={`f-pn${id}`}>Veli</label><input id={`f-pn${id}`} value={p.parentName} onChange={setP('parentName')} maxLength={80} /></div>
            <div><label htmlFor={`f-pp${id}`}>Veli telefonu</label><input id={`f-pp${id}`} value={p.parentPhone} onChange={setP('parentPhone')} maxLength={20} /></div>
            <div><label htmlFor={`f-ph${id}`}>Öğrenci tel.</label><input id={`f-ph${id}`} value={p.phone} onChange={setP('phone')} maxLength={20} /></div>
          </div>
          <div><label htmlFor={`f-n${id}`}>Not</label><input id={`f-n${id}`} value={p.note} onChange={setP('note')} maxLength={300} placeholder="örn. kardeş indirimi uygulandı" /></div>
          <button className="btn" disabled={busy}>Planı kaydet</button>
        </form>
        <div className="space-y-3">
          <p className="stat-label">Taksit durumu</p>
          <div className="max-h-56 overflow-auto rounded-2xl border border-white/[0.06]"><table className="w-full text-left">
            <thead><tr className="stat-label"><th className="px-3 py-2">#</th><th className="px-3 py-2">Vade</th><th className="px-3 py-2 text-right">Tutar</th><th className="px-3 py-2 text-right">Ödenen</th><th className="px-3 py-2">Durum</th></tr></thead>
            <tbody>{st.schedule.map(s => <tr key={s.seq} className="border-t border-white/[0.05]"><td className="px-3 py-1.5">{s.seq}</td><td className="px-3 py-1.5">{day(s.due)}</td><td className="num px-3 py-1.5 text-right">{TL(s.amount)}</td><td className="num px-3 py-1.5 text-right">{TL(s.paid)}</td>
              <td className="px-3 py-1.5"><span className={clsx('badge', s.status === 'paid' ? 'bg-accent/15 text-accent' : s.status === 'late' ? 'bg-red-500/15 text-red-300' : 'bg-white/10 text-slate-300')}>{s.status === 'paid' ? 'Ödendi' : s.status === 'late' ? 'Gecikti' : 'Bekliyor'}</span></td></tr>)}</tbody></table></div>
          <p className="text-xs text-slate-400">Ödenen <b className="text-slate-100">{TL(st.paid)}</b> · Kalan <b className="text-slate-100">{TL(st.remaining)}</b>{st.overdue > 0 && <> · <b className="text-red-300">Geciken {TL(st.overdue)}</b></>}{st.overpaid > 0 && <> · <b className="text-amber-300">Fazla ödeme {TL(st.overpaid)}</b></>}</p>
        </div>
      </div>
      <form onSubmit={addPay} className="grid items-end gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3 sm:grid-cols-2 lg:grid-cols-5">
        <div><label htmlFor={`p-a${id}`}>Tahsilat tutarı (₺)</label><input id={`p-a${id}`} inputMode="decimal" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} required placeholder={st.remaining ? String(st.remaining).replace('.', ',') : ''} /></div>
        <div><label htmlFor={`p-d${id}`}>Tarih</label><input id={`p-d${id}`} type="date" value={pay.paidAt} max={today()} onChange={e => setPay({ ...pay, paidAt: e.target.value })} required /></div>
        <div><label htmlFor={`p-m${id}`}>Şekil</label><select id={`p-m${id}`} value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label htmlFor={`p-n${id}`}>Açıklama</label><input id={`p-n${id}`} value={pay.note} onChange={e => setPay({ ...pay, note: e.target.value })} maxLength={200} placeholder="örn. Ekim taksiti" /></div>
        <button className="btn" disabled={busy}><Printer size={15} />Tahsil et ve makbuz</button>
      </form>
      <div>
        <p className="stat-label mb-2">Tahsilatlar ({data.payments.length})</p>
        {data.payments.length === 0 ? <p className="text-xs text-slate-500">Henüz tahsilat yok.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-left">
            <thead><tr className="stat-label"><th className="py-1.5 pr-3">Makbuz</th><th className="pr-3">Tarih</th><th className="pr-3 text-right">Tutar</th><th className="pr-3">Şekil</th><th className="pr-3">Açıklama</th><th className="pr-3">Alan</th><th /></tr></thead>
            <tbody>{data.payments.map(pm => <tr key={pm.id} className={clsx('border-t border-white/[0.05]', pm.voided && 'opacity-50')}>
              <td className="num py-1.5 pr-3">{String(pm.receiptNo).padStart(6, '0')}</td><td className="pr-3">{day(pm.paidAt)}</td><td className={clsx('num pr-3 text-right', pm.voided && 'line-through')}>{TL(pm.amount)}</td><td className="pr-3">{METHOD[pm.method]}</td>
              <td className="pr-3 text-slate-400">{pm.voided ? `İptal: ${pm.voidReason}` : pm.note}</td><td className="pr-3 text-slate-400">{pm.by}</td>
              <td className="whitespace-nowrap py-1 text-right"><button className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => printReceipt(pm.id, inst).catch(x => setMsg(x.message))}><Printer size={12} />Makbuz</button>{' '}
                {!pm.voided && <button className="btn-ghost !px-2.5 !py-1 text-xs" disabled={busy} onClick={() => voidPay(pm)}><Ban size={12} />İptal</button>}</td></tr>)}</tbody></table></div>)}
      </div>
      <Err>{msg}</Err>
    </div>);
}

export default function Ucret() {
  const { user } = useAuth(); const inst = user.institution;
  const fees = useLoad('/kurum/fees'); const cls = useLoad('/kurum/classes');
  const [q, setQ] = useState(''); const [onlyLate, setOnlyLate] = useState(false); const [open, setOpen] = useState(null); const [reg, setReg] = useState(false);
  const [creds, setCreds] = useState(null); const [warn, setWarn] = useState('');
  const rows = useMemo(() => {
    const s = (fees.data?.students ?? []).filter(x => (!onlyLate || x.overdue > 0) && (!q || [x.name, x.studentNo, x.className, x.parentName].filter(Boolean).join(' ').toLocaleLowerCase('tr-TR').includes(q.toLocaleLowerCase('tr-TR'))));
    return s;
  }, [fees.data, q, onlyLate]);
  if (fees.error) return <Err>{fees.error}</Err>;
  if (!fees.data || !cls.data) return <div className="flex justify-center py-10 text-slate-500" role="status"><Loader2 className="animate-spin" size={18} aria-label="Yükleniyor" /></div>;
  const t = fees.data.totals;
  const exportCsv = () => downloadCsv('ucret-takibi.csv', [['Öğrenci', 'No', 'Sınıf', 'Veli', 'Veli telefonu', 'Toplam', 'Ödenen', 'Kalan', 'Geciken', 'Sıradaki vade'],
    ...fees.data.students.map(s => [s.name, s.studentNo ?? '', s.className ?? '', s.parentName ?? '', s.parentPhone ?? '', s.total, s.paid, s.remaining, s.overdue, s.nextDue ? day(s.nextDue) : ''])]);
  return (<>
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Stat icon={Wallet} label="Toplam ücret" value={TL(t.total)} sub={`${fees.data.students.length} öğrenci`} />
      <Stat icon={Wallet} tone="text-cyan2" label="Tahsil edilen" value={TL(t.paid)} sub={t.total ? `%${Math.round(t.paid / t.total * 100)}` : '—'} />
      <Stat icon={Wallet} tone="text-amber-300" label="Kalan" value={TL(t.remaining)} />
      <Stat icon={TriangleAlert} tone="text-red-300" label="Geciken" value={TL(t.overdue)} sub={`${t.lateCount} öğrenci`} />
    </div>
    <Item className="flex flex-wrap items-center gap-3">
      <button className="btn" onClick={() => setReg(r => !r)}>{reg ? <X size={16} /> : <UserPlus size={16} />}{reg ? 'Formu kapat' : 'Yeni öğrenci kaydı'}</button>
      <button className="btn-ghost" onClick={exportCsv}><Download size={15} />Listeyi indir (CSV)</button>
    </Item>
    <Report inst={inst} />
    {reg && <Item><Register classes={cls.data.classes} inst={inst} onDone={(s, w) => { setCreds({ rows: [{ ...s, className: cls.data.classes.find(c => c.id === s.classId)?.name }], title: 'Öğrenci kaydedildi' }); setWarn(w); fees.reload(); cls.reload(); }} /></Item>}
    {warn && <Err>{warn}</Err>}
    {creds && <Item><Credentials rows={creds.rows} title={creds.title} onClose={() => { setCreds(null); setWarn(''); }} loginUrl={`${location.origin}/k/${inst.slug}`} /></Item>}
    <Item className="card !p-0 overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.06] p-3">
        <div className="relative min-w-[200px] flex-1"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Öğrenci, sınıf, veli ara" aria-label="Ara" className="!pl-9" /></div>
        <label className="flex items-center gap-2 !mb-0 text-sm text-slate-300"><input type="checkbox" checked={onlyLate} onChange={e => setOnlyLate(e.target.checked)} className="!w-auto" />Yalnız gecikenler</label>
      </div>
      {rows.length === 0 ? <p className="p-6 text-sm text-slate-400">{fees.data.students.length ? 'Aramana uyan öğrenci yok.' : 'Henüz öğrenci yok. Yukarıdan ilk kaydı oluştur.'}</p> : (
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr className="stat-label"><th className="px-4 py-3">Öğrenci</th><th className="px-4 py-3">Sınıf</th><th className="px-4 py-3">Veli</th><th className="px-4 py-3 text-right">Toplam</th><th className="px-4 py-3 text-right">Ödenen</th><th className="px-4 py-3 text-right">Kalan</th><th className="px-4 py-3 text-right">Geciken</th><th className="px-4 py-3">Sıradaki vade</th><th /></tr></thead>
          <tbody>{rows.map(s => <FeeRow key={s.id} s={s} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)} inst={inst} onChanged={fees.reload} />)}</tbody></table></div>)}
    </Item>
  </>);
}

function FeeRow({ s, open, onToggle, inst, onChanged }) {
  return (<>
    <tr className={clsx('cursor-pointer border-t border-white/[0.05] hover:bg-white/[0.03]', s.isDisabled && 'opacity-50')} onClick={onToggle}>
      <td className="px-4 py-2.5 text-slate-100">{s.name}{s.studentNo && <span className="ml-1.5 text-xs text-slate-500">#{s.studentNo}</span>}{!s.hasPlan && <span className="badge ml-2 bg-white/10 text-slate-400">plan yok</span>}</td>
      <td className="px-4 py-2.5">{s.className ?? '—'}</td><td className="px-4 py-2.5 text-slate-400">{s.parentName ?? '—'}{s.parentPhone && <span className="block text-xs">{s.parentPhone}</span>}</td>
      <td className="num px-4 py-2.5 text-right">{TL(s.total)}</td><td className="num px-4 py-2.5 text-right">{TL(s.paid)}</td><td className="num px-4 py-2.5 text-right">{TL(s.remaining)}</td>
      <td className={clsx('num px-4 py-2.5 text-right', s.overdue > 0 && 'font-semibold text-red-300')}>{s.overdue > 0 ? TL(s.overdue) : '—'}</td><td className="px-4 py-2.5">{day(s.nextDue)}</td>
      <td className="px-4 py-2.5 text-slate-500">{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</td></tr>
    {open && <tr className="border-t border-white/[0.05] bg-white/[0.02]"><td colSpan={9}><Detail id={s.id} inst={inst} onChanged={onChanged} /></td></tr>}
  </>);
}
