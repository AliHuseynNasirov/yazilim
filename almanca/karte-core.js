// "Orientierung in der Stadt / Wegbeschreibungen" (Das Leben A1, 6-cı bölmə) — xəritə oyunu.
// Hər oyunda yeni xəritə (küçələr, yerlər, işıqforlar, künc mağazaları). DOM yoxdur — test olunur.
//
// 1-ci mərhələ: şagird yolu addım-addım deyir ("Du gehst geradeaus bis zur Ampel …"), müəllim xəritədə oxla çəkir.
// 2-ci mərhələ: müəllim özünə yer seçir, yolu addım-addım deyir, şagird xəritədə çəkir.
// Yol istənilən cür ola bilər — əsas odur ki, deyilən söz xəritəyə uyğun olsun. Qərarı TƏTBİQ verir.

export const W = 4; // şaquli küçələr
export const H = 4; // üfüqi küçələr
export const DX = { N: 0, E: 1, S: 0, W: -1 };
export const DY = { N: -1, E: 0, S: 1, W: 0 };
export const LEFT = { N: 'W', W: 'S', S: 'E', E: 'N' };
export const RIGHT = { N: 'E', E: 'S', S: 'W', W: 'N' };
export const BACK = { N: 'S', S: 'N', E: 'W', W: 'E' };
const TURN = { L: LEFT, R: RIGHT };

// Mənzil yerləri (küçə boyunca, bir tərəfdə)
export const PLACES = {
  'Café': { g: 'das', e: '☕', re: /\bcafe\b|\bkaffee\b|\bkafe\b/, az: 'kafe' },
  Post: { g: 'die', e: '📮', re: /\bpost\b/, az: 'poçt' },
  Bank: { g: 'die', e: '🏦', re: /\bbank\b/, az: 'bank' },
  Kino: { g: 'das', e: '🎬', re: /\bkino\b/, az: 'kino' },
  Supermarkt: { g: 'der', e: '🛒', re: /supermarkt/, az: 'supermarket' },
  Museum: { g: 'das', e: '🏛️', re: /\bmuseum\b/, az: 'muzey' },
  Schule: { g: 'die', e: '🏫', re: /\bschule\b/, az: 'məktəb' },
  Hotel: { g: 'das', e: '🏨', re: /\bhotel\b/, az: 'otel' },
  Restaurant: { g: 'das', e: '🍽️', re: /\brestaurant\b/, az: 'restoran' },
  Bahnhof: { g: 'der', e: '🚉', re: /\bbahnhof\b/, az: 'vağzal' },
  'Universität': { g: 'die', e: '🎓', re: /universitat|\buni\b/, az: 'universitet' },
  Krankenhaus: { g: 'das', e: '🏥', re: /krankenhaus/, az: 'xəstəxana' },
  Bibliothek: { g: 'die', e: '📚', re: /bibliothek/, az: 'kitabxana' },
  Theater: { g: 'das', e: '🎭', re: /\btheater\b/, az: 'teatr' },
  Kirche: { g: 'die', e: '⛪', re: /\bkirche\b/, az: 'kilsə' },
  Rathaus: { g: 'das', e: '🏢', re: /\brathaus\b/, az: 'bələdiyyə' },
  Park: { g: 'der', e: '🌳', re: /\bpark\b/, az: 'park' },
};
// Döngələrdəki (kəsişmədəki) mağazalar — "bis zur Apotheke", "am Kiosk links"
export const CORNERS = {
  Apotheke: { g: 'die', e: '💊', re: /apotheke/, az: 'aptek' },
  Kiosk: { g: 'der', e: '📰', re: /\bkiosk\b/, az: 'köşk' },
  'Bäckerei': { g: 'die', e: '🥐', re: /b[ae]ckerei/, az: 'çörək dükanı' },
  Blumenladen: { g: 'der', e: '💐', re: /blumen ?laden/, az: 'gül mağazası' },
  Tankstelle: { g: 'die', e: '⛽', re: /tank ?stelle/, az: 'yanacaq məntəqəsi' },
};
export const STREETS = ['Goethestraße', 'Schillerstraße', 'Bahnhofstraße', 'Berliner Straße', 'Parkstraße', 'Humboldtstraße', 'Lindenstraße', 'Mozartstraße', 'Kantstraße', 'Hauptstraße', 'Gartenstraße', 'Schulstraße', 'Bergstraße', 'Rosenstraße', 'Marktstraße', 'Kirchstraße', 'Beethovenstraße', 'Blumenstraße'];

export const item = (k) => PLACES[k] || CORNERS[k];
export const ZU = { der: 'zum', das: 'zum', die: 'zur' };
export const AN = { der: 'am', das: 'am', die: 'an der' };
export const zuOf = (k) => `${ZU[item(k).g]} ${k}`; // zum Kino · zur Post
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ORDW = ['', 'nächsten', 'zweiten', 'dritten'];
const DIR_AZ = { L: 'sola', R: 'sağa', S: 'düz', B: 'geri' };
const SIDE_AZ = { L: 'solda (links)', R: 'sağda (rechts)' };

// ---------- həndəsə ----------
const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const nextNode = (x, y, h) => (inside(x + DX[h], y + DY[h]) ? { x: x + DX[h], y: y + DY[h] } : null);
export function segKey(x, y, h) {
  if (!nextNode(x, y, h)) return null;
  if (h === 'E') return `h${x}_${y}`;
  if (h === 'W') return `h${x - 1}_${y}`;
  if (h === 'S') return `v${x}_${y}`;
  return `v${x}_${y - 1}`;
}
// gedilən küçə / kəsişən küçə
export const streetOn = (m, x, y, h) => (h === 'E' || h === 'W' ? m.H[y] : m.V[x]);
export const crossStreet = (m, x, y, h) => (h === 'E' || h === 'W' ? m.V[x] : m.H[y]);
export const relSide = (abs, h) => (abs === RIGHT[h] ? 'R' : abs === LEFT[h] ? 'L' : null);
const isAmpel = (m, n) => m.ampel.some((a) => a.x === n.x && a.y === n.y);
const cornerAt = (m, n) => m.corners.find((c) => c.x === n.x && c.y === n.y);
export const placeOf = (m, k) => m.places.find((p) => p.k === k);

// ---------- xəritə ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function genMap(seed) {
  const r = rng(seed);
  const shuffle = (a) => {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const st = shuffle(STREETS);
  const V = st.slice(0, W);
  const Hs = st.slice(W, W + H);
  const usedBlocks = new Set();
  const usedNodes = new Set();
  const inner = (bx, by) => bx >= 0 && by >= 0 && bx <= W - 2 && by <= H - 2;
  // künc mağazaları: daxili blokda, hər biri ayrı kəsişmədə
  const corners = [];
  const cand = [];
  for (let x = 0; x < W; x++)
    for (let y = 0; y < H; y++)
      for (const [qx, qy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) {
        const bx = qx > 0 ? x : x - 1;
        const by = qy > 0 ? y : y - 1;
        if (inner(bx, by)) cand.push({ x, y, qx, qy, b: `${bx},${by}` });
      }
  for (const k of shuffle(Object.keys(CORNERS)).slice(0, 3)) {
    const c = shuffle(cand).find((c) => !usedNodes.has(`${c.x},${c.y}`) && !usedBlocks.has(c.b));
    if (!c) continue;
    usedNodes.add(`${c.x},${c.y}`);
    usedBlocks.add(c.b);
    corners.push({ k, x: c.x, y: c.y, qx: c.qx, qy: c.qy });
  }
  // işıqforlar
  const nodes = [];
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) nodes.push({ x, y });
  const ampel = shuffle(nodes.filter((n) => !usedNodes.has(`${n.x},${n.y}`)))
    .slice(0, 3)
    .map((n) => ({ x: n.x, y: n.y, qx: r() < 0.5 ? 1 : -1, qy: r() < 0.5 ? 1 : -1 }));
  // yerlər: hər blokda ən çox bir
  const slots = [];
  for (let x = 0; x < W - 1; x++)
    for (let y = 0; y < H; y++) {
      slots.push({ seg: `h${x}_${y}`, side: 'N', b: `${x},${y - 1}` });
      slots.push({ seg: `h${x}_${y}`, side: 'S', b: `${x},${y}` });
    }
  for (let x = 0; x < W; x++)
    for (let y = 0; y < H - 1; y++) {
      if (inner(x - 1, y)) slots.push({ seg: `v${x}_${y}`, side: 'W', b: `${x - 1},${y}` });
      if (inner(x, y)) slots.push({ seg: `v${x}_${y}`, side: 'E', b: `${x},${y}` });
    }
  const places = [];
  const keys = shuffle(Object.keys(PLACES));
  for (const s of shuffle(slots)) {
    if (places.length >= 8) break;
    if (usedBlocks.has(s.b)) continue;
    usedBlocks.add(s.b);
    places.push({ k: keys[places.length], seg: s.seg, side: s.side });
  }
  // başlanğıc: "Sən buradasan"
  const starts = [];
  for (const n of nodes) for (const h of ['N', 'E', 'S', 'W']) if (nextNode(n.x, n.y, h)) starts.push({ x: n.x, y: n.y, h });
  const start = starts[Math.floor(r() * starts.length)];
  return { seed, V, H: Hs, places, corners, ampel, start };
}

// ---------- marşrut (ən az dönmə ilə) ----------
export function route(m, from, goalKey) {
  const goal = placeOf(m, goalKey);
  if (!goal) return null;
  const key = (s) => `${s.x},${s.y},${s.h}`;
  const dist = new Map([[key(from), 0]]);
  const prev = new Map();
  const q = [{ x: from.x, y: from.y, h: from.h, c: 0 }];
  let best = null;
  while (q.length) {
    q.sort((a, b) => a.c - b.c);
    const s = q.shift();
    if (s.c > dist.get(key(s))) continue;
    for (const t of [null, 'L', 'R']) {
      const hh = t ? TURN[t][s.h] : s.h;
      if (segKey(s.x, s.y, hh) === goal.seg) {
        const c = s.c + (t ? 2 : 0);
        if (!best || c < best.c) best = { s, t, h: hh, c };
      }
      const n = nextNode(s.x, s.y, hh);
      if (!n) continue;
      const ns = { x: n.x, y: n.y, h: hh, c: s.c + 1 + (t ? 2 : 0) };
      if (!dist.has(key(ns)) || ns.c < dist.get(key(ns))) {
        dist.set(key(ns), ns.c);
        prev.set(key(ns), { from: s, t });
        q.push(ns);
      }
    }
  }
  if (!best) return null;
  const acts = [];
  let cur = best.s;
  while (prev.has(key(cur))) {
    const p = prev.get(key(cur));
    acts.unshift({ t: p.t, to: { x: cur.x, y: cur.y, h: cur.h } });
    cur = p.from;
  }
  // addımlar: hər dönmə yeni addımdır
  const steps = [];
  for (const a of acts) {
    if (!steps.length || a.t) steps.push({ t: a.t, nodes: [] });
    steps[steps.length - 1].nodes.push(a.to);
  }
  return { steps, final: { t: best.t, h: best.h, side: relSide(goal.side, best.h), at: { x: best.s.x, y: best.s.y } }, cost: best.c, turns: steps.filter((s) => s.t).length + (best.t ? 1 : 0) };
}

// addımın sonu necə deyilir: işıqfor / künc mağazası / kəsişən küçə / neçənci kəsişmə
function runEnds(m, st) {
  const nodes = st.nodes;
  const end = nodes[nodes.length - 1];
  const before = nodes.slice(0, -1);
  const out = [];
  if (isAmpel(m, end) && !before.some((n) => isAmpel(m, n))) out.push({ de: 'bis zur Ampel', az: 'işıqfora (🚦) qədər' });
  const c = cornerAt(m, end);
  if (c) out.push({ de: `bis ${zuOf(c.k)}`, az: `${item(c.k).az} (${item(c.k).e}) olan kəsişməyə qədər` });
  const cs = crossStreet(m, end.x, end.y, end.h);
  out.push({ de: `bis zur ${cs}`, az: `${cs} ilə kəsişməyə qədər` });
  if (nodes.length <= 3) out.push({ de: `bis zur ${ORDW[nodes.length]} Kreuzung`, az: `${['', 'növbəti', 'ikinci', 'üçüncü'][nodes.length]} kəsişməyə qədər` });
  return out;
}
// müəllimin (və nümunənin) addım cümləsi — "du" ilə
export function stepText(m, st, salt = 0, first = false) {
  const opts = runEnds(m, st);
  const e = opts[Math.abs(salt) % opts.length];
  const n0 = st.nodes[0];
  if (!st.t) return { de: `Du gehst ${first ? '' : 'weiter '}geradeaus ${e.de}.`, az: `düz, ${e.az}` };
  const dir = st.t === 'L' ? 'links' : 'rechts';
  const street = streetOn(m, n0.x, n0.y, n0.h);
  return { de: `${first ? 'Du biegst hier' : 'Dann biegst du'} ${dir} ab in die ${street} und gehst ${e.de}.`, az: `${DIR_AZ[st.t]} dön (${street}) və ${e.az}` };
}
export function finalText(m, rt, goalKey, mine) {
  const f = rt.final;
  const side = f.side === 'L' ? 'links' : 'rechts';
  let turn = '';
  if (f.t) turn = `${mine ? 'Dann biegst du' : 'Du biegst'} ${f.t === 'L' ? 'links' : 'rechts'} ab in die ${streetOn(m, f.at.x, f.at.y, f.h)}. `;
  else if (mine) turn = 'Du gehst weiter geradeaus. ';
  return mine ? `${turn}Mein Ziel ist ${side}. Was ist das?` : `${turn}${cap(item(goalKey).g)} ${goalKey} ist ${side}.`;
}
// 1-ci mərhələ üçün nümunə: indiki yerdən növbəti addım
export function nextHint(m, w, goalKey, salt = 0) {
  const rt = route(m, w, goalKey);
  if (!rt) return '';
  if (!rt.steps.length) return finalText(m, rt, goalKey, false);
  return stepText(m, rt.steps[0], salt, true).de.replace('Du biegst hier', 'Du biegst');
}
// hədəf seçimi: ən azı bir dönmə və bir az uzaq
export function pickGoal(m, from, exclude = [], salt = 0) {
  const ok = [];
  const fallback = [];
  for (const p of m.places) {
    if (exclude.includes(p.k)) continue;
    const rt = route(m, from, p.k);
    if (!rt) continue;
    if (rt.turns >= 1 && rt.cost >= 4 && rt.steps.length >= 1) ok.push(p.k);
    else fallback.push(p.k);
  }
  const L = ok.length ? ok : fallback;
  return L[Math.abs(salt) % L.length];
}

// ---------- 1-ci mərhələ: şagirdin dediyi addımlar ----------
export function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/(\d)\./g, '$1 ')
    .replace(/ß/g, 'ss')
    .replace(/ä|ae/g, 'a')
    .replace(/ö|oe/g, 'o')
    .replace(/ü|ue/g, 'u')
    .replace(/é|è/g, 'e')
    .replace(/[.,;:!?]+/g, ' | ')
    .replace(/[^a-z0-9| ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b([1-3]) (kreuzung|strasse|ampel|ecke)\b/g, (x, d, w) => `${['', 'erste', 'zweite', 'dritte'][d]} ${w}`)
    .trim();
}
const ORD = { erste: 1, ersten: 1, nachste: 1, nachsten: 1, zweite: 2, zweiten: 2, dritte: 3, dritten: 3 };
export function streetRe(s) {
  const base = norm(s).replace(/ ?strasse$/, '');
  return new RegExp(`\\b${base} ?str(asse)?\\b`, 'g');
}
const VERB = /\b(gehst|gehen|geh|gehe|biegst|biegen|bieg|biege|nimmst|nehmen|nimm|laufst|laufen|lauf|ist|sind|bist|kommst|kommen|siehst|findest)\b/;

function grammarErr(n) {
  if (/\bdu (gehen|geht|gehe)\b/.test(n)) return '"du" ilə fel: "du gehst" ("gehen/geht" yox).';
  if (/\bdu (biegen|biegt|biege)\b/.test(n)) return '"du" ilə fel: "du biegst … ab".';
  if (/\bdu (nehmen|nehmt|nimmt|nehme)\b/.test(n)) return '"du" ilə fel: "du nimmst".';
  if (/\b(dann|danach|jetzt|hier|da) du (gehst|biegst|nimmst|kommst|laufst)\b/.test(n)) return 'Söz sırası: fel ikinci yerdədir — "Dann gehst du …" ("Dann du gehst" yox).';
  if (/\b(ampel|kreuzung|ecke|[a-z]+strasse|strasse) du (gehst|biegst)\b/.test(n)) return 'Söz sırası: "An der Ampel gehst du …" — fel ikinci yerdədir.';
  if (/\b(biegst|biegen|bieg|biege|biegt)\b/.test(n) && !/\bab\b/.test(n)) return '"abbiegen" ayrılan feldir — "ab" sona gedir: "Du biegst links ab."';
  if (!VERB.test(n)) return 'Tam cümlə ilə de: "Du gehst geradeaus …", "Du biegst links ab …".';
  return null;
}
// bir hissədəki adlar (yerlər, küçələr, işıqfor, kəsişmə)
function mentions(c, m) {
  const out = [];
  const push = (kind, k, re) => {
    const r = new RegExp(re.source, 'g');
    let x;
    while ((x = r.exec(c))) out.push({ kind, k, i: x.index, end: x.index + x[0].length });
  };
  for (const s of [...m.V, ...m.H]) push('street', s, streetRe(s));
  for (const k of Object.keys(PLACES)) push('place', k, PLACES[k].re);
  for (const k of Object.keys(CORNERS)) push('corner', k, CORNERS[k].re);
  push('ampel', null, /\bampel\b/);
  push('kreuz', null, /\b(kreuzung|ecke)\b/);
  push('strasse', null, /\b(strasse|querstrasse)\b/);
  // "berliner strasse" ümumi "strasse" deyil
  const named = out.filter((x) => x.kind === 'street');
  return out.filter((x) => x.kind === 'street' || !named.some((s) => x.i >= s.i && x.i < s.end)).sort((a, b) => a.i - b.i);
}
function before(c, i) {
  const w = c.slice(0, i).trim().split(' ').filter(Boolean);
  let ord = null;
  if (w.length && ORD[w[w.length - 1]]) ord = ORD[w.pop()];
  return { w1: w[w.length - 1] || '', w2: w[w.length - 2] || '', ord };
}
function artErr(name, g, w1, w2) {
  if (w1 === 'zum' && g === 'die') return `${g} ${name} → "zur ${name}" ("zum" yox).`;
  if (w1 === 'zur' && g !== 'die') return `${g} ${name} → "zum ${name}" ("zur" yox).`;
  if ((w1 === 'am' || w1 === 'beim') && g === 'die') return `${g} ${name} → "an der ${name}" ("${w1}" yox).`;
  if (w1 === 'der' && ['an', 'bei'].includes(w2) && g !== 'die') return `${g} ${name} → "am ${name}" ("${w2} der" yox).`;
  if (['die', 'den', 'das'].includes(w1) && ['an', 'bei', 'bis'].includes(w2)) return `"${w2}" + Dativ: "${w2 === 'bis' ? `bis ${ZU[g]}` : g === 'die' ? `${w2} der` : w2 === 'an' ? 'am' : 'beim'} ${name}".`;
  return null;
}
function parseClause(c, m, goal) {
  // son: "Das Kino ist links." / "Da ist die Post." / "Du bist da."
  if (/\b(du bist|bist du|sie sind|sind sie) (da|dort|angekommen)\b|\bangekommen\b/.test(c)) return { final: { k: goal, side: null } };
  const side = /\b(links|linken)\b/.test(c) ? 'L' : /\b(rechts|rechten)\b/.test(c) ? 'R' : null;
  const ms = mentions(c, m);
  const pl = ms.find((x) => x.kind === 'place' || x.kind === 'corner');
  if (/\b(ist|sind|siehst|findest)\b/.test(c) && pl && !/\b(gehst|gehen|geh|biegst|biegen)\b/.test(c)) {
    const { w1 } = before(c, pl.i);
    const g = item(pl.k).g;
    if (['der', 'die', 'das'].includes(w1) && w1 !== g) return { err: `"${g} ${pl.k}" ("${w1}" yox): "${cap(g)} ${pl.k} ist …"` };
    return { final: { k: pl.k, side } };
  }
  const pr = /\b(er|sie|es) ist (links|rechts|da|hier)\b/.exec(c);
  if (pr && goal) {
    const g = item(goal).g;
    const want = { der: 'er', die: 'sie', das: 'es' }[g];
    if (pr[1] !== want) return { err: `${g} ${goal} → "${want}": "${cap(want)} ist …"` };
    return { final: { k: goal, side } };
  }
  const dm = /\b(links|rechts)\b/.exec(c);
  const dir = dm ? (dm[1] === 'links' ? 'L' : 'R') : null;
  let mv = null;
  let at = false;
  let inStreet = null;
  for (const x of ms) {
    const { w1, w2, ord } = before(c, x.i);
    if (x.kind === 'street') {
      if (w1 === 'die' && w2 === 'in') inStreet = x.k;
      else if (w1 === 'der' && w2 === 'in') return { err: `Hara? — "in die ${x.k}" (hərəkət istiqaməti: Akkusativ, "in der" yox).` };
      else if (w1 === 'die' && /\bentlang\b/.test(c.slice(x.end))) mv = mv || { t: 'n', n: 1 };
      else {
        const e = artErr(x.k, 'die', w1, w2);
        if (e) return { err: e };
        const here = w1 === 'der' && ['an', 'bei'].includes(w2);
        mv = { t: 'street', k: x.k, i: x.i, at: here };
        at = at || here;
      }
    } else if (x.kind === 'ampel' || x.kind === 'kreuz') {
      const name = x.kind === 'ampel' ? 'Ampel' : 'Kreuzung';
      const e = artErr(name, 'die', w1, w2);
      if (e) return { err: e };
      const here = w1 === 'der' && ['an', 'bei'].includes(w2);
      at = at || here;
      mv = x.kind === 'ampel' ? { t: 'ampel', n: ord || 1, i: x.i, at: here && !ord } : { t: 'n', n: here && !ord ? 0 : ord || 1, i: x.i };
    } else if (x.kind === 'strasse') {
      if (ord && dir) mv = { t: 'nth', n: ord, d: dir, i: x.i };
      else if (ord) mv = { t: 'n', n: ord, i: x.i };
    } else {
      if (x.kind === 'place' && !placeOf(m, x.k)) return { err: `Bu xəritədə ${x.k} yoxdur — xəritəyə bax.` };
      if (x.kind === 'corner' && !m.corners.some((cc) => cc.k === x.k)) return { err: `Bu xəritədə ${x.k} yoxdur — xəritəyə bax.` };
      const e = artErr(x.k, item(x.k).g, w1, w2);
      if (e) return { err: e };
      at = at || ['am', 'beim'].includes(w1) || (['der', 'dem'].includes(w1) && ['an', 'bei'].includes(w2));
      mv = { t: 'place', k: x.k, i: x.i };
    }
  }
  const straight = /\bgerade ?aus\b|\bweiter\b/.test(c);
  if (mv && mv.t === 'nth') return { acts: [{ a: 'nth', n: mv.n, d: mv.d, street: inStreet }] };
  if (dir && mv) {
    if (at || mv.i < dm.index) return { acts: [{ a: 'move', mv }, { a: 'turn', d: dir, street: inStreet }] };
    return { acts: [{ a: 'turn', d: dir, street: inStreet }, { a: 'move', mv }] };
  }
  if (dir) return { acts: [{ a: 'turn', d: dir, street: inStreet }] };
  if (mv) return { acts: [{ a: 'move', mv }] };
  if (straight) return { acts: [{ a: 'move', mv: { t: 'n', n: 1 } }], bare: true };
  return { acts: [] };
}

// addımları xəritədə yerinə yetir
function run(m, w0, acts, goal) {
  const w = { ...w0 };
  const segs = [];
  let last = w0.last || [];
  let arrived = null;
  const fail = (az) => ({ err: az });
  const step1 = () => {
    const n = nextNode(w.x, w.y, w.h);
    if (!n) return false;
    segs.push({ x1: w.x, y1: w.y, x2: n.x, y2: n.y, seg: segKey(w.x, w.y, w.h) });
    w.x = n.x;
    w.y = n.y;
    return true;
  };
  const OFF = 'Bu istiqamətdə xəritə bitir — orada yol yoxdur. Xəritədə oxa bax: hansı tərəfə baxırıq?';
  for (const a of acts) {
    if (a.a === 'turn') {
      const hh = TURN[a.d][w.h];
      if (!nextNode(w.x, w.y, hh)) return fail(`Burada ${DIR_AZ[a.d]} küçə yoxdur. Xəritədə oxa bax: biz ${streetOn(m, w.x, w.y, w.h)} ilə gedirik.`);
      const s = streetOn(m, w.x, w.y, hh);
      if (a.street && a.street !== s) return fail(`${DIR_AZ[a.d] === 'sola' ? 'Sola' : 'Sağa'} dönəndə ${s} küçəsinə düşürük, ${a.street} yox.`);
      w.h = hh;
      continue;
    }
    const start = segs.length;
    if (a.a === 'nth') {
      let cnt = 0;
      for (;;) {
        if (!step1()) return fail(`Qabaqda ${a.n === 1 ? '' : 'o qədər '}${DIR_AZ[a.d]} küçə yoxdur.`);
        if (nextNode(w.x, w.y, TURN[a.d][w.h]) && ++cnt === a.n) break;
      }
      const hh = TURN[a.d][w.h];
      if (a.street && a.street !== streetOn(m, w.x, w.y, hh)) return fail(`O küçə ${streetOn(m, w.x, w.y, hh)}-dir, ${a.street} yox.`);
      w.h = hh;
      last = segs.slice(start).map((s) => s.seg);
      continue;
    }
    const mv = a.mv;
    if (mv.t === 'n') {
      for (let i = 0; i < mv.n; i++) if (!step1()) return fail(OFF);
    } else if (mv.t === 'ampel' && mv.at && isAmpel(m, w)) {
      // "an der Ampel" — artıq işıqfordayıq
    } else if (mv.t === 'ampel') {
      let cnt = 0;
      for (;;) {
        if (!step1()) return fail('Bu istiqamətdə qabaqda işıqfor (🚦) yoxdur. Xəritəyə bax.');
        if (isAmpel(m, w) && ++cnt === mv.n) break;
      }
    } else if (mv.t === 'street' && mv.at && crossStreet(m, w.x, w.y, w.h) === mv.k) {
      // "an der Goethestraße" — artıq oradayıq
    } else if (mv.t === 'street') {
      if (streetOn(m, w.x, w.y, w.h) === mv.k) return fail(`Biz onsuz da ${mv.k} ilə gedirik. Hansı küçəyə qədər?`);
      for (;;) {
        if (!step1()) return fail(`Bu istiqamətdə qabaqda ${mv.k} yoxdur. Xəritəyə bax.`);
        if (crossStreet(m, w.x, w.y, w.h) === mv.k) break;
      }
    } else if (mv.t === 'place') {
      const c = m.corners.find((x) => x.k === mv.k);
      if (c) {
        while (!(w.x === c.x && w.y === c.y)) if (!step1()) return fail(`Bu istiqamətdə qabaqda ${mv.k} yoxdur. Xəritəyə bax.`);
      } else {
        const p = placeOf(m, mv.k);
        if (mv.k === goal) {
          // hədəfə qədər: onun küçə parçasına çatanda dayan
          while (segKey(w.x, w.y, w.h) !== p.seg) if (!step1()) return fail(`Bu istiqamətdə qabaqda ${mv.k} yoxdur. Xəritəyə bax.`);
          arrived = { k: mv.k };
        } else {
          for (;;) {
            if (!step1()) return fail(`Bu istiqamətdə qabaqda ${mv.k} yoxdur. Xəritəyə bax.`);
            if (segs[segs.length - 1].seg === p.seg) break;
          }
        }
      }
    }
    if (segs.length > start) last = segs.slice(start).map((s) => s.seg);
    if (arrived) break;
  }
  w.last = last;
  return { w, segs, arrived };
}
function checkFinal(m, w, f, goal) {
  const p = placeOf(m, f.k);
  if (!p) {
    const c = m.corners.find((x) => x.k === f.k);
    if (c && c.x === w.x && c.y === w.y) return { ok: true };
    return { err: `${f.k} burada deyil — xəritəyə bax.` };
  }
  const ahead = segKey(w.x, w.y, w.h);
  if (p.seg === ahead || (w.last || []).includes(p.seg)) {
    const rel = relSide(p.side, w.h);
    if (f.side && f.side !== rel) return { err: `${f.k} ${SIDE_AZ[rel]}, ${f.side === 'L' ? '"links"' : '"rechts"'} yox. Oxa bax: biz hansı tərəfə gedirik?` };
    return { ok: true, arrived: f.k === goal };
  }
  for (const d of ['L', 'R']) if (segKey(w.x, w.y, TURN[d][w.h]) === p.seg) return { err: `${f.k} buradan ${DIR_AZ[d]} dönən küçədədir — əvvəl de: "Du biegst ${d === 'L' ? 'links' : 'rechts'} ab."` };
  return { err: `Hələ hədəfə (${f.k}) çatmamışıq. Xəritədə qırmızı oxa bax — biz buradayıq.` };
}
// Şagirdin bir cümləsi → { ok, w, segs, arrived } və ya { ok:false, az }
export function judgeSay(text, m, w, goal) {
  const n = norm(text);
  const g = grammarErr(n);
  if (g) return { ok: false, az: g };
  const clauses = n
    .split('|')
    .flatMap((x) => x.split(/\b(?:und dann|und danach|und|dann|danach|anschliessend|jetzt)\b/))
    .map((x) => x.trim())
    .filter(Boolean);
  let cur = { ...w };
  const segs = [];
  let any = false;
  let arrived = false;
  const parsed = clauses.map((c) => parseClause(c, m, goal));
  for (let i = 0; i < parsed.length; i++) {
    const r = parsed[i];
    if (r.err) return { ok: false, az: r.err };
    // "Du gehst geradeaus, an der Ampel rechts" — "geradeaus" elə işıqfora qədərdir
    const nx = parsed[i + 1];
    if (r.bare && nx && !nx.bare && nx.acts && nx.acts[0] && (nx.acts[0].a === 'move' || nx.acts[0].a === 'nth')) continue;
    if (r.final) {
      const f = checkFinal(m, cur, r.final, goal);
      if (f.err) return { ok: false, az: f.err };
      any = true;
      if (f.arrived) {
        arrived = true;
        break;
      }
      continue;
    }
    if (!r.acts.length) continue;
    const x = run(m, cur, r.acts, goal);
    if (x.err) return { ok: false, az: x.err };
    any = true;
    cur = x.w;
    segs.push(...x.segs);
    if (x.arrived) {
      arrived = true;
      break;
    }
  }
  if (!any) return { ok: false, az: 'Yolu de: hansı tərəfə (links / rechts / geradeaus) və haraya qədər (bis zur Ampel, bis zur … Kreuzung …).' };
  return { ok: true, w: cur, segs, arrived };
}

// ---------- 2-ci mərhələ: şagird xəritədə çəkir ----------
// cur — addımın indiki nöqtəsi, h0 — addımdan əvvəlki istiqamət, prog — addımda artıq çəkilən kəsişmələr
export function judgeTap(m, st, cur, h0, prog, tap, endInfo) {
  if (tap.x === cur.x && tap.y === cur.y) return { ignore: true };
  if (tap.x !== cur.x && tap.y !== cur.y) return { line: true };
  const d = tap.x > cur.x ? 'E' : tap.x < cur.x ? 'W' : tap.y > cur.y ? 'S' : 'N';
  const k = Math.abs(tap.x - cur.x) + Math.abs(tap.y - cur.y);
  const eh = st.nodes[0].h;
  const rem = st.nodes.length - prog;
  if (d !== eh) {
    if (prog > 0) return { ok: false, az: `Düz getməyə davam et — "${endInfo.de}" (${endInfo.az}).` };
    const rel = d === h0 ? 'S' : d === LEFT[h0] ? 'L' : d === RIGHT[h0] ? 'R' : 'B';
    const want = st.t || 'S';
    return { ok: false, az: `Sən ${DIR_AZ[rel]} getdin, amma ${want === 'S' ? '"geradeaus" — düz' : want === 'L' ? '"links" — sola' : '"rechts" — sağa'} getmək lazımdır.` };
  }
  if (k > rem) return { ok: false, az: `Çox uzağa getdin. "${endInfo.de}" — ${endInfo.az}.` };
  return { ok: true, k, done: k === rem };
}
export function judgePlace(m, rt, goalKey, tapKey) {
  if (tapKey === goalKey) return { ok: true };
  const f = rt.final;
  const p = placeOf(m, tapKey);
  const t = f.t ? `əvvəl ${DIR_AZ[f.t]} dön, sonra ` : '';
  if (p && p.seg === placeOf(m, goalKey).seg) return { ok: false, az: `${tapKey} o biri tərəfdədir. "${f.side === 'L' ? 'links' : 'rechts'}" — hədəf ${SIDE_AZ[f.side]}.` };
  return { ok: false, az: `Bu yer — ${tapKey} (${item(tapKey).az}). Yola bax: ${t}hədəf ${SIDE_AZ[f.side]}.` };
}
export const endInfoOf = (m, st, salt, first) => {
  const opts = runEnds(m, st);
  return opts[Math.abs(salt) % opts.length];
};
