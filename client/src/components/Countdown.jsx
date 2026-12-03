import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { get } from '../lib/api.js';
import { Item } from './ui.jsx';
import { useExam } from '../store.js';

// Kullanıcı tarih girmediyse tahmini tarih: DGS → bir sonraki 19 Temmuz, YKS → Haziran'ın 3. cumartesi, LGS → Haziran'ın 2. cumartesi, SAT → bir sonraki SAT cumartesisi; ÖSYM kesin tarihi açıklayınca Ayarlar'dan güncellenir
function estimate(mode, now = new Date()) {
  if (mode === 'SAT') {   // SAT yılda ~7 kez, hep cumartesi: Mart 2., Mayıs 1., Haziran 1., Ağustos 4., Ekim 1., Kasım 1., Aralık 1. cumartesi (tahmini; kesin tarih Ayarlar'dan girilir)
    const nth = (y, m, n) => { const d = new Date(y, m, 1); d.setDate(1 + ((6 - d.getDay() + 7) % 7) + (n - 1) * 7); return d; };
    const y = now.getFullYear();
    return [y, y + 1].flatMap(yy => [[2, 2], [4, 1], [5, 1], [7, 4], [9, 1], [10, 1], [11, 1]].map(([m, n]) => nth(yy, m, n))).find(d => d > now);
  }
  const at = y => { if (mode === 'DGS') return new Date(y, 6, 19); if (mode === 'LGS') { const l = new Date(y, 5, 1); l.setDate(1 + ((6 - l.getDay() + 7) % 7) + 7); return l; } const d = new Date(y, 5, 1); d.setDate(1 + ((6 - d.getDay() + 7) % 7) + 14); return d; };
  const t = at(now.getFullYear()); return t > now ? t : at(now.getFullYear() + 1);
}
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };   // yerel gece yarısı
const pad = n => String(n).padStart(2, '0');

export default function Countdown() {
  const mode = useExam(s => s.mode);
  const [date, setDate] = useState(undefined);   // undefined: yükleniyor, null: tarih girilmemiş
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { get('/profile').then(p => setDate(p.examDates?.[mode] ?? null)).catch(() => setDate(null)); }, [mode]);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);

  if (date === undefined) return <div className="card min-h-[132px]" role="status" aria-label="Yükleniyor" />;
  const target = date ? parse(date) : estimate(mode, now);
  const ms = target - now, over = ms <= 0;
  const s = Math.max(0, Math.floor(ms / 1000));
  const cells = [['Gün', Math.floor(s / 86400)], ['Saat', Math.floor(s / 3600) % 24], ['Dakika', Math.floor(s / 60) % 60], ['Saniye', s % 60]];
  const label = target.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <Item className="card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="stat-label flex items-center gap-2"><CalendarClock size={13} className="text-cyan2" /> {mode}'ye kalan zaman</div>
        <div className="text-xs text-slate-500">{label}{!date && ' · tahmini'} · <Link to="/ayarlar" className="text-cyan2">{date ? 'Değiştir' : 'Kesin tarihi gir'}</Link></div>
      </div>
      {over ? <p className="py-4 text-center text-lg font-semibold text-slate-50">Sınav günü geldi, başarılar! 🍀</p> : (
        <div className="grid grid-cols-4 gap-2 sm:gap-3" role="timer" aria-label={`Sınava ${cells[0][1]} gün ${cells[1][1]} saat ${cells[2][1]} dakika kaldı`}>
          {cells.map(([l, v], i) => (
            <div key={l} className="rounded-2xl border border-white/[0.06] bg-white/[0.03] py-3 text-center">
              <div aria-hidden="true" className={`num text-3xl font-semibold tracking-tight sm:text-4xl ${i === 0 ? 'text-accent' : 'text-slate-50'}`}>{i === 0 ? v : pad(v)}</div>
              <div aria-hidden="true" className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-400">{l}</div>
            </div>))}
        </div>)}
    </Item>
  );
}
