// "Orientierung in der Stadt / Wegbeschreibungen" (6-cı bölmə) — xəritə oyunu.
// app.js yalnız renderKarte(ctx) çağırır.
//
// Hər oyunda yeni xəritə. 1) Müəllim (turist) soruşur: "Wie komme ich zum Kino?" — şagird yolu addım-addım deyir,
// müəllim xəritədə oxla çəkir. 2) Müəllim özünə yer seçir, yolu addım-addım deyir — şagird xəritədə çəkir.
// Yol istənilən cür ola bilər, əsas odur ki, deyilən xəritəyə uyğun olsun. Düz/səhv qərarını TƏTBİQ verir.

import { LiveSession } from './live.js';
import { plausibleTranscript } from './checker.js';
import { correctionRules } from './prompt.js';
import { W, H, genMap, route, stepText, finalText, nextHint, pickGoal, judgeSay, judgeTap, judgePlace, endInfoOf, placeOf, item, zuOf, segKey } from './karte-core.js';
import { dlog, showLogOverlay } from './log.js';

const LANG = { az: 'Azerbaijani', tr: 'Turkish', de: 'very simple German' };

function kartePrompt(expl) {
  return `You are a friendly German teacher. The learner is an A1.1 beginner whose native language is Azerbaijani.
Topic: giving directions in a town with the informal "du" (Wegbeschreibung): "Wie komme ich zum Kino?" — "Du gehst geradeaus bis zur Ampel. Dann biegst du links ab in die Goethestraße. Das Kino ist rechts." The app shows a town map. First the learner gives you directions step by step and the app draws them; then you give directions step by step (the app gives you the exact sentences) and the learner draws them on the map.

THE APP CONTROLS THE LESSON. It decides what you say and whether the learner's sentence is correct. Messages starting with "[App]" come from the app — follow them silently and exactly.

YOUR JOB — strictly:
1. Say ONLY what the app tells you, in German, exactly as given, slowly and clearly.
2. After EVERY sentence of the learner, call the function learner_said with heard = EXACTLY what the learner said, word by word, uncorrected (wrong forms like "Dann du gehst", "bis zum Ampel" or "Du biegst links" must stay as they were). Then follow the function response exactly.
3. If the response says WRONG: explain in ${expl} using the content the app gives you (naturally, no label or prefix), say the correct German sentence slowly, and ask the learner in ${expl} to say it again. Then end your turn and wait.
4. If the response says CORRECT: say only what the response tells you.
5. Keep everything short. Never answer questions that are not about this lesson.

${correctionRules(expl)}`;
}
const TOOLS = [
  {
    name: 'learner_said',
    description: "Send the learner's sentence to the app. Call after EVERY sentence of the learner; the app checks it and tells you what to say.",
    parameters: { type: 'OBJECT', properties: { heard: { type: 'STRING', description: 'Exactly what the learner said, word by word, uncorrected.' } }, required: ['heard'] },
  },
];

export function renderKarte(ctx) {
  const { $app, d, cat, store, esc, header, fx, confetti, saveMistake, closeMessage, MODELS } = ctx;
  const s = ctx.settings();
  const ptt = s.mode === 'ptt';
  const expl = LANG[s.explainLang] || LANG.az;
  const KEY = `karte.${d.id}`;
  // hər oyun: yeni xəritə, iki hədəf (g1 — şagird izah edir, g2 — müəllim izah edir)
  function newGame(base, game) {
    const m = genMap(base + game * 7919);
    const g1 = pickGoal(m, m.start, [], base + game);
    const g2 = pickGoal(m, m.start, [g1], base + game + 1);
    return { m, g1, g2, phase: 'p1', w: { ...m.start, last: [] }, segs: [], old: [], hist: [], step: 0, prog: 0, found1: false };
  }
  const fresh = () => {
    const base = Math.floor(Math.random() * 1e6);
    return { v: 1, base, game: 1, wins: 0, ok: 0, bad: 0, tries: 0, lastLine: '', started: false, ...newGame(base, 1) };
  };
  const save = () => store.set(KEY, st);
  let st = store.get(KEY, null);
  if (!st || st.v !== 1) {
    st = fresh();
    save();
  }
  const rt2 = () => route(st.m, st.m.start, st.g2);
  const salt = (i) => st.game * 3 + i;
  const p2Line = () => {
    const rt = rt2();
    return st.step < rt.steps.length ? stepText(st.m, rt.steps[st.step], salt(st.step), st.step === 0).de : finalText(st.m, rt, st.g2, true);
  };
  const ask1 = () => `Entschuldigung, wie komme ich ${zuOf(st.g1)}?`;

  $app.innerHTML = `
    ${header(esc(d.title), `#/d/${d.id}`)}
    <main class="practice bl mp">
      <div class="bl-top"><span id="frProg"></span><span id="blScore"></span></div>
      ${st.started ? '<div class="resume-bar bl-rb">↩️ Qaldığın yerdən davam <button type="button" id="blRestart">🔄 Yenidən başla</button></div>' : ''}
      <div class="mp-mid">
        <div class="mp-wrap"><div id="mpMap"></div><div class="mp-toast" id="mpToast"></div></div>
        <div class="bl-task" id="blTask"></div>
        <div id="chat" class="chat bl-chat"><div class="sys">${s.apiKey ? 'Xəritə oyunu: əvvəl sən yolu addım-addım deyirsən — müəllim xəritədə çəkir; sonra müəllim deyir — sən çəkirsən. Başlamaq üçün düyməyə bas.' : '🔑 Əvvəlcə <a href="#/settings">Ayarlar</a>-da API açarını yaz.'}</div></div>
      </div>
      <div class="controls">
        <div class="status"><span id="status">Hazır</span><span><button id="logBtn" type="button" class="mini-btn" title="Jurnal">📋</button> <span id="timer"></span></span></div>
        <div class="meter"><span id="level"></span></div>
        <div class="buttons">
          <button class="btn primary big" id="startBtn" ${s.apiKey ? '' : 'disabled'}>${st.started ? '▶️ Davam et' : '▶️ Başla'}</button>
          <button class="mic" id="micBtn" hidden>🎙️</button>
          <button class="btn ghost" id="endBtn" hidden>⏹ Bitir</button>
        </div>
        <form id="textForm" class="textrow" hidden>
          <input id="textIn" placeholder="Və ya yaz… (almanca)" autocomplete="off">
          <button class="btn">➤</button>
        </form>
      </div>
    </main>`;

  const $ = (q) => $app.querySelector(q);
  const root = $('main');
  const alive = () => document.body.contains(root);
  const chat = $('#chat');
  const statusEl = $('#status');
  const timerEl = $('#timer');
  const levelEl = $('#level');
  const startBtn = $('#startBtn');
  const micBtn = $('#micBtn');
  const endBtn = $('#endBtn');
  const textForm = $('#textForm');
  $('#logBtn').addEventListener('click', () => showLogOverlay($app));
  const setStatus = (t) => (statusEl.textContent = t);
  const scroll = () => {
    chat.scrollTop = chat.scrollHeight;
  };
  let session = null;
  let last = null;
  let userUtter = '';

  function addLine(cls, text) {
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text;
    chat.appendChild(el);
    if (last) last.open = false;
    last = null;
    scroll();
  }
  const sys = (t) => addLine('sys', t);
  function addText(role, text) {
    if (!last || last.role !== role || !last.open) {
      const el = document.createElement('div');
      el.className = `msg ${role}`;
      if (role === 'ai') el.innerHTML = '<span class="tx"></span><button type="button" class="tm-say">🔊 Yenə dinlə</button>';
      chat.appendChild(el);
      last = { role, el, open: true, raw: '' };
    }
    last.raw += text;
    const shown = role === 'user' && !plausibleTranscript(last.raw) ? '🎙️ (səsin yazıya çevrilmədi — müəllim səsini eşidir)' : last.raw;
    const tx = last.el.querySelector('.tx');
    if (tx) tx.textContent = shown;
    else last.el.textContent = shown;
    scroll();
  }
  // Eşitməyəndə: müəllimin mesajına toxun — yenidən səslənsin
  chat.addEventListener('click', (e) => {
    const el = e.target.closest('.msg.ai');
    if (!el) return;
    const text = (el.querySelector('.tx') || el).textContent.trim();
    if (!text) return;
    if (session && session.ready) session.sendText(`[App] The learner tapped your message to hear it again. Repeat it slowly and clearly, exactly: "${text.replace(/"/g, "'")}" Say nothing else, do not call any function. Then end your turn and wait.`);
    else if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      u.rate = 0.85;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }
  });

  // ---------- ekran ----------
  // ---------- xəritə ----------
  const P = (i) => 62 + i * 92;
  const DEG = { N: 0, E: 90, S: 180, W: 270 };
  function placeXY(p) {
    const [x, y] = p.seg.slice(1).split('_').map(Number);
    if (p.seg[0] === 'h') {
      const mx = (P(x) + P(x + 1)) / 2;
      const my = P(y);
      return { mx, my, cx: mx, cy: my + (p.side === 'N' ? -30 : 30) };
    }
    const mx = P(x);
    const my = (P(y) + P(y + 1)) / 2;
    return { mx, my, cx: mx + (p.side === 'E' ? 40 : -40), cy: my };
  }
  let redSeg = null;
  function mapSvg() {
    const m = st.m;
    const line = (a, cls) => `<line class="${cls}" x1="${a.x1 != null ? P(a.x1) : a.px1}" y1="${a.y1 != null ? P(a.y1) : a.py1}" x2="${a.x2 != null ? P(a.x2) : a.px2}" y2="${a.y2 != null ? P(a.y2) : a.py2}" ${a.head ? `marker-end="url(#${cls.includes('bad') ? 'mpR' : 'mpA'})"` : ''}/>`;
    let o = '<svg viewBox="0 0 400 400" class="mp-svg" xmlns="http://www.w3.org/2000/svg">';
    o += '<defs><marker id="mpA" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#1e6fd9"/></marker><marker id="mpR" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#e0262b"/></marker></defs>';
    o += '<rect width="400" height="400" rx="14" fill="#e9e2d3"/>';
    for (let bx = -1; bx < W; bx++)
      for (let by = -1; by < H; by++) {
        const x1 = Math.max(6, bx < 0 ? 6 : P(bx) + 9);
        const x2 = Math.min(394, bx >= W - 1 ? 394 : P(bx + 1) - 9);
        const y1 = Math.max(6, by < 0 ? 6 : P(by) + 9);
        const y2 = Math.min(394, by >= H - 1 ? 394 : P(by + 1) - 9);
        o += `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" rx="6" fill="#f8f4ec"/>`;
      }
    for (let x = 0; x < W; x++) o += `<line class="mp-st" x1="${P(x)}" y1="${P(0) - 24}" x2="${P(x)}" y2="${P(H - 1) + 24}"/>`;
    for (let y = 0; y < H; y++) o += `<line class="mp-st" x1="${P(0) - 24}" y1="${P(y)}" x2="${P(W - 1) + 24}" y2="${P(y)}"/>`;
    for (let y = 0; y < H; y++) o += `<text class="mp-sl" x="${(P(1) + P(2)) / 2}" y="${P(y) + 3}">${esc(m.H[y])}</text>`;
    for (let x = 0; x < W; x++) o += `<text class="mp-sl" transform="translate(${P(x) + 3},${(P(1) + P(2)) / 2}) rotate(-90)">${esc(m.V[x])}</text>`;
    for (const a of st.old) o += line(a, 'mp-old');
    for (const a of st.segs) o += line(a, 'mp-seg');
    if (redSeg) o += line(redSeg, 'mp-seg bad');
    for (const a of m.ampel) o += `<text class="mp-amp" x="${P(a.x) + a.qx * 14}" y="${P(a.y) + a.qy * 14}">🚦</text>`;
    for (const c of m.corners) {
      const ix = P(c.x) + c.qx * 28;
      const iy = P(c.y) + c.qy * 24;
      o += `<text class="mp-ci" x="${ix}" y="${iy}">${item(c.k).e}</text><text class="mp-cl" x="${ix}" y="${iy + (c.qy < 0 ? -11 : 14)}">${esc(c.k)}</text>`;
    }
    const pick = st.phase === 'p2' && st.step >= rt2().steps.length;
    for (const p of m.places) {
      const q = placeXY(p);
      const goal1 = st.phase === 'p1' && p.k === st.g1;
      const found = st.phase === 'p2' && st.found2 === p.k;
      o += `<g class="mp-pl ${pick ? 'pick' : ''}" data-k="${esc(p.k)}">${goal1 ? `<circle class="mp-goal" cx="${q.cx}" cy="${q.cy}" r="25"/>` : ''}<rect x="${q.cx - 30}" y="${q.cy - 20}" width="60" height="40" fill="transparent"/><text class="mp-pi" x="${q.cx}" y="${q.cy - 5}">${item(p.k).e}</text><text class="mp-pt" x="${q.cx}" y="${q.cy + 12}">${esc(p.k)}${found ? ' ✅' : ''}</text></g>`;
    }
    // başlanğıc
    o += `<circle class="mp-start" cx="${P(m.start.x)}" cy="${P(m.start.y)}" r="13"/>`;
    // gedən adam: istiqamət oxu
    o += `<g transform="translate(${P(st.w.x)},${P(st.w.y)}) rotate(${DEG[st.w.h]})"><circle r="9" fill="#e0262b" stroke="#fff" stroke-width="2"/><path d="M0,-6 L5,3 L-5,3 z" fill="#fff"/></g>`;
    // 2-ci mərhələ: kəsişmələrə toxunmaq
    if (st.phase === 'p2' && !pick) for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) o += `<circle class="mp-node" data-x="${x}" data-y="${y}" cx="${P(x)}" cy="${P(y)}" r="20"/>`;
    return `${o}</svg>`;
  }
  // xəritə ekrana sığsın, altında söhbət üçün oxunaqlı, sürüşən yer qalsın (söhbət xəritənin üstünə çıxmır)
  const CHAT_MIN = 120;
  function fitMap() {
    const mid = $('.mp-mid');
    const svg = $('.mp-svg');
    if (!mid || !svg) return;
    const avail = mid.clientHeight - $('#blTask').offsetHeight - 12 - CHAT_MIN;
    const size = Math.max(170, Math.min(mid.clientWidth, avail, 420));
    svg.style.width = `${size}px`;
  }
  if ('ResizeObserver' in window) new ResizeObserver(() => alive() && fitMap()).observe($('.mp-mid'));
  else window.addEventListener('resize', () => alive() && fitMap());
  let toastT = null;
  const toast = (t) => {
    const el = $('#mpToast');
    el.textContent = t;
    el.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('show'), 1800);
  };
  function paint() {
    $('#frProg').innerHTML = `<b>🗺️ Oyun ${st.game}</b> · ${st.phase === 'p1' ? '1) sən de' : '2) sən çək'}`;
    $('#blScore').textContent = `✅ ${st.ok} · ❌ ${st.bad}`;
    $('#mpMap').innerHTML = mapSvg();
    const box = $('#blTask');
    const g = item(st.g1);
    if (st.phase === 'p1') {
      box.innerHTML = `<div class="tm-t">🎤 Yolu de: 🔴 → ${g.e} <b>${esc(st.g1)}</b> (${g.az})</div><div class="tm-ex ${st.tries ? 'show' : ''}"><button type="button" id="blExBtn">💡 Nümunə</button>${st.hist.length ? '<button type="button" id="mpUndo">↩️ Geri</button>' : ''}<span>${esc(nextHint(st.m, st.w, st.g1, st.tries))}</span></div>`;
    } else {
      const fin = st.step >= rt2().steps.length;
      box.innerHTML = `<div class="tm-t">✏️ ${fin ? 'Hədəf yerə toxun — hansı yerdir?' : 'Qulaq as və çək: addımın sonundakı kəsişməyə toxun.'}</div><div class="tm-ex"><button type="button" id="blExBtn">📝 Mətn</button><span>${esc(p2Line())}</span></div>`;
    }
    $('#blExBtn').addEventListener('click', () => {
      $('#blTask .tm-ex').classList.toggle('show');
      fitMap();
    });
    fitMap();
    const u = $('#mpUndo');
    if (u)
      u.addEventListener('click', () => {
        const h = st.hist.pop();
        if (!h) return;
        st.w = h.w;
        st.segs = st.segs.slice(0, h.n);
        save();
        paint();
        toast('↩️ Son addım silindi');
      });
  }
  paint();
  const rb = $('#blRestart');
  if (rb)
    rb.addEventListener('click', () => {
      if (!confirm('Əvvəldən başlasın?')) return;
      store.set(KEY, null);
      ctx.teardown();
      renderKarte(ctx);
    });

  // ---------- gediş ----------
  const sayIt = (line) => {
    st.lastLine = line;
    return `say exactly in German: "${line}" Then end your turn and wait for the learner.`;
  };
  const art = (k) => item(k).g;
  // şagirdin addımlarını xəritəyə köçür
  function addSegs(list) {
    list.forEach((a, i) => st.segs.push({ x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2, head: i === list.length - 1 }));
  }
  function judge(heard) {
    if (st.phase !== 'p1') return `The learner must draw on the map now (no speaking needed). Say in ${expl}: "İndi xəritədə çək — kəsişməyə toxun." Then repeat exactly in German: "${p2Line()}" Then end your turn and wait.`;
    const sources = [String(heard || '').trim(), userUtter.trim()].filter(Boolean);
    let res = null;
    for (const t of sources) {
      const r = judgeSay(t, st.m, st.w, st.g1);
      if (r.ok) {
        res = r;
        break;
      }
      if (!res) res = r;
    }
    res = res || { ok: false, az: 'Yolu de.' };
    const said = sources[0] || '—';
    if (!res.ok) {
      st.tries++;
      st.bad++;
      fx.oops();
      const ex = nextHint(st.m, st.w, st.g1, st.tries);
      if ((said.match(/[a-zäöüß]{2,}/gi) || []).length >= 2) saveMistake(cat, d, { wrong: said, correct: ex, explanation: res.az });
      addLine('mnote', `❌ ${res.az}`);
      save();
      paint();
      return `WRONG. Explain in ${expl} using exactly this content (naturally, no label or prefix): ${res.az} Then say this example slowly in German: "${ex}" and ask the learner in ${expl} to try again. Then end your turn.`;
    }
    st.hist.push({ w: st.w, n: st.segs.length });
    addSegs(res.segs);
    st.w = res.w;
    st.ok++;
    st.tries = 0;
    fx.ding();
    addLine('okline', `✅ ${said}`);
    if (res.arrived) {
      // hədəfə çatdıq: ox binaya qədər
      const p = placeOf(st.m, st.g1);
      if (segKey(st.w.x, st.w.y, st.w.h) === p.seg) {
        const q = placeXY(p);
        st.segs.push({ x1: st.w.x, y1: st.w.y, px2: q.mx, py2: q.my, head: true });
      }
      const g1 = st.g1;
      st.old = st.segs;
      st.segs = [];
      st.found1 = true;
      st.phase = 'p2';
      st.w = { ...st.m.start, last: [] };
      st.step = 0;
      st.prog = 0;
      st.hist = [];
      save();
      paint();
      sys(`🎯 ${g1} — tapıldı! İndi müəllim yolu deyir, sən çək.`);
      return `CORRECT. Say in German: "Super, danke! Da ist ${art(g1) === 'der' ? 'der' : art(g1)} ${g1}!" Then say in ${expl}: "Əla! İndi növbə məndədir: özümə bir yer seçdim. Qulaq as və xəritədə çək — kəsişmələrə toxun. Start nöqtəsindən başlayırıq." Then ${sayIt(p2Line())}`;
    }
    save();
    paint();
    return `CORRECT. Say in German: "Okay! Und dann?" Then end your turn and wait.`;
  }
  // 2-ci mərhələ: şagird xəritədə çəkir
  let busy = false;
  const tell = (t) => session && session.ready && session.sendText(t);
  function wrongTap(az) {
    st.bad++;
    st.tries++;
    fx.oops();
    addLine('mnote', `❌ ${az}`);
    save();
    tell(`[App] The learner drew it wrong on the map. Explain in ${expl} using exactly this content (naturally, no label or prefix): ${az} Then repeat slowly in German: "${p2Line()}" Then end your turn and wait.`);
  }
  $('#mpMap').addEventListener('click', (e) => {
    if (st.phase !== 'p2' || busy) return;
    if (!session || !session.ready) return toast('Əvvəl ▶️ Başla düyməsini bas');
    const rt = rt2();
    const node = e.target.closest('.mp-node');
    const pl = e.target.closest('.mp-pl');
    if (st.step < rt.steps.length) {
      if (!node) return toast(pl ? 'Əvvəl yolu çək — kəsişməyə toxun' : '');
      const stp = rt.steps[st.step];
      const tap = { x: +node.dataset.x, y: +node.dataset.y };
      const ei = endInfoOf(st.m, stp, salt(st.step), st.step === 0);
      const r = judgeTap(st.m, stp, { x: st.w.x, y: st.w.y }, st.w.h, st.prog, tap, ei);
      if (r.ignore) return;
      if (r.line) return toast('Küçə boyunca düz çək — eyni küçədəki kəsişməyə toxun');
      st.old = [];
      if (!r.ok) {
        redSeg = { x1: st.w.x, y1: st.w.y, x2: tap.x, y2: tap.y, head: true };
        paint();
        busy = true;
        setTimeout(() => {
          busy = false;
          redSeg = null;
          if (alive()) paint();
        }, 1300);
        wrongTap(r.az);
        return;
      }
      const eh = stp.nodes[0].h;
      st.segs.push({ x1: st.w.x, y1: st.w.y, x2: tap.x, y2: tap.y, head: true });
      st.w = { x: tap.x, y: tap.y, h: eh, last: [] };
      st.prog += r.k;
      if (!r.done) {
        save();
        paint();
        return toast('✓ Düzdür — davam et');
      }
      st.step++;
      st.prog = 0;
      st.ok++;
      st.tries = 0;
      fx.ding();
      addLine('okline', '✅ Addım düz çəkildi');
      save();
      paint();
      tell(`[App] The learner drew this step correctly. Say in German: "Richtig!" Then ${sayIt(p2Line())}`);
      save();
      return;
    }
    // son: hədəf yerə toxun
    if (!pl) return toast('İndi yerə (binaya) toxun — hədəf hansıdır?');
    const k = pl.dataset.k;
    const r = judgePlace(st.m, rt, st.g2, k);
    if (!r.ok) return wrongTap(r.az);
    st.ok++;
    st.tries = 0;
    st.found2 = k;
    st.wins++;
    const g2 = st.g2;
    addLine('okline', `✅ ${item(g2).e} ${g2}`);
    const done = store.get('done', {});
    done[d.id] = done[d.id] || Date.now();
    store.set('done', done);
    fx.win();
    confetti($('#blTask'));
    paint();
    busy = true;
    const game = st.game + 1;
    Object.assign(st, newGame(st.base, game), { game, found2: null });
    save();
    setTimeout(() => {
      busy = false;
      if (!alive()) return;
      paint();
      sys(`🗺️ Oyun ${game} — yeni xəritə!`);
    }, 2600);
    tell(`[App] The learner found it. Say in German: "Richtig! Das ist ${art(g2)} ${g2}!" Then say in ${expl}: "Afərin! Oyun bitdi — indi yeni xəritə!" Then ${sayIt(ask1())}`);
  });
  const resumeTail = () => (st.phase === 'p2' ? sayIt(p2Line()) : st.hist.length ? `say in German: "Und dann? Wie komme ich ${zuOf(st.g1)}?" Then end your turn and wait.` : sayIt(ask1()));

  // ---------- səsli sessiya ----------
  let waitTimers = [];
  const stopWaiting = () => (waitTimers.forEach(clearTimeout), (waitTimers = []));
  let micOn = true;
  const idleStatus = () => (ptt ? 'Danışmaq üçün 🎙️ düyməsini basılı saxla' : micOn ? '🎧 Dinləyirəm… danış' : '🔇 Mikrofon bağlıdır');

  startBtn.addEventListener('click', async () => {
    dlog.start(`${d.title} · ${s.mode}`);
    fx.init();
    startBtn.disabled = true;
    setStatus('Qoşulur…');
    chat.innerHTML = '';
    let started = Date.now();
    session = new LiveSession({
      apiKey: s.apiKey,
      model: (!s.modelPicked && store.get('workingModel')) || s.model,
      fallbackModels: MODELS,
      transcriptionLanguages: ['de-DE', 'az-AZ'],
      voice: s.voice,
      pushToTalk: ptt,
      holdBuffer: true, // basılı ikən səsi saxla — buraxanda hamısı birlikdə getsin
      systemText: kartePrompt(expl),
      log: (k, x) => dlog.add(k, x),
      tools: TOOLS,
      onTool(name, args) {
        stopWaiting();
        if (name !== 'learner_said') return 'unknown function';
        if (args.heard) addLine('heardline', `🧑‍🏫 Müəllim eşitdi: ${args.heard}`);
        return new Promise((r) => setTimeout(r, 500)).then(() => judge(args.heard));
      },
      onEvent(type, data) {
        switch (type) {
          case 'ready': {
            if (data && data.model && !data.reconnect) store.set('workingModel', data.model);
            if (data && data.reconnect) {
              setStatus(idleStatus());
              sys(data.resumed ? '✅ Bağlantı bərpa olundu.' : `✅ Yenidən qoşuldu (${data.model}).`);
              session.sendText(`[App] The connection was restarted. Same lesson. Do NOT greet. Then ${resumeTail()}`);
              break;
            }
            if (data && data.model) sys(`🤖 Model: ${data.model}`);
            const r = $('.bl-rb');
            if (r) r.remove();
            started = Date.now();
            startBtn.hidden = true;
            micBtn.hidden = endBtn.hidden = textForm.hidden = false;
            setStatus(idleStatus());
            if (st.started) session.sendText(`[App] The learner continues (progress saved). Do NOT explain again. Say in ${expl}: "Xoş gəldin! Davam edirik." Then ${resumeTail()}`);
            else {
              st.started = true;
              save();
              session.sendText(`[App] Start the lesson. Say in ${expl}, ONCE and briefly: "Xəritə oyunu! Əvvəl mən turistəm — sən yolu addım-addım deyirsən, mən xəritədə oxla çəkirəm. Sonra mən özümə yer seçirəm, yolu deyirəm — sən çəkirsən. Sözlər: geradeaus — düz, links — sol, rechts — sağ, die Ampel — işıqfor, die Kreuzung — kəsişmə." Then ${sayIt(ask1())}`);
            }
            ctx.setTimer(
              setInterval(() => {
                const sec = Math.floor((Date.now() - started) / 1000);
                timerEl.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
              }, 1000),
            );
            break;
          }
          case 'userText':
            data = String(data).replace(/<[^>]*>/g, '');
            if (!data.trim()) break;
            userUtter += data;
            addText('user', data);
            break;
          case 'aiText':
            stopWaiting();
            if (last && last.role === 'user') last.open = false;
            addText('ai', data);
            break;
          case 'turnComplete':
            stopWaiting();
            if (last) last.open = false;
            break;
          case 'speaking':
            if (data) stopWaiting();
            setStatus(data ? '🗣️ Müəllim danışır…' : idleStatus());
            break;
          case 'level':
            levelEl.style.width = `${Math.round(data * 100)}%`;
            break;
          case 'reconnecting':
            sys(`⚠️ Bağlantı qopdu (kod ${data.code}). Yenidən qoşulur… (${data.attempt})`);
            setStatus('🔄 Yenidən qoşulur…');
            break;
          case 'close':
            sys(closeMessage(data));
            setStatus('Bağlantı bitdi');
            micBtn.hidden = endBtn.hidden = textForm.hidden = true;
            startBtn.hidden = false;
            startBtn.disabled = false;
            startBtn.textContent = '🔄 Yenidən qoşul';
            if (session) session.cleanup();
            break;
        }
      },
    });
    ctx.setSession(session);
    try {
      await session.start();
    } catch (e) {
      sys(e && e.name === 'NotAllowedError' ? '🎙️ Mikrofon icazəsi verilmədi.' : `Xəta: ${e.message || e}`);
      ctx.teardown();
      startBtn.disabled = false;
      setStatus('Hazır');
    }
  });

  // Mikrofon
  let releaseTimer = null;
  function newPress() {
    userUtter = '';
    if (last && last.role === 'user') last.open = false;
  }
  if (ptt) {
    micBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      micBtn.classList.add('hold');
      if (releaseTimer) {
        clearTimeout(releaseTimer);
        releaseTimer = null;
        if (session) session.setSending(false);
      }
      stopWaiting();
      newPress();
      if (session) session.setSending(true);
      setStatus('🔴 Danış… (buraxanda göndərilir)');
    });
    const up = () => {
      if (!micBtn.classList.contains('hold')) return;
      micBtn.classList.remove('hold');
      setStatus('⏳ Cavab gözlənilir…');
      releaseTimer = setTimeout(() => {
        releaseTimer = null;
        if (!session) return;
        session.setSending(false);
        stopWaiting();
        waitTimers.push(setTimeout(() => session && session.sendSilenceAndEnd(1.2), 4000));
        waitTimers.push(setTimeout(() => session && session.ready && session.sendText('[App] The learner has finished speaking. Call learner_said with what they said now.'), 8000));
      }, 450);
    };
    micBtn.addEventListener('pointerup', up);
    micBtn.addEventListener('pointerleave', up);
    micBtn.addEventListener('pointercancel', up);
    micBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  } else {
    micBtn.addEventListener('click', () => {
      micOn = !micOn;
      if (session) session.setSending(micOn);
      micBtn.classList.toggle('off', !micOn);
      setStatus(idleStatus());
    });
  }

  endBtn.addEventListener('click', () => session && session.sendText('[App] The learner wants to stop. Say goodbye briefly in Azerbaijani; the progress is saved.'));

  textForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('#textIn');
    const t = inp.value.trim();
    if (!t || !session) return;
    newPress();
    userUtter = t;
    addText('user', t);
    last.open = false;
    dlog.add('yazılı', t);
    session.sendText(`[App] The learner TYPED this: "${t}". The app already checked it: ${judge(t)}`);
    inp.value = '';
  });
}
