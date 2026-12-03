import { net } from './api.js';

// Landing simülasyonu: sınav bölümleri (sunucudaki exams.js ile aynı soru sayıları)
export const EST = {
  DGS: { parts: { DGS: { label: 'DGS', sections: [['Matematik', 50], ['Türkçe', 50]] } } },
  SAT: { parts: { SAT: { label: 'SAT', div: Infinity, sat: true, sections: [['Reading & Writing', 54], ['Math', 44]] } } },
  LGS: { parts: { LGS: { label: 'LGS', div: 3, sections: [['Türkçe', 20], ['T.C. İnkılap Tarihi', 10], ['Din Kültürü', 10], ['İngilizce', 10], ['Matematik', 20], ['Fen Bilimleri', 20]] } } },
  YKS: {
    parts: {
      TYT: { label: 'TYT', sections: [['Türkçe', 40], ['Sosyal Bilimler', 20], ['Temel Matematik', 40], ['Fen Bilimleri', 20]] },
      AYT: { label: 'AYT', sections: [['Matematik', 40], ['Fizik', 14], ['Kimya', 13], ['Biyoloji', 13], ['Edebiyat', 24], ['Tarih', 10], ['Coğrafya', 6]] },
    },
  },
};

export const partMax = (sections) => sections.reduce((s, [, m]) => s + m, 0);

// Bölüm netlerinin toplamı. Doğru + yanlış, soru sayısını aşamaz.
export function partNet(sections, answers, div = 4) {
  return sections.reduce((sum, [name, max]) => {
    const a = answers?.[name] ?? { c: 0, w: 0 };
    const c = Math.min(max, Math.max(0, a.c | 0)), w = Math.min(max - c, Math.max(0, a.w | 0));
    return sum + net(c, w, div);
  }, 0);
}

// Yaklaşık puan: 100–500 ölçeğinde doğrusal tahmin. Gerçek puan, sınavın zorluğuna ve ÖSYM standart sapmasına göre değişir.
export const approxScore = (n, max) => 100 + (Math.max(0, n) / max) * 400;
// SAT (Digital SAT): bölüm puanı 200–800, toplam 400–1600. Gerçek sınav modüler/uyarlamalıdır ve ölçekleme her testte değişir;
// bu yalnızca doğru oranından kabaca bir tahmindir. Eşik noktaları (oran → puan) arasında doğrusal ara değer.
const SAT_CURVE = [[0, 200], [0.25, 340], [0.5, 490], [0.75, 640], [0.9, 730], [1, 800]];
export function satSectionScore(correct, max) {
  const p = Math.min(1, Math.max(0, correct / max));
  for (let i = 1; i < SAT_CURVE.length; i++) { const [p1, s1] = SAT_CURVE[i], [p0, s0] = SAT_CURVE[i - 1]; if (p <= p1) return Math.round((s0 + ((p - p0) / (p1 - p0)) * (s1 - s0)) / 10) * 10; }
  return 800;
}
export const satTotal = (reading, math) => satSectionScore(reading, 54) + satSectionScore(math, 44);
// YKS yerleştirme: TYT %40 + AYT %60 (yaklaşık)
export const blendYks = (tyt, ayt) => tyt * 0.4 + ayt * 0.6;
