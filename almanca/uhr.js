// "Wie spät ist es?" — saatın rəsmi və qeyri-rəsmi deyilişi, səsli (Gemini). app.js yalnız renderUhr(ctx) çağırır.
//
// Hər dərsdə 10 saat (təkrarsız; bütün 288 saat soruşulandan sonra hovuz yenidən başlayır):
// 5-i rəqəmlə (18:30), 5-i azərbaycanca təsvirlə ("axşam yeddinin yarısı"). Hər saat iki formada:
// əvvəl RƏSMİ (achtzehn Uhr dreißig), müəllim düzdür desə — QEYRİ-RƏSMİ (halb sieben). Düz/səhv qərarını TƏTBİQ verir.

import { LiveSession } from './live.js';
import { plausibleTranscript } from './checker.js';
import { correctionRules } from './prompt.js';
import { ALL_TIMES, hhmm, official, informal, informalAlt, dayPartDe, azDescribe, checkOfficial, checkInformal, takeTimes, kinds } from './uhr-core.js';
import { dlog, showLogOverlay } from './log.js';

const LANG = { az: 'Azerbaijani', tr: 'Turkish', de: 'very simple German' };

function uhrPrompt(expl) {
  return `You are a friendly German teacher. The learner is an A1.1 beginner whose native language is Azerbaijani.
Topic: telling the time. Every time must be said in TWO ways: first the OFFICIAL form (24 hours: "achtzehn Uhr dreißig"), then the INFORMAL form (12 hours: "halb sieben", "Viertel nach drei", "zehn vor acht").

THE APP CONTROLS THE LESSON. It decides the question, what you say and whether the answer is correct. Messages starting with "[App]" come from the app — follow them silently and exactly.

YOUR JOB — strictly:
1. Say ONLY what the app tells you, exactly, slowly and clearly. Never say the answer before the learner has tried.
2. After EVERY answer of the learner, call the function learner_said with heard = EXACTLY what the learner said, word by word, uncorrected (wrong times like "halb sechs" must stay as they were). Then follow the function response exactly.
3. If the response says WRONG: explain in ${expl} using the content the app gives you (naturally, no label or prefix), say the correct German form slowly, and ask the learner in ${expl} to say it again. Then end your turn and wait.
4. If the response says CORRECT: say only what the response tells you.
5. Never answer questions that are not about this lesson. Keep everything short.

${correctionRules(expl)}`;
}

const TOOLS = [
  {
    name: 'learner_said',
    description: "Send the learner's answer to the app. Call after EVERY answer of the learner; the app checks it and tells you what to say.",
    parameters: { type: 'OBJECT', properties: { heard: { type: 'STRING', description: 'Exactly what the learner said, word by word, uncorrected.' } }, required: ['heard'] },
  },
];

// analoq saat (SVG)
function clockSvg(t) {
  const h = Math.floor(t / 60) % 12, m = t % 60;
  const ha = (h + m / 60) * 30, ma = m * 6;
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 * Math.PI) / 180;
    return `<line x1="${50 + 40 * Math.sin(a)}" y1="${50 - 40 * Math.cos(a)}" x2="${50 + 45 * Math.sin(a)}" y2="${50 - 45 * Math.cos(a)}" />`;
  }).join('');
  const nums = [12, 3, 6, 9].map((n, i) => `<text x="${50 + 33 * Math.sin((i * Math.PI) / 2)}" y="${54 - 33 * Math.cos((i * Math.PI) / 2)}">${n}</text>`).join('');
  return `<svg viewBox="0 0 100 100" class="uh-clock"><circle cx="50" cy="50" r="48" class="uh-face"/><g class="uh-ticks">${ticks}</g><g class="uh-nums">${nums}</g>
    <line x1="50" y1="50" x2="50" y2="27" class="uh-h" style="transform:rotate(${ha}deg)"/><line x1="50" y1="50" x2="50" y2="14" class="uh-m" style="transform:rotate(${ma}deg)"/><circle cx="50" cy="50" r="3" class="uh-dot"/></svg>`;
}

export function renderUhr(ctx) {
  const { $app, d, cat, store, esc, header, fx, confetti, saveMistake, closeMessage, MODELS } = ctx;
  const s = ctx.settings();
  const ptt = s.mode === 'ptt';
  const expl = LANG[s.explainLang] || LANG.az;
  const KEY = `uhr.${d.id}`;
  const fresh = () => {
    const r = takeTimes(store.get('uhrPool', null));
    store.set('uhrPool', r.pool);
    return { v: 1, times: r.times, kinds: kinds(r.times.length), i: 0, phase: 'off', ok: 0, bad: 0, tries: 0, finished: false };
  };
  let st = store.get(KEY, null);
  const save = () => store.set(KEY, st);
  if (!st || st.v !== 1 || !Array.isArray(st.times)) {
    st = fresh();
    save(); // dərhal saxla — səhifəni yenidən açanda eyni 10 saat qalsın (hovuzdan boşuna götürülməsin)
  }
  const T = () => st.times[st.i];
  const kind = () => st.kinds[st.i];
  const pool = () => store.get('uhrPool', { asked: 0, cycle: 1 });

  $app.innerHTML = `
    ${header(esc(d.title), `#/d/${d.id}`)}
    <main class="practice uh">
      <div class="uh-top"><span id="uhProg"></span><span id="uhScore"></span></div>
      ${(st.i > 0 || st.phase !== 'off') && !st.finished ? '<div class="resume-bar uh-rb">↩️ Qaldığın yerdən davam</div>' : ''}
      <div class="uh-mid" id="uhMid">
        <div class="uh-card" id="uhCard"></div>
        <details class="uh-rule"><summary>📐 Rəsmi və qeyri-rəsmi saat</summary>
          <table><tr><th></th><th>rəsmi (24 saat)</th><th>qeyri-rəsmi (1–12)</th></tr>
          <tr><td>18:00</td><td>achtzehn Uhr</td><td>sechs (Uhr)</td></tr>
          <tr><td>18:05</td><td>achtzehn Uhr fünf</td><td>fünf <b>nach</b> sechs</td></tr>
          <tr><td>18:15</td><td>achtzehn Uhr fünfzehn</td><td><b>Viertel nach</b> sechs</td></tr>
          <tr><td>18:25</td><td>achtzehn Uhr fünfundzwanzig</td><td>fünf <b>vor halb</b> sieben</td></tr>
          <tr><td>18:30</td><td>achtzehn Uhr dreißig</td><td><b>halb sieben</b></td></tr>
          <tr><td>18:35</td><td>achtzehn Uhr fünfunddreißig</td><td>fünf <b>nach halb</b> sieben</td></tr>
          <tr><td>18:45</td><td>achtzehn Uhr fünfundvierzig</td><td><b>Viertel vor</b> sieben</td></tr>
          <tr><td>18:50</td><td>achtzehn Uhr fünfzig</td><td>zehn <b>vor</b> sieben</td></tr></table>
          <small>"halb" — növbəti saatın yarısı: 6:30 = halb <b>sieben</b>. nach = keçir, vor = qalır.</small>
        </details>
        <div id="chat" class="chat uh-chat"><div class="sys">${s.apiKey ? 'Müəllim saatı soruşacaq. Hər saatı iki formada de: əvvəl rəsmi, sonra qeyri-rəsmi.' : '🔑 Əvvəlcə <a href="#/settings">Ayarlar</a>-da API açarını yaz.'}</div></div>
      </div>
      <div class="controls">
        <div class="status"><span id="status">Hazır</span><span><button id="logBtn" type="button" class="mini-btn" title="Jurnal">📋</button> <span id="timer"></span></span></div>
        <div class="meter"><span id="level"></span></div>
        <div class="buttons">
          <button class="btn primary big" id="startBtn" ${s.apiKey ? '' : 'disabled'}>${st.finished ? '🔄 Növbəti 10 saat' : '▶️ Başla'}</button>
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
    const m = $('#uhMid');
    m.scrollTop = m.scrollHeight;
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
      chat.appendChild(el);
      last = { role, el, open: true, raw: '' };
    }
    last.raw += text;
    last.el.textContent = role === 'user' && !plausibleTranscript(last.raw) ? '🎙️ (səsin yazıya çevrilmədi — müəllim səsini eşidir)' : last.raw;
    scroll();
  }
  function speak(t) {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'de-DE';
    u.rate = 0.85;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }
  root.addEventListener('click', (e) => {
    const r = e.target.closest('[data-de]');
    if (r) speak(r.dataset.de);
  });

  // ---------- ekran ----------
  function paint() {
    const p = pool();
    $('#uhProg').innerHTML = st.finished ? '🏆 10 saat bitdi' : `<b>Saat ${st.i + 1}/10</b> · bütün saatlar: ${p.asked || 0}/${ALL_TIMES.length}`;
    $('#uhScore').textContent = `✅ ${st.ok} · ❌ ${st.bad}`;
    const box = $('#uhCard');
    if (st.finished) {
      box.innerHTML = `<div class="uh-done">🏆 <b>Əla! 10 saatın hər birini iki formada dedin.</b><br>Düz: ${st.ok} · səhv: ${st.bad}<br><small>Növbəti dərsdə başqa 10 saat olacaq (bütün saatlar: ${p.asked || 0}/${ALL_TIMES.length}).</small></div>`;
      return;
    }
    const t = T();
    const showClock = kind() === 'digit' || st.phase === 'inf';
    const ex1 = official(t), ex2 = `${informal(t)} (${dayPartDe(t)})`;
    box.innerHTML = `<div class="uh-q">
        ${showClock ? `<div class="uh-face-wrap">${clockSvg(t)}<b class="uh-digit">${hhmm(t)}</b></div>` : '<div class="uh-face-wrap uh-hidden"><span>❓</span></div>'}
        <div class="uh-qt">${kind() === 'digit' ? '<small>Saat neçədir?</small><b>Wie spät ist es?</b>' : `<small>Bu saat almanca necə deyilir?</small><b>${esc(azDescribe(t))}</b>`}</div>
      </div>
      <div class="uh-steps"><span class="${st.phase === 'off' ? 'cur' : 'done'}">1️⃣ Rəsmi ${st.phase === 'inf' ? '✅' : ''}</span><span class="${st.phase === 'inf' ? 'cur' : ''}">2️⃣ Qeyri-rəsmi</span></div>
      <div class="uh-btns"><button type="button" id="uhHint">💡 Cavab</button></div>
      <div class="uh-ex ${st.tries ? 'show' : ''}" id="uhEx">
        <div><small>Rəsmi:</small> <i data-de="${esc(ex1)}">🔊 ${esc(ex1)}</i></div>
        <div><small>Qeyri-rəsmi:</small> <i data-de="${esc(informal(t))}">🔊 ${esc(ex2)}</i>${informalAlt(t) ? ` <small>və ya</small> <i data-de="${esc(informalAlt(t))}">🔊 ${esc(informalAlt(t))}</i>` : ''}</div>
      </div>`;
    $('#uhHint').addEventListener('click', () => $('#uhEx').classList.toggle('show'));
  }
  paint();

  // ---------- gediş ----------
  const askText = () => {
    const t = T();
    return kind() === 'digit'
      ? `say in ${expl}: "Ekrandakı saata bax." Then say in German: "Wie spät ist es? Bitte zuerst offiziell." (Do NOT say the time!) Then end your turn and wait.`
      : `say in ${expl}: "${azDescribe(t)} — almanca necə deyilir? Əvvəl rəsmi formada de." (Do NOT say the German answer!) Then end your turn and wait.`;
  };
  function finish() {
    st.finished = true;
    save();
    const done = store.get('done', {});
    done[d.id] = done[d.id] || Date.now();
    store.set('done', done);
    paint();
    fx.win();
    confetti($('#uhCard'));
  }
  function judge(heard) {
    if (st.finished) return 'The lesson is finished. Say goodbye briefly in Azerbaijani.';
    const t = T();
    const check = st.phase === 'off' ? checkOfficial : checkInformal;
    const sources = [String(heard || '').trim(), userUtter.trim()].filter(Boolean);
    let res = null;
    for (const x of sources) {
      const r = check(x, t);
      if (r.ok) {
        res = r;
        break;
      }
      if (!res) res = r;
    }
    res = res || { ok: false, az: 'Saatı de.' };
    const said = sources[0] || '—';
    const want = st.phase === 'off' ? official(t) : informal(t);
    if (!res.ok) {
      st.tries++;
      st.bad++;
      fx.oops();
      if ((said.match(/[a-zäöüß]{2,}/gi) || []).length >= 2) saveMistake(cat, d, { wrong: `${hhmm(t)}: ${said}`, correct: want, explanation: res.az });
      addLine('mnote', `❌ ${res.az}`);
      save();
      paint();
      return `WRONG. Explain in ${expl} using exactly this content (naturally, no label or prefix): ${res.az} Then say the correct German form slowly: "${want}" and ask the learner in ${expl} to say it again. Then end your turn. Stay at this step.`;
    }
    fx.ding();
    st.ok++;
    st.tries = 0;
    addLine('okline', `✅ ${said}`);
    if (st.phase === 'off') {
      st.phase = 'inf';
      save();
      paint();
      return `CORRECT. Say in German: "Richtig! Und jetzt inoffiziell, bitte." Then say in ${expl}: "İndi qeyri-rəsmi formada de." Then end your turn and wait.`;
    }
    st.phase = 'off';
    st.i++;
    if (st.i >= st.times.length) {
      st.i = st.times.length - 1;
      save();
      setTimeout(() => alive() && finish(), 900);
      return `CORRECT. Say in German: "Super!" Then say in ${expl}: "Əla! On saatın hamısını iki formada dedin. Növbəti dərsdə başqa saatlar olacaq." Then end your turn.`;
    }
    save();
    paint();
    return `CORRECT. Say in German: "Super, genau!" Then ${askText()}`;
  }
  const stateText = () => `Time ${st.i + 1}/10 (${hhmm(T())}); the learner must now say the ${st.phase === 'off' ? 'OFFICIAL' : 'INFORMAL'} form.`;

  // ---------- səsli sessiya ----------
  let waitTimers = [];
  const stopWaiting = () => (waitTimers.forEach(clearTimeout), (waitTimers = []));
  let micOn = true;
  const idleStatus = () => (ptt ? 'Danışmaq üçün 🎙️ düyməsini basılı saxla' : micOn ? '🎧 Dinləyirəm… danış' : '🔇 Mikrofon bağlıdır');
  const resumeTail = () => (st.phase === 'inf' ? `say in German: "Und jetzt inoffiziell, bitte." Then end your turn and wait.` : askText());

  startBtn.addEventListener('click', async () => {
    if (st.finished) {
      store.set(KEY, null);
      ctx.teardown();
      renderUhr(ctx);
      return;
    }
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
      holdBuffer: true, // basılı ikən səsi saxla — buraxanda hamısı birlikdə getsin (fasilədə kəsilməsin)
      systemText: uhrPrompt(expl),
      log: (k, x) => dlog.add(k, x),
      tools: TOOLS,
      onTool(name, args) {
        stopWaiting();
        if (name !== 'learner_said') return 'unknown function';
        // "Bas və danış": düymə hələ basılıdırsa — cümlə bitməyib. Buraxılana qədər gözlə, sonra BÜTÜN cümləni yoxla.
        const holding = ptt && micBtn.classList.contains('hold');
        const wait = holding ? waitRelease() : new Promise((r) => setTimeout(r, 500));
        return wait.then(() => {
          stopWaiting();
          const heard = String(args.heard || '').trim();
          const full = userUtter.trim();
          const text = holding && plausibleTranscript(full) && full.length > heard.length ? full : heard;
          if (text) addLine('heardline', `🧑‍🏫 Müəllim eşitdi: ${text}`);
          return judge(text);
        });
      },
      onEvent(type, data) {
        switch (type) {
          case 'ready': {
            if (data && data.model && !data.reconnect) store.set('workingModel', data.model);
            if (data && data.reconnect) {
              setStatus(idleStatus());
              sys(data.resumed ? '✅ Bağlantı bərpa olundu.' : `✅ Yenidən qoşuldu (${data.model}).`);
              session.sendText(`[App] The connection was restarted. Same lesson. ${stateText()} Do NOT greet or explain again. Say in ${expl}: "Davam edirik." Then ${resumeTail()}`);
              break;
            }
            if (data && data.model) sys(`🤖 Model: ${data.model}`);
            const r = $('.uh-rb');
            if (r) r.remove();
            started = Date.now();
            startBtn.hidden = true;
            micBtn.hidden = endBtn.hidden = textForm.hidden = false;
            setStatus(idleStatus());
            if (st.i > 0 || st.phase !== 'off') session.sendText(`[App] The learner continues (progress saved). ${stateText()} Do NOT explain again. Say in ${expl}: "Xoş gəldin! Davam edirik." Then ${resumeTail()}`);
            else session.sendText(`[App] Start the lesson. Say in ${expl}, ONCE and briefly: "Saat dərsi! Mən saatı soruşacağam. Hər saatı iki formada de: əvvəl rəsmi — məsələn 'achtzehn Uhr dreißig', sonra qeyri-rəsmi — 'halb sieben'." Then ${askText()}`);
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
            startBtn.textContent = st.finished ? '🔄 Növbəti 10 saat' : '🔄 Yenidən qoşul';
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
  let releaseWaiters = [];
  // düymə buraxılandan ~1.2 san sonra (son sözlərin yazısı da gəlsin) həll olunur
  const waitRelease = () => new Promise((r) => releaseWaiters.push(r));
  const notifyRelease = () => {
    const w = releaseWaiters;
    releaseWaiters = [];
    if (w.length) setTimeout(() => w.forEach((f) => f()), 1200);
  };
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
      notifyRelease();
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
    session.sendText(`[App] The learner TYPED this answer: "${t}". The app already checked it: ${judge(t)}`);
    inp.value = '';
  });
}
