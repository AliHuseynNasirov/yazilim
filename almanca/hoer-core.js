// "Saatı dinlə və yaz": müəllim saatı səslə deyir (rəsmi və ya qeyri-rəsmi), şagird rəqəmlə yazır (20:00, 09:30).
// DOM yoxdur — test olunur. Saat funksiyaları uhr-core.js-dən götürülür (orada heç nə dəyişmir).
import { official, informal, dayPartDe, hhmm, takeTimes } from './uhr-core.js';

export { takeTimes, hhmm };

// Müəllimin deyəcəyi cümlə: rəsmi — "Es ist zwanzig Uhr."; qeyri-rəsmi — günün hissəsi ilə: "Es ist halb zehn morgens."
export function spoken(t, form) {
  return form === 'off' ? `Es ist ${official(t)}.` : `Es ist ${informal(t)} ${dayPartDe(t)}.`;
}

// 10 saat üçün forma: 5 rəsmi + 5 qeyri-rəsmi, qarışıq
export function forms(n = 10, rnd = Math.random) {
  const a = Array.from({ length: n }, (_, i) => (i < n / 2 ? 'off' : 'inf'));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Yazılanı oxu: "20:00", "9.30", "09 30", "2000", "930", "20" → dəqiqə (0..1439); alınmasa null
export function parseTyped(s) {
  const x = String(s || '').trim().replace(/\s+/g, ' ');
  let m = x.match(/^(\d{1,2})\s*[:.,h ]\s*(\d{2})$/i) || x.match(/^(\d{1,2})(\d{2})$/);
  let h, mi;
  if (m) {
    h = +m[1];
    mi = +m[2];
  } else if ((m = x.match(/^(\d{1,2})$/))) {
    h = +m[1];
    mi = 0;
  } else return null;
  if (h === 24 && mi === 0) h = 0;
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

// Yoxlama: {ok, az} — səhvdə cavabı AÇMADAN ipucu verir (cavab yalnız 2-ci səhvdən sonra göstərilir)
export function checkTyped(text, t, form) {
  const got = parseTyped(text);
  if (got == null) return { ok: false, az: 'Saatı rəqəmlə yaz, məsələn: 20:00 və ya 09:30.' };
  if (got === t) return { ok: true };
  const gh = Math.floor(got / 60), th = Math.floor(t / 60), gm = got % 60, tm = t % 60;
  if (gm === tm && (gh + 12) % 24 === th) return { ok: false, az: `Dəqiqə düzdür, amma günün hissəsinə qulaq as ("${dayPartDe(t)}"): 24 saatla yaz — günorta/axşam saatlarına 12 əlavə et.` };
  if (gm === tm && (gh % 12) === (th % 12)) return { ok: false, az: `Dəqiqə düzdür, saata yenə qulaq as (günün hissəsi: "${dayPartDe(t)}").` };
  if (form === 'inf' && tm === 30 && gm === 30 && gh % 12 === (th + 1) % 12) return { ok: false, az: '"halb" — NÖVBƏTİ saatın yarısıdır: "halb neun" = 8:30.' };
  if (form === 'inf' && /halb/.test(informal(t)) && gm !== tm) return { ok: false, az: '"halb" sözünə diqqət: "halb neun" = 8:30; "fünf vor halb neun" = 8:25; "fünf nach halb neun" = 8:35.' };
  if (form === 'inf' && /Viertel/.test(informal(t))) return { ok: false, az: '"Viertel nach" = 15 dəqiqə keçir (:15), "Viertel vor" = 15 dəqiqə qalır (:45).' };
  if (form === 'inf' && gm !== tm) return { ok: false, az: '"nach" = keçir (saatdan sonra), "vor" = qalır (növbəti saata). Dəqiqəyə yenə qulaq as.' };
  if (gh === th) return { ok: false, az: 'Saat düzdür, dəqiqəyə yenə qulaq as.' };
  if (gm === tm) return { ok: false, az: 'Dəqiqə düzdür, saata yenə qulaq as.' };
  return { ok: false, az: 'Yenə diqqətlə qulaq as.' };
}
