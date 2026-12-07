// "Mit dem Fahrrad durch Berlin" (6-cı bölmə) — Präteritum von sein: Wo war die Gruppe / Wo waren die Touristen um …?
// app.js yalnız renderFahrrad(ctx) çağırır.
//
// Əvvəl müəllim proqramdakı 7 saatı (qarışıq sıra ilə) soruşur, şagird proqrama baxıb cavab verir; sonra şagird 7 sual verir,
// müəllim cavab verir. Suallar növbə ilə: "die Gruppe" (war) / "die Touristen" (waren). Düz/səhv qərarını TƏTBİQ verir.

import { LiveSession } from './live.js';
import { plausibleTranscript } from './checker.js';
import { correctionRules } from './prompt.js';
import { STOPS, SUBJ, hhmm, timeWords, question, answerLine, checkAnswer, checkQuestion } from './fahrrad-core.js';
import { dlog, showLogOverlay } from './log.js';

const LANG = { az: 'Azerbaijani', tr: 'Turkish', de: 'very simple German' };

function fahrradPrompt(expl) {
  return `You are a friendly German teacher. The learner is an A1.1 beginner whose native language is Azerbaijani.
Topic: "Mit dem Fahrrad durch Berlin" — a bike tour programme with times; past tense of sein: "Wo war die Gruppe um Viertel nach zwei?" — "Um Viertel nach zwei war die Gruppe am Pergamonmuseum." / "Wo waren die Touristen um halb drei?" — "Um halb drei waren die Touristen am Brandenburger Tor."

THE APP CONTROLS THE LESSON. It decides what you say and whether the learner's sentence is correct. Messages starting with "[App]" come from the app — follow them silently and exactly.

YOUR JOB — strictly:
1. Say ONLY what the app tells you, in German, exactly as given, slowly and clearly.
2. After EVERY sentence of the learner, call the function learner_said with heard = EXACTLY what the learner said, word by word, uncorrected (wrong forms like "die Gruppe waren" must stay as they were). Then follow the function response exactly.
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

export function renderFahrrad(ctx) {
  const { $app, d, cat, store, esc, header, fx, confetti, saveMistake, closeMessage, MODELS } = ctx;
  const s = ctx.settings();
  const ptt = s.mode === 'ptt';
  const expl = LANG[s.explainLang] || LANG.az;
  const KEY = `fahrrad.${d.id}`;
  // müəllimin suallarının sırası qarışıq; k: 0–6 müəllim soruşur, 7–13 şagird soruşur
  const fresh = () => {
    const order = STOPS.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return { v: 1, order, k: 0, asked: [], ok: 0, bad: 0, tries: 0, lastLine: '', started: false, finished: false };
  };
  const save = () => store.set(KEY, st);
  let st = store.get(KEY, null);
  if (!st || st.v !== 1) {
    st = fresh();
    save();
  }
  const N = STOPS.length;
  const teacherPhase = () => st.k < N;
  const subj = () => ((teacherPhase() ? st.k : st.k - N) % 2 ? 'touristen' : 'gruppe');
  const stop = () => STOPS[st.order[st.k]];

  $app.innerHTML = `
    ${header(esc(d.title), `#/d/${d.id}`)}
    <main class="practice bl">
      <div class="bl-top"><span id="frProg"></span><span id="blScore"></span></div>
      ${st.started && !st.finished ? '<div class="resume-bar bl-rb">↩️ Qaldığın yerdən davam <button type="button" id="blRestart">🔄 Yenidən başla</button></div>' : ''}
      <div class="bl-mid" id="blMid">
        <div class="fr-q" id="frQ"></div>
        <div class="bl-task" id="blTask"></div>
        <div class="fr-prog" id="frProgram"></div>
        <div class="fr-memo"><b>Minimemo — Präteritum von sein:</b> ich war · du warst · er/es/sie <b>war</b> · wir waren · ihr wart · sie/Sie <b>waren</b><br><span>die Gruppe → <b>war</b> · die Touristen → <b>waren</b></span></div>
        <div id="chat" class="chat bl-chat"><div class="sys">${s.apiKey ? 'Əvvəl müəllim soruşur: "Wo war die Gruppe um …?" — sən proqrama baxıb cavab verirsən. Sonra sən soruşursan. Başlamaq üçün düyməyə bas.' : '🔑 Əvvəlcə <a href="#/settings">Ayarlar</a>-da API açarını yaz.'}</div></div>
      </div>
      <div class="controls">
        <div class="status"><span id="status">Hazır</span><span><button id="logBtn" type="button" class="mini-btn" title="Jurnal">📋</button> <span id="timer"></span></span></div>
        <div class="meter"><span id="level"></span></div>
        <div class="buttons">
          <button class="btn primary big" id="startBtn" ${s.apiKey ? '' : 'disabled'}>${st.finished ? '🔄 Yenidən' : '▶️ Başla'}</button>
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
    const m = $('#blMid');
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
  function paint() {
    const sj = SUBJ[subj()];
    $('#frProg').innerHTML = st.finished ? '🏆 Bitdi' : teacherPhase() ? `<b>1. Müəllim soruşur</b> · ${st.k + 1}/${N}` : `<b>2. Sən soruşursan</b> · ${st.k - N + 1}/${N}`;
    $('#blScore').textContent = `✅ ${st.ok} · ❌ ${st.bad}`;
    const q = $('#frQ');
    if (st.finished) q.innerHTML = `<div class="bl-done">🏆 <b>Əla! Mit dem Fahrrad durch Berlin — hamısını dedin.</b><br>Düz: ${st.ok} · səhv: ${st.bad}</div>`;
    else if (teacherPhase()) {
      const p = stop();
      q.innerHTML = `<span class="fr-ic">🚲❓</span><div><small>Müəllim soruşur — proqrama bax</small><b>${esc(question(p, subj()))}</b><span class="fr-sj">${esc(sj.de)} → <b>${sj.verb}</b></span></div>`;
    } else q.innerHTML = `<span class="fr-ic">🙋</span><div><small>İndi sən soruş — proqramdan bir saat seç</small><b>Wo ${sj.verb} ${esc(sj.de)} um …?</b><span class="fr-sj">${esc(sj.de)} → <b>${sj.verb}</b></span></div>`;
    const box = $('#blTask');
    if (st.finished) box.innerHTML = '';
    else {
      const next = STOPS.find((x) => !st.asked.includes(x.t)) || STOPS[0];
      const [az, ex] = teacherPhase() ? ['Proqrama bax: o saatda qrup harada idi? Tam cümlə ilə cavab ver.', answerLine(stop(), subj())] : [`Müəllimdən soruş (${sj.de} ilə): proqramdakı saatlardan birini seç.`, question(next, subj())];
      box.innerHTML = `<div class="tm-t">🎤 <b>Sənin növbən:</b> ${esc(az)}</div><div class="tm-ex ${st.tries ? 'show' : ''}"><button type="button" id="blExBtn">💡 Nümunə</button><span>${esc(ex)}</span></div>`;
      $('#blExBtn').addEventListener('click', () => $('#blTask .tm-ex').classList.toggle('show'));
    }
    // kitabdakı proqram
    const answered = new Set(st.order.slice(0, Math.min(st.k, N)));
    $('#frProgram').innerHTML = `<div class="fr-info"><b>🚲 Info:</b> Mit dem Rad durch Berlin. Ab 24 €, März bis Oktober, Mo–Do 14 Uhr, Fr, Sa, So 10 Uhr und 14 Uhr.</div>
      ${STOPS.map((x, i) => `<div class="fr-row ${teacherPhase() && st.order[st.k] === i ? 'cur' : ''}"><span class="fr-n">${i + 1}</span><span class="fr-e">${x.e}</span><b>${hhmm(x.t)} Uhr:</b><span>${esc(x.what)} ${esc(x.pl)}</span><i>${answered.has(i) ? '✅' : ''}${st.asked.includes(x.t) ? '🙋' : ''}</i></div>`).join('')}`;
  }
  paint();
  const rb = $('#blRestart');
  if (rb)
    rb.addEventListener('click', () => {
      if (!confirm('Əvvəldən başlasın?')) return;
      store.set(KEY, null);
      ctx.teardown();
      renderFahrrad(ctx);
    });

  // ---------- gediş ----------
  const sayIt = (line) => {
    st.lastLine = line;
    return `say exactly in German: "${line}" Then end your turn and wait for the learner.`;
  };
  function finish() {
    st.finished = true;
    save();
    const done = store.get('done', {});
    done[d.id] = done[d.id] || Date.now();
    store.set('done', done);
    paint();
    fx.win();
    confetti($('#frQ'));
  }
  function judge(heard) {
    if (st.finished) return 'The lesson is finished. Say goodbye briefly in Azerbaijani.';
    const sj = subj();
    const tp = teacherPhase();
    const next = STOPS.find((x) => !st.asked.includes(x.t)) || STOPS[0];
    const ex = tp ? answerLine(stop(), sj) : question(next, sj);
    const sources = [String(heard || '').trim(), userUtter.trim()].filter(Boolean);
    let res = null;
    for (const t of sources) {
      const r = tp ? checkAnswer(t, stop(), sj) : checkQuestion(t, sj, st.asked);
      if (r.ok) {
        res = r;
        break;
      }
      if (!res) res = r;
    }
    res = res || { ok: false, az: 'Cavab ver.' };
    const said = sources[0] || '—';
    if (!res.ok) {
      st.tries++;
      st.bad++;
      fx.oops();
      if ((said.match(/[a-zäöüß]{2,}/gi) || []).length >= 2) saveMistake(cat, d, { wrong: said, correct: ex, explanation: res.az });
      addLine('mnote', `❌ ${res.az}`);
      save();
      paint();
      return `WRONG. Explain in ${expl} using exactly this content (naturally, no label or prefix): ${res.az} Then say the correct German sentence slowly: "${ex}" and ask the learner in ${expl} to say it again. Then end your turn.`;
    }
    st.ok++;
    st.tries = 0;
    fx.ding();
    addLine('okline', `✅ ${said}`);
    let before = '';
    if (!tp) {
      // şagird soruşdu → müəllim cavab verir
      st.asked.push(res.stop.t);
      before = answerLine(res.stop, sj);
    }
    st.k++;
    if (st.k >= 2 * N) {
      st.k = 2 * N - 1;
      st.lastLine = before;
      save();
      setTimeout(() => alive() && finish(), 1200);
      return `CORRECT. Say exactly in German: "${before}" Then say in ${expl}: "Əla! Bütün proqramı danışdıq — war və waren artıq bilirsən. Afərin!" Then end your turn.`;
    }
    save();
    paint();
    if (teacherPhase()) return `CORRECT. ${sayIt(`Richtig! ${question(stop(), subj())}`)}`;
    const who = SUBJ[subj()];
    if (st.k === N) {
      st.lastLine = '';
      return `CORRECT. Say in German: "Richtig! Super!" Then say in ${expl}: "İndi sən soruş — '${who.de}' ilə: Wo ${who.verb} ${who.de} um …? Proqramdan bir saat seç." Then end your turn and wait.`;
    }
    st.lastLine = before;
    return `CORRECT. Say exactly in German: "${before}" Then say in ${expl}: "İndi '${who.de}' ilə soruş." Then end your turn and wait.`;
  }
  const resumeTail = () => (teacherPhase() ? sayIt(question(stop(), subj())) : `say in ${expl}: "Sənin növbəndir — '${SUBJ[subj()].de}' ilə soruş." Then end your turn and wait.`);

  // ---------- səsli sessiya ----------
  let waitTimers = [];
  const stopWaiting = () => (waitTimers.forEach(clearTimeout), (waitTimers = []));
  let micOn = true;
  const idleStatus = () => (ptt ? 'Danışmaq üçün 🎙️ düyməsini basılı saxla' : micOn ? '🎧 Dinləyirəm… danış' : '🔇 Mikrofon bağlıdır');

  startBtn.addEventListener('click', async () => {
    if (st.finished) {
      store.set(KEY, null);
      ctx.teardown();
      renderFahrrad(ctx);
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
      holdBuffer: true, // basılı ikən səsi saxla — buraxanda hamısı birlikdə getsin
      systemText: fahrradPrompt(expl),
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
              session.sendText(`[App] Start the lesson. Say in ${expl}, ONCE and briefly: "Leon turistlərlə velosipedlə Berlini gəzdi. Proqrama bax. Mən soruşuram: 'Wo war die Gruppe um …?' — sən cavab ver: 'Um … war die Gruppe am …'. Diqqət: die Gruppe — war, die Touristen — waren. Sonra sən soruşacaqsan." Then ${sayIt(question(stop(), subj()))}`);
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
            startBtn.textContent = st.finished ? '🔄 Yenidən' : '🔄 Yenidən qoşul';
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
