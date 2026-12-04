// "Wie spät ist es?" — saatın rəsmi və qeyri-rəsmi deyilişi. DOM yoxdur — test olunur.
//
// Hovuz: günün bütün saatları 5 dəqiqə addımla (00:00 … 23:55 = 288 saat). Hər dərsdə 10 saat, təkrarsız;
// hamısı soruşulandan sonra hovuz yenidən başlayır.
import { wordsToDigits } from './anmeldung-core.js';
import { germanNumber } from './numbers-core.js';

export const ALL_TIMES = Array.from({ length: 288 }, (_, i) => i * 5); // gün ərzində dəqiqə
export const hhmm = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

// ---------- almanca ----------
const hourWord = (h) => (h === 1 ? 'eins' : germanNumber(h)); // qeyri-rəsmi: eins, zwei … zwölf
const h12 = (h) => h % 12 || 12;
export function official(t) {
  const h = Math.floor(t / 60), m = t % 60;
  const hw = h === 1 ? 'ein' : germanNumber(h);
  return `${hw} Uhr${m ? ` ${germanNumber(m)}` : ''}`; // achtzehn Uhr dreißig · ein Uhr · null Uhr fünf
}
export function informal(t) {
  const h = Math.floor(t / 60), m = t % 60;
  const H = hourWord(h12(h)), N = hourWord(h12(h + 1));
  switch (m) {
    case 0: return H === 'eins' ? 'ein Uhr' : `${H} Uhr`; // 13:00 = ein Uhr ("eins Uhr" deyilmir)
    case 15: return `Viertel nach ${H}`;
    case 25: return `fünf vor halb ${N}`;
    case 30: return `halb ${N}`;
    case 35: return `fünf nach halb ${N}`;
    case 45: return `Viertel vor ${N}`;
    default: return m < 30 ? `${germanNumber(m)} nach ${H}` : `${germanNumber(60 - m)} vor ${N}`;
  }
}
// eyni saatın başqa düzgün qeyri-rəsmi forması (varsa)
export function informalAlt(t) {
  const h = Math.floor(t / 60), m = t % 60;
  const H = hourWord(h12(h)), N = hourWord(h12(h + 1));
  return { 20: `zehn vor halb ${N}`, 25: `fünfundzwanzig nach ${H}`, 35: `fünfundzwanzig vor ${N}`, 40: `zehn nach halb ${N}` }[m] || null;
}
// günün hissəsi (almanca, qeyri-rəsmi əlavə)
export function dayPartDe(t) {
  const h = Math.floor(t / 60);
  return h < 5 ? 'nachts' : h < 10 ? 'morgens' : h < 12 ? 'vormittags' : h < 14 ? 'mittags' : h < 17 ? 'nachmittags' : h < 22 ? 'abends' : 'nachts';
}

// ---------- azərbaycanca təsvir ("axşam yeddinin yarısı") ----------
const AZ = ['', 'bir', 'iki', 'üç', 'dörd', 'beş', 'altı', 'yeddi', 'səkkiz', 'doqquz', 'on', 'on bir', 'on iki'];
const AZ_GEN = ['', 'birin', 'ikinin', 'üçün', 'dördün', 'beşin', 'altının', 'yeddinin', 'səkkizin', 'doqquzun', 'onun', 'on birin', 'on ikinin'];
const AZ_DAT = ['', 'birə', 'ikiyə', 'üçə', 'dördə', 'beşə', 'altıya', 'yeddiyə', 'səkkizə', 'doqquza', 'ona', 'on birə', 'on ikiyə'];
const AZ_MIN = { 5: 'beş', 10: 'on', 15: 'on beş', 20: 'iyirmi', 25: 'iyirmi beş' };
export function dayPartAz(t) {
  const h = Math.floor(t / 60);
  return h < 5 ? 'gecə' : h < 11 ? 'səhər' : h < 14 ? 'günorta' : h < 17 ? 'gündüz' : h < 22 ? 'axşam' : 'gecə';
}
export function azDescribe(t) {
  const h = Math.floor(t / 60), m = t % 60;
  const H = h12(h), N = h12(h + 1);
  const p = dayPartAz(t);
  if (m === 0) return `${p} saat ${AZ[H]}`;
  if (m === 30) return `${p} ${AZ_GEN[N]} yarısı`;
  // bizdəki kimi: növbəti saata görə — 20:25 = doqquza iyirmi beş dəqiqə işləyir (20:30 = doqquzun yarısı)
  if (m < 30) return `${p} ${AZ_DAT[N]} ${AZ_MIN[m]} dəqiqə işləyir`;
  return `${p} ${AZ_DAT[N]} ${AZ_MIN[60 - m]} dəqiqə qalır`;
}

// ---------- yoxlama ----------
export function norm(s) {
  return wordsToDigits(
    String(s || '')
      .toLowerCase()
      .replace(/ß/g, 'ss')
      .replace(/[.,!?;:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .replace(/ä|ae/g, 'a')
    .replace(/ö|oe/g, 'o')
    .replace(/ü|ue/g, 'u')
    .replace(/(\d+)\s*:\s*(\d+)/g, '$1 uhr $2')
    .replace(/\s+/g, ' ')
    .trim();
}
const INFORMAL_WORDS = /\b(halb|viertel|nach|vor)\b/;

// Qeyri-rəsmi ifadəni dəqiqəyə çevir (12 saat üzrə, 0..719). Tanınmasa null.
export function parseInformal(text) {
  const n = norm(text)
    .replace(/\b(es ist|jetzt|genau|ungefahr|punkt|morgens|fruh|vormittags|mittags|nachmittags|abends|nachts|in der nacht|am abend|am morgen|am nachmittag|am mittag|am vormittag|in der fruh)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const H = (x) => ((+x % 12) * 60);
  let m;
  if ((m = n.match(/\b(\d+) (nach|vor) halb (\d+)\b/))) return (H(m[3]) - 30 + (m[2] === 'nach' ? +m[1] : -+m[1]) + 720) % 720;
  if ((m = n.match(/\bhalb (\d+)\b/))) return (H(m[1]) - 30 + 720) % 720;
  if ((m = n.match(/\b(?:3 |drei ?)viertel (\d+)\b/))) return (H(m[1]) - 15 + 720) % 720;
  if ((m = n.match(/\bviertel (nach|vor) (\d+)\b/))) return (H(m[2]) + (m[1] === 'nach' ? 15 : -15) + 720) % 720;
  if ((m = n.match(/\b(\d+) (nach|vor) (\d+)\b/))) return (H(m[3]) + (m[2] === 'nach' ? +m[1] : -+m[1]) + 720) % 720;
  if ((m = n.match(/^(\d+)( uhr)?$/))) return +m[1] <= 12 ? H(m[1]) : null;
  return null;
}
// Rəsmi: "achtzehn Uhr dreißig" → dəqiqə (0..1439). Tanınmasa null.
export function parseOfficial(text) {
  const n = norm(text).replace(/\b(es ist|jetzt|genau)\b/g, ' ').replace(/\s+/g, ' ').trim();
  let m;
  if ((m = n.match(/\b(\d+) uhr(?: (\d+))?\b/))) {
    const h = +m[1] === 24 ? 0 : +m[1], mi = m[2] ? +m[2] : 0;
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }
  if ((m = n.match(/^(\d+) (\d+)$/))) {
    const h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59) return null;
    return h * 60 + mi;
  }
  return null;
}

// 1) Rəsmi forma
export function checkOfficial(text, t) {
  const want = official(t);
  const n = norm(text);
  if (INFORMAL_WORDS.test(n)) return { ok: false, az: `Bu qeyri-rəsmi formadır. Əvvəl RƏSMİ formada de (24 saat): "${want}".` };
  const got = parseOfficial(text);
  if (got == null) return { ok: false, az: `Rəsmi forma: saat + "Uhr" + dəqiqə: "${want}".` };
  if (got === t) return { ok: true };
  const gh = Math.floor(got / 60), th = Math.floor(t / 60);
  if (got % 60 === t % 60 && gh % 12 === th % 12) return { ok: false, az: `Rəsmi formada 24 saat işlənir: ${hhmm(t)} = "${want}" ("${official(got)}" — ${hhmm(got)} olur).` };
  if (gh === th) return { ok: false, az: `Dəqiqə düz deyil: ${hhmm(t)} = "${want}".` };
  return { ok: false, az: `Saat düz deyil: ${hhmm(t)} = "${want}" (sən dedin: ${hhmm(got)}).` };
}
// 2) Qeyri-rəsmi forma
export function checkInformal(text, t) {
  const alt = informalAlt(t);
  const want = alt ? `${informal(t)}" və ya "${alt}` : informal(t);
  const n = norm(text);
  if (/\buhr \d+\b/.test(n) || (/\b(0|1[3-9]|2\d)\b/.test(n) && !INFORMAL_WORDS.test(n))) return { ok: false, az: `Bu rəsmi formadır. İndi QEYRİ-RƏSMİ de (1–12 ilə): "${want}".` };
  if (/\b\d+ halb\b/.test(n)) return { ok: false, az: `"halb" saatdan əvvəl gəlir: "${want}".` };
  const got = parseInformal(text);
  if (got == null) return { ok: false, az: `Qeyri-rəsmi forma: "${want}".` };
  if (got === t % 720) return { ok: true };
  const m = t % 60;
  // ən çox edilən səhv: "halb" ilə cari saat (6:30 = halb sechs deyil, halb sieben)
  if (/\bhalb\b/.test(n) && (got + 60) % 720 === t % 720) return { ok: false, az: `"halb" — NÖVBƏTİ saatın yarısıdır (azərbaycancadakı kimi): ${hhmm(t)} = "${want}".` };
  if (/\bviertel\b/.test(n) && (m === 15 || m === 45)) return { ok: false, az: `${m === 15 ? '15 dəqiqə keçib → "Viertel nach"' : '15 dəqiqə qalıb → "Viertel vor"'} + saat: "${want}".` };
  if (/\b(nach|vor)\b/.test(n)) return { ok: false, az: `"nach" = keçir, "vor" = qalır. ${hhmm(t)} = "${want}".` };
  return { ok: false, az: `Saat düz deyil: ${hhmm(t)} = "${want}".` };
}

// ---------- hovuz və dərs ----------
function shuffle(a, rnd) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// pool: {left: [...], cycle, asked}; 10 təkrarsız saat götür, bitəndə yeni dövrə
export function takeTimes(pool, n = 10, rnd = Math.random) {
  const p = pool && Array.isArray(pool.left) ? { ...pool, left: pool.left.slice() } : { left: shuffle(ALL_TIMES, rnd), cycle: 1, asked: 0 };
  const out = [];
  while (out.length < n) {
    if (!p.left.length) {
      p.left = shuffle(ALL_TIMES.filter((x) => !out.includes(x)), rnd);
      p.cycle = (p.cycle || 1) + 1;
      p.asked = 0;
    }
    out.push(p.left.shift());
    p.asked = (p.asked || 0) + 1;
  }
  return { times: out, pool: p };
}
// 5 rəqəmlə (18:30), 5 azərbaycanca təsvirlə (axşam yeddinin yarısı) — növbə ilə
export const kinds = (n = 10) => Array.from({ length: n }, (_, i) => (i % 2 ? 'az' : 'digit'));
