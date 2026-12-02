// "Saatı dinlə və yaz" — müəllim (Gemini) saatı səslə deyir, şagird rəqəmlə yazır, tətbiq yoxlayır.
// app.js yalnız renderHoer(ctx) çağırır. Bütün saatlar (288), hər dərsdə 10 — təkrarsız, öz hovuzu ilə.

import { LiveSession } from './live.js';
import { ALL_TIMES } from './uhr-core.js';
import { spoken, forms, checkTyped, takeTimes, hhmm } from './hoer-core.js';
import { dlog, showLogOverlay } from './log.js';

const LANG = { az: 'Azerbaijani', tr: 'Turkish', de: 'very simple German' };

function hoerPrompt(expl) {
  return `You are a friendly German teacher. The learner is an A1.1 beginner whose native language is Azerbaijani.
This is a LISTENING exercise about telling the time: you say a German time sentence, the learner WRITES the time in digits.

THE APP CONTROLS THE LESSON. Messages starting with "[App]" come from the app — follow them silently and exactly.
- Say ONLY what the app tells you, exactly as given. Say the German time sentences slowly and very clearly.
- NEVER say the time in digits, never translate the time, never give the answer — unless the app tells you to.
- The learner does not speak; do not ask questions, do not wait for speech. Keep everything short.`;
}

export function renderHoer(ctx) {
  const { $app, d, cat, store, esc, header, fx, confetti, saveMistake, closeMessage, MODELS } = ctx;
  const s = ctx.settings();
  const expl = LANG[s.explainLang] || LANG.az;
  const KEY = `hoer.${d.id}`;
  const fresh = () => {
    const r = takeTimes(store.get('hoerPool', null));
    store.set('hoerPool', r.pool);
    return { v: 1, times: r.times, forms: forms(r.times.length), i: 0, tries: 0, ok: 0, bad: 0, log: [], finished: false };
  };
  const save = () => store.set(KEY, st);
  let st = store.get(KEY, null);
  if (!st || st.v !== 1 || !Array.isArray(st.times)) {
    st = fresh();
    save(); // dərhal saxla — yenidən açanda eyni 10 saat qalsın
  }
  const T = () => st.times[st.i];
  const F = () => st.forms[st.i];
  const line = () => spoken(T(), F());
  const pool = () => store.get('hoerPool', { asked: 0 });

  $app.innerHTML = `
    ${header(esc(d.title), `#/d/${d.id}`)}
    <main class="practice hr">
      <div class="uh-top"><span id="hrProg"></span><span id="hrScore"></span></div>
      <div class="uh-mid" id="hrMid">
        <div class="hr-card" id="hrCard"></div>
        <div class="hr-log" id="hrLog"></div>
        <div id="chat" class="chat hr-chat"><div class="sys">${s.apiKey ? 'Müəllim saatı almanca deyəcək (bəzən rəsmi, bəzən qeyri-rəsmi). Sən eşitdiyini rəqəmlə yaz: məsələn 20:00 və ya 09:30.' : '🔑 Əvvəlcə <a href="#/settings">Ayarlar</a>-da API açarını yaz.'}</div></div>
      </div>
      <div class="controls">
        <div class="status"><span id="status">Hazır</span><span><button id="logBtn" type="button" class="mini-btn" title="Jurnal">📋</button> <span id="timer"></span></span></div>
        <div class="buttons">
          <button class="btn primary big" id="startBtn" ${s.apiKey ? '' : 'disabled'}>${st.finished ? '🔄 Növbəti 10 saat' : '▶️ Başla'}</button>
          <button class="btn ghost" id="endBtn" hidden>⏹ Bitir</button>
        </div>
        <form id="hrForm" class="hr-form" hidden>
          <input id="hrIn" inputmode="decimal" placeholder="Saat: 20:00" autocomplete="off" maxlength="5">
          <button class="btn primary">✔️ Yoxla</button>
        </form>
      </div>
    </main>`;

  const $ = (q) => $app.querySelector(q);
  const root = $('main');
  const alive = () => document.body.contains(root);
  const chat = $('#chat');
  const statusEl = $('#status');
  const timerEl = $('#timer');
  const startBtn = $('#startBtn');
  const endBtn = $('#endBtn');
  const form = $('#hrForm');
  const input = $('#hrIn');
  $('#logBtn').addEventListener('click', () => showLogOverlay($app));
  const setStatus = (t) => (statusEl.textContent = t);
  const scroll = () => {
    const m = $('#hrMid');
    m.scrollTop = m.scrollHeight;
  };
  let session = null;
  function addLine(cls, text) {
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text;
    chat.appendChild(el);
    scroll();
  }
  const sys = (t) => addLine('sys', t);

  // ---------- ekran ----------
  function paint() {
    const p = pool();
    $('#hrProg').innerHTML = st.finished ? '🏆 10 saat bitdi' : `<b>Saat ${st.i + 1}/10</b> · bütün saatlar: ${p.asked || 0}/${ALL_TIMES.length}`;
    $('#hrScore').textContent = `✅ ${st.ok} · ❌ ${st.bad}`;
    const box = $('#hrCard');
    if (st.finished) {
      box.innerHTML = `<div class="uh-done">🏆 <b>Əla! 10 saatı eşidib yazdın.</b><br>Düz: ${st.ok} · səhv: ${st.bad}<br><small>Növbəti dərsdə başqa 10 saat olacaq (bütün saatlar: ${p.asked || 0}/${ALL_TIMES.length}).</small></div>`;
    } else {
      box.innerHTML = `<div class="hr-ear">👂</div>
        <div class="hr-qt"><small>Qulaq as və yaz</small><b>Saat neçədir?</b></div>
        <div class="hr-btns"><button type="button" id="hrRep">🔁 Yenə de</button><button type="button" id="hrSlow">🐢 Yavaş</button></div>`;
      $('#hrRep').addEventListener('click', () => sayCurrent(false));
      $('#hrSlow').addEventListener('click', () => sayCurrent(true));
    }
    // əvvəlki saatlar: nə deyildi, nə yazdın
    $('#hrLog').innerHTML = st.log
      .map((x) => `<div class="hr-row ${x.ok ? 'ok' : 'bad'}"><span>${x.ok ? '✅' : '❌'} <b>${esc(x.typed || '—')}</b>${x.ok ? '' : ` → <b>${hhmm(x.t)}</b>`}</span><small>${esc(x.said)}</small></div>`)
      .join('');
  }
  paint();

  // ---------- müəllim ----------
  function sayCurrent(slow) {
    if (!session || !session.ready || st.finished) return;
    session.sendText(`[App] Say again${slow ? ' VERY slowly, word by word' : ' slowly'}, exactly in German: "${line()}" Then stop.`);
  }
  function askNext(prefix = '') {
    input.value = '';
    paint();
    session.sendText(`[App] ${prefix}Say slowly and clearly, exactly in German: "${line()}" Then stop. Do not say anything else.`);
    setTimeout(() => alive() && input.focus(), 300);
  }
  function finish() {
    st.finished = true;
    save();
    const done = store.get('done', {});
    done[d.id] = done[d.id] || Date.now();
    store.set('done', done);
    form.hidden = true;
    paint();
    fx.win();
    confetti($('#hrCard'));
  }

  // ---------- şagirdin cavabı ----------
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!session || !session.ready || st.finished) return;
    const typed = input.value.trim();
    if (!typed) return;
    const t = T();
    const res = checkTyped(typed, t, F());
    dlog.add('yazdı', `${typed} (${hhmm(t)})`);
    if (res.ok) {
      fx.ding();
      if (!st.tries) st.ok++;
      st.log.push({ t, said: line(), typed, ok: true });
      addLine('okline', `✅ ${typed} — ${line()}`);
      st.i++;
      st.tries = 0;
      if (st.i >= st.times.length) {
        st.i = st.times.length - 1;
        save();
        session.sendText(`[App] Say in German: "Richtig!" Then say in ${expl}: "Əla! On saatın hamısını eşidib yazdın. Növbəti dərsdə başqa saatlar olacaq." Then stop.`);
        setTimeout(() => alive() && finish(), 600);
        return;
      }
      save();
      askNext('Say in German: "Richtig!" Then ');
      return;
    }
    fx.oops();
    st.bad++;
    st.tries++;
    if (st.tries >= 2) {
      // iki dəfə səhv: cavabı göstər, növbəti saata keç
      addLine('mnote', `❌ ${typed} — düzgün: ${hhmm(t)} ("${line()}")`);
      saveMistake(cat, d, { wrong: `${line()} → ${typed}`, correct: hhmm(t), explanation: res.az });
      st.log.push({ t, said: line(), typed, ok: false });
      const said = line();
      st.i++;
      st.tries = 0;
      if (st.i >= st.times.length) {
        st.i = st.times.length - 1;
        save();
        session.sendText(`[App] Say in ${expl}: "Düzgün cavab: ${hhmm(t)}." Then say in German slowly: "${said}" Then say in ${expl}: "Dərs bitdi." Then stop.`);
        setTimeout(() => alive() && finish(), 600);
        return;
      }
      save();
      askNext(`Say in ${expl}: "Düzgün cavab: ${hhmm(t)}." Then say in German slowly: "${said}" Then say in ${expl}: "Növbəti saat." Then `);
      return;
    }
    // birinci səhv: ipucu ver, eyni saatı yenə de (cavabı açma)
    addLine('mnote', `❌ ${typed} — ${res.az}`);
    save();
    paint();
    input.select();
    session.sendText(`[App] The learner wrote "${typed}" — WRONG. Say in ${expl} (naturally, without giving the answer): ${res.az} Then say again slowly, exactly in German: "${line()}" Then stop.`);
  });

  // ---------- sessiya ----------
  startBtn.addEventListener('click', async () => {
    if (st.finished) {
      store.set(KEY, null);
      ctx.teardown();
      renderHoer(ctx);
      return;
    }
    dlog.start(`${d.title}`);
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
      pushToTalk: true, // şagird danışmır — mikrofon heç vaxt göndərmir
      systemText: hoerPrompt(expl),
      log: (k, x) => dlog.add(k, x),
      onEvent(type, data) {
        switch (type) {
          case 'ready': {
            if (data && data.model && !data.reconnect) store.set('workingModel', data.model);
            if (data && data.reconnect) {
              sys(data.resumed ? '✅ Bağlantı bərpa olundu.' : `✅ Yenidən qoşuldu (${data.model}).`);
              session.sendText(`[App] The connection was restarted. Do NOT greet. Say slowly, exactly in German: "${line()}" Then stop.`);
              break;
            }
            if (data && data.model) sys(`🤖 Model: ${data.model}`);
            started = Date.now();
            startBtn.hidden = true;
            endBtn.hidden = form.hidden = false;
            setStatus('👂 Qulaq as və yaz');
            if (st.i > 0) session.sendText(`[App] Say in ${expl}: "Davam edirik." Then say slowly and clearly, exactly in German: "${line()}" Then stop.`);
            else session.sendText(`[App] Say in ${expl}, ONCE and briefly: "Mən saatı almanca deyəcəyəm — bəzən rəsmi, bəzən qeyri-rəsmi. Sən eşitdiyini rəqəmlə yaz, məsələn iyirmi sıfır sıfır." Then say slowly and clearly, exactly in German: "${line()}" Then stop.`);
            setTimeout(() => alive() && input.focus(), 300);
            ctx.setTimer(
              setInterval(() => {
                const sec = Math.floor((Date.now() - started) / 1000);
                timerEl.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
              }, 1000),
            );
            break;
          }
          case 'speaking':
            setStatus(data ? '🗣️ Müəllim danışır…' : '👂 Qulaq as və yaz');
            break;
          case 'reconnecting':
            sys(`⚠️ Bağlantı qopdu (kod ${data.code}). Yenidən qoşulur… (${data.attempt})`);
            setStatus('🔄 Yenidən qoşulur…');
            break;
          case 'close':
            sys(closeMessage(data));
            setStatus('Bağlantı bitdi');
            endBtn.hidden = form.hidden = true;
            startBtn.hidden = false;
            startBtn.disabled = false;
            startBtn.textContent = st.finished ? '🔄 Növbəti 10 saat' : '🔄 Yenidən qoşul';
            if (session) session.cleanup();
            break;
          // müəllimin mətni (aiText) göstərilmir — dinləmə məşqidir, cavab ekranda görünməsin
        }
      },
    });
    ctx.setSession(session);
    try {
      await session.start();
    } catch (e) {
      sys(e && e.name === 'NotAllowedError' ? '🎙️ Mikrofon icazəsi verilmədi (səs bağlantısı üçün lazımdır, amma bu dərsdə danışmırsan).' : `Xəta: ${e.message || e}`);
      ctx.teardown();
      startBtn.disabled = false;
      setStatus('Hazır');
    }
  });
  endBtn.addEventListener('click', () => {
    if (session) session.sendText('[App] The learner wants to stop. Say goodbye briefly in Azerbaijani; the progress is saved.');
  });
}
