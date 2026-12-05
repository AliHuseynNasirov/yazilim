// "Vier gewinnt" (Plateau 1, 6) — müəllim və şagird. app.js yalnız renderVier(ctx) çağırır.
//
// Şagird (🔴) növbəsində xana seçir → müəllim tapşırığı oxuyur → şagird səslə həll edir. Birinci cəhddə düzdürsə sikkə qoyulur;
// səhvdə müəllim izah edir, şagird düzgün təkrar edir, amma sikkə qoyulmur. Müəllimin (🔵) növbəsində müəllim xana seçir və
// cavab verir — bəzən SƏHV; şagird "Düzdür / Səhvdir" deyir. Müəllimin sikkəsi yalnız cavabı düz olanda qoyulur.
// 4 sikkə → , ↓ və ya ↘ — qalib. Düz/səhv qərarını TƏTBİQ verir.

import { LiveSession } from './live.js';
import { plausibleTranscript } from './checker.js';
import { correctionRules } from './prompt.js';
import { CELLS, COLS, winLine, teacherPick, norm } from './vier-core.js';
import { dlog, showLogOverlay } from './log.js';

const LANG = { az: 'Azerbaijani', tr: 'Turkish', de: 'very simple German' };

function vierPrompt(expl) {
  return `You are a friendly German teacher. The learner is an A1.1 beginner whose native language is Azerbaijani.
You play the board game "Vier gewinnt" with the learner: a 6×5 board of small German tasks. You and the learner take turns; whoever gets four coins in a row wins.

THE APP CONTROLS THE GAME. It decides whose turn it is, which field, what you say and whether an answer is correct. Messages starting with "[App]" come from the app — follow them silently and exactly.

YOUR JOB — strictly:
1. Say ONLY what the app tells you, exactly, slowly and clearly. On your own turn give exactly the answer the app gives you — even if it is wrong on purpose (the learner must find your mistakes). Never correct yourself unless the app says so.
2. After EVERY answer of the learner, call the function learner_said with heard = EXACTLY what the learner said, word by word, uncorrected. Then follow the function response exactly.
3. If the response says WRONG: explain in ${expl} using the content the app gives you (naturally, no label or prefix), say the correct German answer slowly, and ask the learner in ${expl} to say it again. Then end your turn and wait.
4. Keep everything short. Never answer questions that are not about this game.

${correctionRules(expl)}`;
}
const TOOLS = [
  {
    name: 'learner_said',
    description: "Send the learner's answer (or their judgement 'richtig/falsch') to the app. Call after EVERY utterance of the learner.",
    parameters: { type: 'OBJECT', properties: { heard: { type: 'STRING', description: 'Exactly what the learner said, word by word, uncorrected.' } }, required: ['heard'] },
  },
];

export function renderVier(ctx) {
  const { $app, d, cat, store, esc, header, fx, confetti, saveMistake, closeMessage, MODELS } = ctx;
  const s = ctx.settings();
  const ptt = s.mode === 'ptt';
  const expl = LANG[s.explainLang] || LANG.az;
  const KEY = `vier.${d.id}`;
  const fresh = () => {
    const first = Math.random() < 0.5 ? 'L' : 'T';
    return { v: 1, board: Array(30).fill(null), turn: first, first, phase: 'pick', cur: null, tries: 0, tWrong: false, stats: { ok: 0, bad: 0, judgeOk: 0, judgeBad: 0 }, winner: null, line: null, started: false };
  };
  const save = () => store.set(KEY, st);
  let st = store.get(KEY, null);
  if (!st || st.v !== 1 || !Array.isArray(st.board)) {
    st = fresh();
    save();
  }
  const cell = () => CELLS[st.cur];
  const coins = (w) => st.board.filter((x) => x === w).length;

  $app.innerHTML = `
    ${header(esc(d.title), `#/d/${d.id}`)}
    <main class="practice vg">
      <div class="vg-top"><span id="vgTurn"></span><span id="vgScore"></span></div>
      ${st.started && !st.winner ? '<div class="resume-bar vg-rb">↩️ Qaldığın yerdən davam <button type="button" id="vgRestart">🔄 Yeni oyun</button></div>' : ''}
      <div class="vg-mid" id="vgMid">
        <div class="vg-board" id="vgBoard"></div>
        <div class="vg-card" id="vgCard"></div>
        <div id="chat" class="chat vg-chat"><div class="sys">${s.apiKey ? 'Vier gewinnt! Növbə ilə xana seçirsiniz, tapşırığı həll edirsiniz. Düz cavab = sikkə. 4 sikkə → , ↓ və ya ↘ — qalib!' : '🔑 Əvvəlcə <a href="#/settings">Ayarlar</a>-da API açarını yaz.'}</div></div>
      </div>
      <div class="controls">
        <div class="status"><span id="status">Hazır</span><span><button id="logBtn" type="button" class="mini-btn" title="Jurnal">📋</button> <span id="timer"></span></span></div>
        <div class="meter"><span id="level"></span></div>
        <div class="buttons">
          <button class="btn primary big" id="startBtn" ${s.apiKey ? '' : 'disabled'}>${st.winner ? '🔄 Yeni oyun' : '▶️ Başla'}</button>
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
    const m = $('#vgMid');
    m.scrollTop = m.scrollHeight;
  };
  let session = null;
  let last = null;
  let userUtter = '';
  const live = () => session && session.ready;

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

  // ---------- ekran ----------
  function paint() {
    const myTurn = st.turn === 'L';
    $('#vgTurn').innerHTML = st.winner
      ? st.winner === 'L' ? '🏆 <b>Sən qalib gəldin!</b>' : st.winner === 'T' ? '🔵 Müəllim qalib gəldi' : '🤝 Heç-heçə'
      : myTurn ? '🔴 <b>Sənin növbən</b>' : '🔵 <b>Müəllimin növbəsi</b>';
    $('#vgScore').textContent = `🔴 ${coins('L')} · 🔵 ${coins('T')}`;
    const line = new Set(st.line || []);
    $('#vgBoard').innerHTML = CELLS.map((c, i) => {
      const who = st.board[i];
      const cls = ['vg-cell', who ? `has-${who}` : '', i === st.cur && !st.winner ? 'cur' : '', line.has(i) ? 'win' : '', !who && myTurn && st.phase === 'pick' && !st.winner ? 'pickable' : '', Math.floor(i / COLS) % 2 === i % 2 ? 'dark' : ''].join(' ');
      return `<button type="button" class="${cls}" data-i="${i}" ${who ? 'disabled' : ''}><small>${i + 1}</small><span>${esc(c.short)}</span>${who ? `<i class="vg-coin ${who}">${who === 'L' ? '🔴' : '🔵'}</i>` : ''}</button>`;
    }).join('');
    const box = $('#vgCard');
    if (st.winner) {
      box.innerHTML = `<div class="vg-done">${st.winner === 'L' ? '🏆 <b>Afərin! Dörd sikkə bir xətdə!</b>' : st.winner === 'T' ? '🔵 <b>Bu dəfə müəllim qalib gəldi.</b> Yenə oynayaq!' : '🤝 <b>Heç-heçə!</b>'}<br><small>Düz cavablar: ${st.stats.ok} · səhv: ${st.stats.bad} · müəllimi düz yoxladın: ${st.stats.judgeOk}/${st.stats.judgeOk + st.stats.judgeBad}</small></div>`;
      return;
    }
    if (st.cur == null) {
      box.innerHTML = myTurn ? `<div class="vg-hint">👆 ${live() ? 'Boş bir xana seç.' : 'Başla düyməsinə bas, sonra boş bir xana seç.'} <small>Birinci cəhddə düz cavab = 🔴 sikkə.</small></div>` : '<div class="vg-hint">🔵 Müəllim xana seçir…</div>';
      return;
    }
    const c = cell();
    if (st.turn === 'L') {
      box.innerHTML = `<div class="vg-task"><small>🔴 Sənin tapşırığın · xana ${st.cur + 1}</small><b>${esc(c.short)}</b><span>${esc(c.az)}</span>
        <div class="vg-ex ${st.tries ? 'show' : ''}"><button type="button" id="vgExBtn">💡 Nümunə</button><i>${esc(c.ex)}</i></div>
        ${st.tries ? '<small class="vg-note">Bu dəfə sikkə yoxdur — amma düzgün təkrar et.</small>' : ''}</div>`;
      $('#vgExBtn').addEventListener('click', () => $('#vgCard .vg-ex').classList.toggle('show'));
    } else {
      box.innerHTML = `<div class="vg-task t"><small>🔵 Müəllimin tapşırığı · xana ${st.cur + 1}</small><b>${esc(c.short)}</b>
        <span class="vg-tans">Müəllim: "${esc(st.tWrong ? c.bad : c.ex)}"</span>
        ${st.phase === 'judge' ? '<div class="vg-judge"><button type="button" class="btn" id="vgYes">✅ Düzdür</button><button type="button" class="btn" id="vgNo">❌ Səhvdir</button></div>' : ''}</div>`;
      if (st.phase === 'judge') {
        $('#vgYes').addEventListener('click', () => judgeTeacher(true));
        $('#vgNo').addEventListener('click', () => judgeTeacher(false));
      }
    }
  }
  paint();
  $('#vgBoard').addEventListener('click', (e) => {
    const b = e.target.closest('.vg-cell.pickable');
    if (!b || !live()) return;
    pick(+b.dataset.i);
  });
  const rb = $('#vgRestart');
  if (rb)
    rb.addEventListener('click', () => {
      if (!confirm('Yeni oyun başlasın?')) return;
      store.set(KEY, null);
      ctx.teardown();
      renderVier(ctx);
    });

  // ---------- gediş ----------
  function pick(i) {
    st.cur = i;
    st.phase = 'answer';
    st.tries = 0;
    save();
    paint();
    session.sendText(`[App] The learner chose field ${i + 1}. Read the task aloud in German, slowly: "${CELLS[i].read}" Then say in ${expl}, briefly: "${CELLS[i].az}" Then end your turn and wait for the answer.`);
  }
  function teacherTurn(prefix = '') {
    const i = teacherPick(st.board);
    if (i < 0) return endGame(null, prefix);
    st.turn = 'T';
    st.cur = i;
    st.phase = 'judge';
    st.tWrong = Math.random() < 0.3;
    save();
    paint();
    const c = CELLS[i];
    return `${prefix}Now it is YOUR turn. Say in German: "Ich nehme Feld ${i + 1}: ${c.read}" Then answer the task exactly like this, in German: "${st.tWrong ? c.bad : c.ex}" Then ask in ${expl}: "Düzdür, yoxsa səhv?" Then end your turn and wait.`;
  }
  function learnerTurn(prefix = '') {
    st.turn = 'L';
    st.cur = null;
    st.phase = 'pick';
    save();
    paint();
    return `${prefix}Say in ${expl}: "İndi sənin növbəndir — boş bir xana seç." Then end your turn and wait.`;
  }
  function endGame(winner, prefix = '') {
    st.winner = winner || 'draw';
    st.line = winner ? winLine(st.board, winner) : null;
    st.cur = null;
    st.phase = 'over';
    save();
    const done = store.get('done', {});
    done[d.id] = done[d.id] || Date.now();
    store.set('done', done);
    paint();
    if (winner === 'L') {
      fx.win();
      confetti($('#vgBoard'));
    }
    const msg = winner === 'L' ? 'Afərin! Dörd sikkə bir xətdə — sən qalib gəldin!' : winner === 'T' ? 'Bu dəfə mən qalib gəldim. Yenə oynayaq!' : 'Heç-heçə! Lövhə doldu.';
    return `${prefix}Say in German: "${winner === 'L' ? 'Vier gewinnt — du hast gewonnen!' : winner === 'T' ? 'Vier gewinnt — ich habe gewonnen!' : 'Unentschieden!'}" Then say in ${expl}: "${msg}" Then end your turn.`;
  }
  // şagirdin tapşırığa cavabı
  function judgeAnswer(heard) {
    const c = cell();
    const sources = [String(heard || '').trim(), userUtter.trim()].filter(Boolean);
    let res = null;
    for (const t of sources) {
      const r = c.check(t);
      if (r.ok) {
        res = r;
        break;
      }
      if (!res) res = r;
    }
    res = res || { ok: false, az: c.az };
    const said = sources[0] || '—';
    if (!res.ok) {
      st.tries++;
      st.stats.bad++;
      fx.oops();
      if ((said.match(/[a-zäöüß]{2,}/gi) || []).length >= 2) saveMistake(cat, d, { wrong: said, correct: c.ex, explanation: res.az });
      addLine('mnote', `❌ ${res.az}`);
      save();
      paint();
      return `WRONG. Explain in ${expl} using exactly this content (naturally, no label or prefix): ${res.az} Then say the correct German answer slowly: "${c.ex}" and ask the learner in ${expl} to say it again (no coin this time). Then end your turn. Stay at this task.`;
    }
    fx.ding();
    addLine('okline', `✅ ${said}`);
    let prefix;
    if (!st.tries) {
      st.stats.ok++;
      st.board[st.cur] = 'L';
      prefix = 'CORRECT. Say in German: "Richtig! Dein Punkt." ';
    } else prefix = `CORRECT. Say in ${expl}: "İndi düzdür, amma birinci cəhd səhv idi — bu xana boş qalır." `;
    if (winLine(st.board, 'L')) return endGame('L', prefix);
    if (st.board.every(Boolean)) return endGame(null, prefix);
    return teacherTurn(prefix);
  }
  // şagird müəllimin cavabını yoxlayır
  // viaTool: səslə deyilibsə — növbəti göstəriş funksiya cavabı kimi qayıdır; düymədə ayrıca göndərilir
  function judgeTeacher(saysRight, viaTool = false) {
    if (st.turn !== 'T' || st.phase !== 'judge') return '';
    const c = cell();
    const right = !st.tWrong;
    const good = saysRight === right;
    if (good) st.stats.judgeOk++;
    else st.stats.judgeBad++;
    (good ? fx.ding : fx.oops).call(fx);
    addLine(good ? 'okline' : 'mnote', `${good ? '✅' : '❌'} ${saysRight ? 'Düzdür' : 'Səhvdir'} — ${right ? 'müəllimin cavabı düz idi' : `müəllim səhv etdi: ${c.badAz}`}`);
    if (right) st.board[st.cur] = 'T';
    const text = right
      ? good ? `Say in ${expl}: "Bəli, düzdür." ` : `Say in ${expl}: "Əslində cavabım düz idi: ${c.ex}" `
      : good ? `Say in ${expl}: "Afərin, səhvimi tapdın! ${c.badAz} Düzgün belədir:" Then say in German: "${c.ex}" Then say in ${expl}: "Mənim sikkəm yoxdur." ` : `Say in ${expl}: "Diqqət — mən səhv etdim! ${c.badAz} Düzgün belədir:" Then say in German: "${c.ex}" Then say in ${expl}: "Ona görə mənim sikkəm yoxdur." `;
    let out;
    if (right && winLine(st.board, 'T')) out = endGame('T', text);
    else if (st.board.every(Boolean)) out = endGame(null, text);
    else out = learnerTurn(text);
    if (!viaTool && live()) session.sendText(`[App] ${out}`);
    return out;
  }
  function judge(heard) {
    if (st.winner) return 'The game is finished. Say goodbye briefly in Azerbaijani.';
    if (st.turn === 'T' && st.phase === 'judge') {
      const raw = String(heard || userUtter).toLowerCase();
      const n = norm(raw);
      const no = /\b(falsch|nein)\b|nicht richtig|stimmt nicht/.test(n) || /səhv|sehv/.test(raw);
      const yes = !no && (/\b(richtig|stimmt|korrekt|ja|genau)\b/.test(n) || /düz|duz/.test(raw));
      if (!yes && !no) return `Say in ${expl}: "Düzdür, yoxsa səhv? 'Richtig' və ya 'Falsch' de, ya da düyməyə bas." Then end your turn and wait.`;
      return judgeTeacher(yes, true);
    }
    if (st.turn === 'L' && st.phase === 'answer') return judgeAnswer(heard);
    if (st.turn === 'L' && st.phase === 'pick') return `Say in ${expl}: "Əvvəlcə lövhədə boş bir xana seç." Then end your turn and wait.`;
    return 'Wait.';
  }

  // ---------- səsli sessiya ----------
  let waitTimers = [];
  const stopWaiting = () => (waitTimers.forEach(clearTimeout), (waitTimers = []));
  let micOn = true;
  const idleStatus = () => (ptt ? 'Danışmaq üçün 🎙️ düyməsini basılı saxla' : micOn ? '🎧 Dinləyirəm… danış' : '🔇 Mikrofon bağlıdır');
  function resumeText() {
    if (st.turn === 'L' && st.phase === 'answer') return `Read the task again in German, slowly: "${cell().read}" Then end your turn and wait.`;
    if (st.turn === 'T' && st.phase === 'judge') return `Say again in German: "Feld ${st.cur + 1}: ${cell().read}" and your answer exactly: "${st.tWrong ? cell().bad : cell().ex}" Then ask in ${expl}: "Düzdür, yoxsa səhv?" Then end your turn and wait.`;
    if (st.turn === 'T') return teacherTurn('');
    return `Say in ${expl}: "Sənin növbəndir — boş bir xana seç." Then end your turn and wait.`;
  }

  startBtn.addEventListener('click', async () => {
    if (st.winner) {
      store.set(KEY, null);
      ctx.teardown();
      renderVier(ctx);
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
      systemText: vierPrompt(expl),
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
              session.sendText(`[App] The connection was restarted. Same game. Do NOT greet. Say in ${expl}: "Davam edirik." Then ${resumeText()}`);
              break;
            }
            if (data && data.model) sys(`🤖 Model: ${data.model}`);
            const r = $('.vg-rb');
            if (r) r.remove();
            started = Date.now();
            startBtn.hidden = true;
            micBtn.hidden = endBtn.hidden = textForm.hidden = false;
            setStatus(idleStatus());
            if (st.started) session.sendText(`[App] The learner continues the game. Do NOT explain again. Say in ${expl}: "Xoş gəldin! Davam edirik." Then ${resumeText()}`);
            else {
              st.started = true;
              save();
              const who = st.first === 'L' ? 'Sən başlayırsan — boş bir xana seç.' : 'Mən başlayıram.';
              const intro = `[App] Start the game. Say in ${expl}, ONCE and briefly: "Vier gewinnt! Növbə ilə xana seçirik və tapşırığı həll edirik. Düz cavab — sikkə. Dörd sikkə bir xətdə — qalib! Mənim cavablarımı yoxla: bəzən səhv edirəm. ${who}" Then `;
              session.sendText(st.first === 'T' ? intro + teacherTurn('') : `${intro}end your turn and wait.`);
            }
            paint();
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
            startBtn.textContent = st.winner ? '🔄 Yeni oyun' : '🔄 Yenidən qoşul';
            if (session) session.cleanup();
            paint();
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

  endBtn.addEventListener('click', () => session && session.sendText('[App] The learner wants to stop. Say goodbye briefly in Azerbaijani; the game is saved.'));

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
    const r = judge(t);
    if (r) session.sendText(`[App] The learner TYPED: "${t}". The app already checked it: ${r}`);
    inp.value = '';
  });
}
