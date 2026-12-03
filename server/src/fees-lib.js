// Ücret hesapları (saf fonksiyonlar, DB'siz test edilir). Tutarlar kuruş (tamsayı) üzerinden hesaplanır: kayan nokta hatası olmaz.
const kurus = (n) => Math.round(Number(n) * 100);
export const fromKurus = (k) => k / 100;

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

// ISO tarihe n ay ekler; gün ayın sonunu aşarsa ayın son gününe çekilir (31 Ocak + 1 ay = 28/29 Şubat)
export function addMonths(isoDate, n) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const t = m - 1 + n, yy = y + Math.floor(t / 12), mm = ((t % 12) + 12) % 12;
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return iso(yy, mm, Math.min(d, last));
}

// Toplam ücreti n eşit taksite böler; kuruş farkı son taksite eklenir. Vade yoksa (firstDue null) taksitlerin vadesi null kalır.
export function schedule(total, n, firstDue) {
  const T = kurus(total), cnt = Math.max(1, n | 0), base = Math.floor(T / cnt);
  return Array.from({ length: cnt }, (_, i) => ({
    seq: i + 1, due: firstDue ? addMonths(firstDue, i) : null,
    amount: fromKurus(i === cnt - 1 ? T - base * (cnt - 1) : base),
  }));
}

// Tahsilatları taksitlere sırayla dağıtır (en eskiye önce) ve durumu hesaplar.
// today: 'YYYY-MM-DD'. overdue: vadesi geçmiş taksitlerin ödenmemiş toplamı.
export function standing({ total, installments, firstDue, paid, today }) {
  const sch = schedule(total, installments, firstDue);
  let left = kurus(paid), overdueK = 0, nextDue = null, dueSoFarK = 0;
  const rows = sch.map(s => {
    const a = kurus(s.amount), cover = Math.min(a, left); left -= cover;
    const rest = a - cover, late = !!s.due && s.due < today;
    if (late) { dueSoFarK += a; overdueK += rest; }
    if (rest > 0 && !late && !nextDue && s.due) nextDue = s.due;
    return { ...s, paid: fromKurus(cover), rest: fromKurus(rest), status: rest === 0 ? 'paid' : late ? 'late' : 'open' };
  });
  const totalK = kurus(total), paidK = kurus(paid);
  return { schedule: rows, total: fromKurus(totalK), paid: fromKurus(paidK), remaining: fromKurus(Math.max(0, totalK - paidK)),
    overdue: fromKurus(overdueK), nextDue, overpaid: paidK > totalK ? fromKurus(paidK - totalK) : 0 };
}

// "1.250,50 TL" → "Binikiyüzelli Türk Lirası Elli Kuruş" (makbuzda tutarın yazıyla gösterimi)
const ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
const three = (n) => { const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), o = n % 10; return [h ? (h > 1 ? ONES[h] + ' ' : '') + 'yüz' : '', TENS[t], ONES[o]].filter(Boolean).join(' '); };
export function moneyWords(amount) {
  const k = kurus(amount), lira = Math.floor(k / 100), kr = k % 100;
  const groups = ['', 'bin', 'milyon', 'milyar'];
  let n = lira; const words = [];
  for (let i = 0; n > 0 && i < groups.length; i++, n = Math.floor(n / 1000)) {
    const g = n % 1000; if (!g) continue;
    words.unshift([i === 1 && g === 1 ? '' : three(g), groups[i]].filter(Boolean).join(' '));
  }
  const title = (s) => s.split(' ').map(w => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1)).join(' ');
  const parts = [];
  if (lira > 0 || kr === 0) parts.push(title(words.join(' ') || 'sıfır') + ' Türk Lirası');
  if (kr > 0) parts.push(title(three(kr)) + ' Kuruş');
  return parts.join(' ');
}
