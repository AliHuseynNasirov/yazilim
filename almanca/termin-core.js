// "Termine machen" (Das Leben A1, 5-ci bölmə): günün hissələri + telefonla termin danışığı (rollar növbə ilə).
// DOM yoxdur — test olunur. Saat funksiyaları uhr-core.js-dən götürülür (orada heç nə dəyişmir).
import { official, informal, parseOfficial, parseInformal, norm as unorm } from './uhr-core.js';

// ---------- günün hissələri (kitab: 1a) ----------
export const PARTS = [
  { k: 'morgen', de: 'am Morgen', az: 'səhər', from: 300, to: 540, greet: 'Guten Morgen' },
  { k: 'vormittag', de: 'am Vormittag', az: 'günortadan əvvəl', from: 540, to: 720, greet: 'Guten Morgen' },
  { k: 'mittag', de: 'am Mittag', az: 'günorta', from: 720, to: 840, greet: 'Guten Tag' },
  { k: 'nachmittag', de: 'am Nachmittag', az: 'günortadan sonra', from: 840, to: 1080, greet: 'Guten Tag' },
  { k: 'abend', de: 'am Abend', az: 'axşam', from: 1080, to: 1320, greet: 'Guten Abend' },
  { k: 'nacht', de: 'in der Nacht', az: 'gecə', from: 1320, to: 300, greet: 'Gute Nacht' },
];
export const partOf = (t) => PARTS.find((p) => (p.from < p.to ? t >= p.from && t < p.to : t >= p.from || t < p.to));
export const hhmm = (t) => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ä|ae/g, 'a')
    .replace(/ö|oe/g, 'o')
    .replace(/ü|ue/g, 'u')
    .replace(/[^a-z0-9: ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const has = (t, re) => re.test(norm(t));

// ---------- günlər ----------
export const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const DAYS_AZ = ['bazar ertəsi', 'çərşənbə axşamı', 'çərşənbə', 'cümə axşamı', 'cümə', 'şənbə'];
const DAY_RE = DAYS.map((d) => new RegExp(norm(d)));
export function dayPhrase(day, sc) {
  if (day === sc.today) return 'heute';
  if (day === sc.today + 1) return 'morgen';
  return `am ${DAYS[day]}`;
}
// mətndən gün: həftənin günü, "heute", "morgen" (Guten Morgen / am Morgen deyil)
export function parseDay(text, sc) {
  const n = norm(text).replace(/guten morgen/g, ' ').replace(/\bam morgen\b/g, ' ');
  for (let i = 0; i < DAYS.length; i++) if (DAY_RE[i].test(n)) return i;
  if (/\bheute\b/.test(n)) return sc.today;
  if (/\bmorgen\b/.test(n) && sc.today + 1 < DAYS.length) return sc.today + 1;
  return null;
}
export function parsePart(text) {
  const n = norm(text).replace(/guten morgen|guten tag|guten abend|gute nacht/g, ' ');
  if (/vormittag/.test(n)) return 'vormittag';
  if (/nachmittag/.test(n)) return 'nachmittag';
  if (/mittag/.test(n)) return 'mittag';
  if (/abend/.test(n)) return 'abend';
  if (/\bam morgen\b|\bmorgens\b|morgen fruh/.test(n)) return 'morgen';
  return null;
}
// "um 17:15" / "um siebzehn Uhr fünfzehn" / "um Viertel nach drei" / "um kurz vor vier" → dəqiqə; approx — "kurz vor/nach"
export function parseClock(text) {
  const raw = String(text || '');
  const m = raw.match(/\bum\b([^?!.]*)/i);
  if (!m) return null;
  const seg = m[1].trim();
  const n = unorm(seg);
  let k = n.match(/\bkurz (vor|nach) (\d+)\b/);
  if (k) {
    const h = +k[2] % 12;
    return { t: (h * 60 + (k[1] === 'vor' ? -3 : 3) + 720) % 720, h12: true, approx: true };
  }
  const off = parseOfficial(seg.replace(/\b(am|heute|morgen|vormittag|nachmittag|abend|bitte|passt|das|geht|es)\b.*$/i, '').trim());
  if (off != null) return { t: off, h12: false };
  const inf = parseInformal(seg.split(/\b(am|heute|passt|geht|bitte)\b/i)[0]);
  if (inf != null) return { t: inf, h12: true };
  return null;
}
// 12 saatlıq saatı gündüz saatına çevir (7:00–20:59)
const to24 = (c) => (!c ? null : !c.h12 ? c.t : c.t < 7 * 60 ? c.t + 720 : c.t);
export const sameSlot = (a, b) => a && b && a.day === b.day && Math.abs(a.t - b.t) <= (a.approx || b.approx ? 6 : 0);
export function timePhrase(t, style) {
  return style === 'inf' ? `um ${informal(t)}` : `um ${official(t)}`;
}
export const slotPhrase = (s, sc, style = 'off') => `${dayPhrase(s.day, sc)} ${timePhrase(s.t, style)}`;
// "Dann bis Freitag um …" ("bis"-dən sonra "am" yoxdur)
export const bisPhrase = (s, sc, style = 'off') => `${s.day === sc.today ? 'heute' : s.day === sc.today + 1 ? 'morgen' : DAYS[s.day]} ${timePhrase(s.t, style)}`;
export const slotAz = (s, sc) => `${s.day === sc.today ? 'bu gün' : s.day === sc.today + 1 ? 'sabah' : DAYS_AZ[s.day]} (${DAYS[s.day]}) ${hhmm(s.t)}`;

// ---------- formalar (yadda qalsın) ----------
export const REQS = [
  { k: 'hatte', de: 'Ich hätte gern einen Termin.', re: /hatte gerne? (einen|noch einen)? ?termin/ },
  { k: 'mochte', de: 'Ich möchte einen Termin.', re: /mochte (gerne? )?(einen|noch einen)? ?termin/ },
  { k: 'haben', de: 'Haben Sie noch einen Termin …?', re: /haben sie (noch )?(einen )?termin|habt ihr (noch )?(einen )?termin|hast du (noch )?(einen )?termin/ },
  { k: 'konnen', de: 'Können Sie / Kannst du … ?', re: /\b(konnen sie|kannst du)\b/ },
];
export const RESPS = [
  { k: 'passt', de: 'Ja, das passt.', re: /\bja\b[a-z ]*\bdas passt\b|\bder termin passt\b|\bdas passt (gut|prima|super)\b/ },
  { k: 'geht', de: 'Ja, das geht.', re: /\bja\b[a-z ]*\bdas geht\b(?! leider nicht)(?! nicht)/ },
  { k: 'gehtNicht', de: 'Nein, das geht leider nicht.', re: /das geht (leider )?nicht/ },
  { k: 'passtNicht', de: 'Nein, das passt leider nicht.', re: /das passt (leider )?nicht/ },
  { k: 'aber', de: 'Nein, aber geht es am … um …?', re: /\baber (geht es|passt es|konnen sie|kannst du|vielleicht)\b|\bgeht es (auch )?(am|um|heute|morgen)\b/ },
];
const isYes = (t) => (has(t, /\bja\b|\bprima\b|\bgut\b|\bsuper\b|\bokay\b|\bok\b/) || has(t, /\bdas (passt|geht)\b/)) && !has(t, /\bnicht\b|\bnein\b/);
const isNo = (t) => has(t, /\bnein\b|\bnicht\b|\bleider\b/);
export const usedReqs = (t) => REQS.filter((r) => has(t, r.re)).map((r) => r.k);
export const usedResps = (t) => RESPS.filter((r) => has(t, r.re)).map((r) => r.k);

// ---------- dərsin elementləri ----------
const NAMES = ['Herr Weber', 'Frau Gómez', 'Herr Schneider', 'Frau Keller', 'Herr Aydın', 'Frau Novak', 'Herr Braun', 'Frau Schulz'];
const pick = (a, rnd) => a[Math.floor(rnd() * a.length) % a.length];
const rint = (a, b, rnd) => a + Math.floor(rnd() * (b - a + 1));
const shuffle = (a, rnd) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
// zəng vaxtı (salam üçün): səhər / günortadan əvvəl / günorta / günortadan sonra / axşam
const callTime = (rnd) => pick([rint(7, 8, rnd) * 60 + 15, rint(9, 11, rnd) * 60 + 30, 12 * 60 + 45, rint(14, 17, rnd) * 60 + 10, rint(18, 19, rnd) * 60 + 20], rnd);
const SLOT_TIMES = [8 * 60 + 30, 9 * 60 + 10, 10 * 60 + 30, 11 * 60 + 15, 12 * 60, 15 * 60 + 15, 15 * 60 + 30, 15 * 60 + 45, 16 * 60 + 50, 17 * 60 + 15, 18 * 60];

export function newLesson(rnd = Math.random) {
  // 1) günün hissələri — hər birindən bir saat
  // 6 sualın yarısı rəsmi ("Es ist zehn Uhr fünfzehn"), yarısı qeyri-rəsmi ("Es ist Viertel nach zehn") saatla
  const styles = shuffle(['off', 'off', 'off', 'inf', 'inf', 'inf'], rnd);
  const tz = shuffle(PARTS, rnd).map((p, i) => {
    const span = (p.to - p.from + 1440) % 1440;
    const t = (p.from + 30 + Math.floor(rnd() * Math.max(1, span / 5 - 12)) * 5) % 1440;
    return { kind: 'tz', t, style: styles[i] };
  });
  // 2) zənglər: müştəri / ofis növbə ilə
  const calls = [];
  for (let k = 0; k < 4; k++) {
    const today = rint(0, 3, rnd);
    const now = callTime(rnd);
    if (k % 2 === 0) {
      // şagird müştəridir: 2 boş vaxt pəncərəsi
      const days = shuffle([0, 1, 2, 3, 4, 5].filter((d) => d >= today), rnd).slice(0, 2);
      const free = days.map((day, i) => (i % 2 ? { day, from: 9 * 60, to: 12 * 60 } : { day, from: 14 * 60, to: 18 * 60 }));
      const fits = rnd() < 0.4;
      let offer;
      if (fits) {
        const w = free[0];
        offer = { day: w.day, t: pick(SLOT_TIMES.filter((x) => x >= w.from && x < w.to), rnd) };
      } else {
        const busyDay = [0, 1, 2, 3, 4, 5].find((d) => d >= today && !days.includes(d));
        offer = { day: busyDay != null ? busyDay : free[0].day, t: busyDay != null ? pick(SLOT_TIMES, rnd) : free[0].from === 540 ? 15 * 60 + 30 : 10 * 60 + 30 };
      }
      calls.push({ kind: 'cust', today, now, free, offer, style: rnd() < 0.5 ? 'off' : 'inf', step: 'intro' });
    } else {
      // şagird ofisdədir: termin dəftərində 4 boş vaxt
      const book = shuffle([0, 1, 2, 3, 4, 5].filter((d) => d >= today), rnd)
        .slice(0, 4)
        .map((day) => ({ day, t: pick(SLOT_TIMES, rnd) }));
      const accept = rnd() < 0.4;
      const inBook = rnd() < 0.5;
      calls.push({ kind: 'rec', today, now, book, caller: pick(NAMES, rnd), req: pick(REQS, rnd).de, accept, counterInBook: inBook, style: rnd() < 0.5 ? 'off' : 'inf', step: 'phone' });
    }
  }
  return [...tz, ...calls];
}

// ---------- addımlar ----------
const greetOf = (t) => partOf(t).greet;
const GREET_RE = { 'Guten Morgen': /guten morgen/, 'Guten Tag': /guten tag/, 'Guten Abend': /guten abend/, 'Gute Nacht': /gute nacht/ };
function greetCheck(text, t) {
  const g = greetOf(t);
  if (has(text, GREET_RE[g])) return null;
  const said = Object.keys(GREET_RE).find((k) => has(text, GREET_RE[k]));
  return said ? `Saat ${hhmm(t)} — ${partOf(t).de} (${partOf(t).az}): "${g}!" ("${said}" yox).` : `Salamla başla: saat ${hhmm(t)} — "${g}!"`;
}
// müəllimin ilk sözü (null — şagird başlayır)
export function opening(it) {
  if (it.kind === 'tz') return `Es ist ${it.style === 'inf' ? informal(it.t) : official(it.t)}. Welche Tageszeit ist das? Und wie grüßt man?`;
  if (it.kind === 'cust') return `Friseur Haareszeiten, ${greetOf(it.now).replace('Guten', 'guten')}.`;
  return 'Ring, ring!';
}
// tapşırıq [az, nümunə]
export function task(it) {
  const sc = it;
  switch (it.kind) {
    case 'tz': {
      const p = partOf(it.t);
      return [`Saat ${hhmm(it.t)}: günün hissəsini və salamı de.`, `Das ist ${p.de}. ${p.greet}!`];
    }
    case 'cust':
      if (it.step === 'intro') return [`Sən zəng edirsən. Salam ver (saat ${hhmm(it.now)}), adını de və termin istə.`, `${greetOf(it.now)}. Hier ist Ali Aliyev. Ich hätte gern einen Termin.`];
      if (it.step === 'reply') {
        const fits = fitsFree(it.offer, it.free);
        const az = 'Təklifə qulaq as və təqviminə bax: uyğundursa razılaş, deyilsə imtina et və başqa vaxt təklif et.';
        return fits ? [az, 'Ja, das passt.'] : [az, `Nein, das geht leider nicht. Aber geht es ${slotPhrase({ day: it.free[0].day, t: it.free[0].from + 60 }, sc)}?`];
      }
      if (it.step === 'accept') return ['Vaxt sənə uyğundur — razılaş.', 'Ja, prima. Der Termin passt.'];
      if (it.step === 'bye') return ['Sağollaş.', 'Danke. Tschüss!'];
      break;
    case 'rec':
      if (it.step === 'phone') return [`Telefon zəng çalır — sən "Friseur Haareszeiten"-dəsən. Saat ${hhmm(it.now)}: telefonu aç.`, `Friseur Haareszeiten, ${greetOf(it.now).replace('Guten', 'guten')}.`];
      if (it.step === 'offer') return ['Termin dəftərinə bax və boş vaxt təklif et (sual kimi).', `Passt es ${slotPhrase(it.book[0], sc)}?`];
      if (it.step === 'reply') return it.counter && inBook(it.counter, it.book) ? ['Müştərinin istədiyi vaxta qulaq as və dəftərə bax: boşdursa razılaş, deyilsə imtina et və başqa boş vaxt təklif et.', 'Ja, das geht.'] : ['Müştərinin istədiyi vaxta qulaq as və dəftərə bax: boşdursa razılaş, deyilsə imtina et və başqa boş vaxt təklif et.', `Nein, das passt leider nicht. Aber geht es ${slotPhrase(it.book.find((b) => !it.counter || b.day !== it.counter.day || b.t !== it.counter.t), sc)}?`];
      if (it.step === 'confirm') return ['Termini təsdiqlə və sağollaş.', `Dann bis ${bisPhrase(it.agreed, sc)}, ${it.caller}. Auf Wiederhören!`];
      break;
  }
  return ['', ''];
}
const fitsFree = (s, free) => free.some((w) => w.day === s.day && s.t >= w.from && s.t < w.to);
const inBook = (s, book) => book.some((b) => sameSlot(b, s));
// şagirdin təklifi: gün + (saat və ya günün hissəsi)
function proposal(text, sc) {
  const day = parseDay(text, sc);
  const c = parseClock(text);
  const part = parsePart(text);
  return { day, t: to24(c), approx: c && c.approx, part };
}
const partWindow = (k) => PARTS.find((p) => p.k === k);

// Şagirdin cavabı → {ok, az?, say?, done?, used:{req:[], resp:[]}}
export function answer(it, text) {
  const used = { req: usedReqs(text), resp: usedResps(text) };
  const R = (o) => ({ used, ...o });
  const sc = it;
  if (it.kind === 'tz') {
    const p = partOf(it.t);
    const gotPart = parsePart(text) || (has(text, /\bnacht\b/) && !has(text, /gute nacht/) ? 'nacht' : has(text, /in der nacht/) ? 'nacht' : null);
    if (gotPart !== p.k) return R({ ok: false, az: `${hhmm(it.t)} — ${p.de} (${p.az}): ${PARTS.map((x) => `${x.de} ${hhmm(x.from)}–${hhmm(x.to)}`).join(' · ')}.` });
    if (!has(text, GREET_RE[p.greet])) return R({ ok: false, az: `${p.de} belə salamlaşırıq: "${p.greet}!"` });
    return R({ ok: true, done: true });
  }
  if (it.kind === 'cust') {
    if (it.step === 'intro') {
      const g = greetCheck(text, it.now);
      if (g) return R({ ok: false, az: g });
      if (!used.req.length) return R({ ok: false, az: 'Termin istə: "Ich hätte gern einen Termin." / "Ich möchte einen Termin." / "Haben Sie noch einen Termin?"' });
      const nm = String(text).match(/(?:hier ist|ich bin|mein name ist|ich heisse|ich heiße)\s+([A-ZÄÖÜa-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß]+)?)/i);
      it.name = nm ? nm[1] : null;
      it.step = 'reply';
      return R({ ok: true, say: `Einen Moment, bitte … Passt es ${slotPhrase(it.offer, sc, it.style)}?` });
    }
    if (it.step === 'reply') {
      const fits = fitsFree(it.offer, it.free);
      if (fits) {
        if (isNo(text)) return R({ ok: false, az: `Kartına bax: ${slotAz(it.offer, sc)} — boşsan. Razılaş: "Ja, das passt." / "Ja, das geht."` });
        if (!isYes(text)) return R({ ok: false, az: 'Razılaş: "Ja, das passt." və ya "Ja, das geht."' });
        it.agreed = it.offer;
        it.step = 'bye';
        return R({ ok: true, say: `Prima. Dann bis ${bisPhrase(it.agreed, sc, it.style)}${it.name ? `, ${it.name}` : ''}. Auf Wiederhören!` });
      }
      if (isYes(text) && !isNo(text)) return R({ ok: false, az: `Kartına bax: ${slotAz(it.offer, sc)} — o vaxt məşğulsan. "Nein, das geht leider nicht. Aber geht es am … um …?"` });
      const p = proposal(text, sc);
      if (p.day == null || (p.t == null && !p.part)) return R({ ok: false, az: 'İmtina et və başqa vaxt təklif et: "Nein, das passt leider nicht. Aber geht es am … um …?"' });
      const w = it.free.find((f) => f.day === p.day);
      if (!w) return R({ ok: false, az: `Kartına bax: ${DAYS[p.day]} — məşğulsan. Boş vaxtın: ${it.free.map((f) => `${DAYS[f.day]} ${hhmm(f.from)}–${hhmm(f.to)}`).join(', ')}.` });
      let t = p.t;
      if (t == null) {
        const pw = partWindow(p.part);
        const from = Math.max(w.from, pw.from), to = Math.min(w.to, pw.to);
        if (from >= to) return R({ ok: false, az: `${DAYS[p.day]} günü yalnız ${hhmm(w.from)}–${hhmm(w.to)} boşsan.` });
        t = SLOT_TIMES.find((x) => x >= from && x < to) || from + 45;
      }
      if (t < w.from || t >= w.to) return R({ ok: false, az: `${DAYS[p.day]} günü yalnız ${hhmm(w.from)}–${hhmm(w.to)} boşsan.` });
      it.agreed = { day: p.day, t };
      it.step = 'accept';
      return R({ ok: true, say: `Ja, ${slotPhrase(it.agreed, sc, it.style)} ist noch ein Termin frei.` });
    }
    if (it.step === 'accept') {
      if (!isYes(text)) return R({ ok: false, az: 'Razılaş: "Ja, prima. Der Termin passt."' });
      it.step = 'bye';
      return R({ ok: true, say: `Dann bis ${bisPhrase(it.agreed, sc, it.style)}${it.name ? `, ${it.name}` : ''}. Auf Wiederhören!` });
    }
    if (it.step === 'bye') {
      if (!has(text, /tschuss|wiederhoren|wiedersehen|danke|bis dann/)) return R({ ok: false, az: 'Sağollaş: "Danke. Tschüss!" və ya "Auf Wiederhören!"' });
      return R({ ok: true, done: true });
    }
  }
  if (it.kind === 'rec') {
    if (it.step === 'phone') {
      const g = greetCheck(text, it.now);
      if (g) return R({ ok: false, az: g });
      if (!has(text, /friseur|haar/)) return R({ ok: false, az: `Telefonu belə aç: "Friseur Haareszeiten, ${greetOf(it.now).replace('Guten', 'guten')}."` });
      it.step = 'offer';
      return R({ ok: true, say: `${greetOf(it.now)}. Hier ist ${it.caller}. ${it.req}` });
    }
    if (it.step === 'offer' || it.step === 'reply') {
      const p = proposal(text, sc);
      if (it.step === 'reply' && it.counter && inBook(it.counter, it.book)) {
        // müştərinin vaxtı dəftərdə var — razılaşmalıdır
        if (isNo(text) && !isYes(text)) return R({ ok: false, az: `Dəftərə bax: ${slotAz(it.counter, sc)} — boşdur. "Ja, das geht."` });
        if (!isYes(text)) return R({ ok: false, az: 'Razılaş: "Ja, das geht." / "Ja, das passt."' });
        it.agreed = it.counter;
        return confirmOrWait(it, text, R);
      }
      if (it.step === 'reply' && isYes(text) && !isNo(text)) return R({ ok: false, az: `Dəftərə bax: ${slotAz(it.counter, sc)} — boş deyil. "Nein, das passt leider nicht. Aber geht es am … um …?"` });
      if (it.step === 'reply' && !isNo(text)) return R({ ok: false, az: 'Əvvəl imtina et: "Nein, das passt leider nicht." — sonra başqa vaxt təklif et.' });
      if (!has(text, /\b(passt es|geht es|konnen sie|kannst du|haben sie|habt ihr|ist es|passt ihnen|passt dir|wie ware es|vielleicht)\b|\?/)) return R({ ok: false, az: `Sual kimi təklif et: "Passt es ${slotPhrase(it.book[0], sc)}?"` });
      if (p.day == null || p.t == null) return R({ ok: false, az: `Gün və saat de: "Passt es ${slotPhrase(it.book[0], sc)}?"` });
      const s = { day: p.day, t: p.t, approx: p.approx };
      if (!inBook(s, it.book)) return R({ ok: false, az: `Dəftərə bax — bu vaxt boş deyil. Boş vaxtlar: ${it.book.map((b) => slotAz(b, sc)).join(', ')}.` });
      if (it.counter && sameSlot(s, it.counter)) return R({ ok: false, az: 'Bu vaxt müştəriyə uyğun deyil — başqasını təklif et.' });
      // müştərinin reaksiyası
      if (it.step === 'offer' && !it.accept) {
        // müştəri başqa vaxt istəyir: dəftərdə olan (razılaşmalı) və ya olmayan (başqasını təklif etməli)
        const notBook = [];
        for (let d = it.today; d < DAYS.length; d++) for (const x of SLOT_TIMES) if (!inBook({ day: d, t: x }, it.book)) notBook.push({ day: d, t: x });
        const other = it.counterInBook ? it.book.find((b) => !sameSlot(b, s)) : notBook[(s.t + s.day) % notBook.length];
        it.counter = other;
        it.step = 'reply';
        return R({ ok: true, say: `Nein, das geht leider nicht. Aber geht es ${slotPhrase(other, sc, it.style)}?` });
      }
      it.agreed = { day: s.day, t: (it.book.find((b) => sameSlot(b, s)) || s).t };
      it.step = 'confirm';
      return R({ ok: true, say: rnd2(it) ? 'Ja, das passt.' : 'Ja, das geht.' });
    }
    if (it.step === 'confirm') return confirmCheck(it, text, R);
  }
  return R({ ok: false, az: '' });
}
const rnd2 = (it) => (it.book[0].t + it.today) % 2 === 0;
function confirmOrWait(it, text, R) {
  if (has(text, /dann bis/)) return confirmCheck(it, text, R);
  it.step = 'confirm';
  return R({ ok: true, say: 'Prima!' });
}
function confirmCheck(it, text, R) {
  const sc = it;
  const ex = `Dann bis ${bisPhrase(it.agreed, sc)}, ${it.caller}. Auf Wiederhören!`;
  if (!has(text, /dann bis|bis (am|heute|morgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag)/)) return R({ ok: false, az: `Termini təsdiqlə: "${ex}"` });
  const day = parseDay(text, sc);
  if (day !== it.agreed.day) return R({ ok: false, az: `Gün düz deyil — razılaşdığınız gün: ${slotAz(it.agreed, sc)}. "${ex}"` });
  const c = parseClock(text);
  if (c && !sameSlot({ day, t: to24(c), approx: c.approx }, it.agreed)) return R({ ok: false, az: `Saat düz deyil — razılaşdığınız vaxt: ${hhmm(it.agreed.t)}. "${ex}"` });
  if (!has(text, /wiederhoren|tschuss|wiedersehen/)) return R({ ok: false, az: `Sonda sağollaş: "Auf Wiederhören!" — "${ex}"` });
  return R({ ok: true, done: true, say: 'Danke. Tschüss!' });
}
