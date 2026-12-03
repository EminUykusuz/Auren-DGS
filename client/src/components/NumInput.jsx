import { useEffect, useState } from 'react';

// Sayı alanı: yazarken boş bırakılabilir (baştaki 0 silinebilir), baştaki sıfırlar atılır, odaklanınca içerik seçilir.
// Üst bileşene her zaman sınırlar içinde bir sayı verir; boşken min döner. Odak çıkınca metin sayıya oturur.
export default function NumInput({ value, onChange, min = 0, max = Infinity, ...rest }) {
  const parse = (t) => { if (t === '') return min; const n = parseInt(t, 10); return Math.min(max, Math.max(min, Number.isFinite(n) ? n : min)); };
  const [text, setText] = useState(String(value ?? min));
  useEffect(() => { if (parse(text) !== value) setText(String(value ?? min)); }, [value]); // eslint-disable-line
  const change = (e) => {
    let t = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    const n = parse(t); if (t !== '' && String(n) !== t) t = String(n);   // üst sınırı aşan yazım sınıra çekilir
    setText(t); if (n !== value) onChange(n);
  };
  return <input {...rest} type="text" inputMode="numeric" autoComplete="off" value={text} onChange={change} onFocus={e => e.target.select()} onBlur={() => setText(String(value ?? min))} />;
}
