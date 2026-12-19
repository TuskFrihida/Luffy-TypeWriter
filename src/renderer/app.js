'use strict';
/**
 * Renderer: all UI behaviour. It never touches files; every change goes through window.pip (preload).
 * State of the plan lives in the main process, we only ever render the `plan` view it returns.
 */
(() => {
  const pip = window.pip;
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const S = {
    phase: 'boot', // boot | setup | idle | plan
    plan: null,
    mode: 'focus',
    sound: true,
    configured: false,
    modal: null,
    busy: false,
    advanceT: 0,
    reactT: 0,
    celebrating: false,
    platform: 'win32',
    voice: { lang: 'auto', model: 'base' },
    tourDone: true,
  };

  const D = {
    body: document.body, device: $('#device'), tagline: $('#tagline'),
    idle: $('#idle'), paper: $('#paper'), pbody: $('#paper-body'), ptitle: $('#paper-title'), fill: $('#bar-fill'),
    editor: $('#editor'), editorBox: $('#editor-box'), planError: $('#plan-error'), bubble: $('#bubble'),
    count: $('#count'), countN: $('#count-n'), keyAdd: $('#key-add'), keyView: $('#key-view'), keySound: $('#key-sound'),
    addRow: $('#add-row'), addInput: $('#add-input'), addNote: $('#add-note'),
    banner: $('#banner'), bannerText: $('#banner-text'), bannerAct: $('#banner-act'),
    setup: $('#setup'), modal: $('#modal'), mTitle: $('#modal-title'), mText: $('#modal-text'), mNote: $('#modal-note'), mErr: $('#modal-error'), mActs: $('#modal-actions'),
    celebrate: $('#celebrate'), confetti: $('#confetti'), noteWrap: $('#note-wrap'),
    voiceBar: $('#voice-bar'), voiceText: $('#voice-text'), voiceMeter: $('#voice-meter'),
    tour: $('#tour'),
  };

  /* ================================================================ mascots */
  const mini = $('#mascot-mini');
  let userMascot = ''; // URL of the user's own picture, '' = built-in character
  /** The built-in character, or the user's picture. Both carry data-mood, so CSS animates either one. */
  const mascotHTML = (mood, frame = 'full') => (userMascot
    ? `<div class="mascot custom" data-mood="${mood}" data-frame="${frame}" aria-hidden="true"><img src="${esc(userMascot)}" alt="" draggable="false"></div>`
    : mascotSVG(mood, frame));
  function setMascot(url) {
    userMascot = url || '';
    mini.innerHTML = mascotHTML('idle', 'bust');
    $('#mascot-idle').innerHTML = mascotHTML('idle');
    $('#mascot-cheer').innerHTML = mascotHTML('cheer');
    $('#mascot-reset').hidden = !userMascot;
  }
  setMascot('');
  const miniSvg = () => $('.mascot', mini);

  const REACTIONS = ['Nice!', 'Boom!', 'One down!', 'Yatta!', 'Keep going!', 'Smooth!', 'Got it!', 'Woo!'];
  const OOPS = ['Back on the list!', 'Oops, undone', 'Not yet, then!'];
  const PHRASES = [
    "Let's do this!", "I'm ready to get productive!", 'One task at a time!', 'Never give up!', 'A little progress is still progress!',
    "Let's get this done!", 'Set sail on your goals!', 'Small steps, big adventure!', 'Today feels like a good day!', 'Write it down, then go get it!',
    'Plans are just treasure maps!', 'You steer, I cheer!', 'Focus first, snacks later!', 'Adventure starts with a checkbox!',
  ];

  /** Little reaction from the header mascot: mood change + squash-and-stretch + a word in the tagline. */
  function react(mood, text) {
    const svg = miniSvg();
    clearTimeout(S.reactT);
    svg.dataset.mood = mood;
    svg.classList.remove('hop'); void svg.getBoundingClientRect(); svg.classList.add('hop');
    D.tagline.textContent = text;
    D.tagline.classList.remove('react'); void D.tagline.offsetWidth; D.tagline.classList.add('react');
    S.reactT = setTimeout(() => {
      svg.dataset.mood = 'idle'; svg.classList.remove('hop');
      D.tagline.classList.remove('react'); D.tagline.textContent = 'TYPEWRITER';
    }, 1200);
  }

  /* ================================================================ small UI helpers */
  function setPhase(p) {
    S.phase = p;
    D.body.dataset.phase = p;
    D.idle.hidden = p !== 'idle';
    if (p !== 'plan') { D.paper.hidden = true; D.paper.classList.remove('paper-in', 'paper-out'); }
    else D.paper.hidden = false;
    updateKeys();
  }

  function banner(msg, kind = 'info', action = null, ttl = kind === 'info' ? 7000 : 0) {
    clearTimeout(banner.t);
    D.bannerText.textContent = msg;
    D.banner.className = kind === 'error' ? 'error' : '';
    D.banner.hidden = false;
    if (action) { D.bannerAct.textContent = action.label; D.bannerAct.onclick = action.run; D.bannerAct.hidden = false; } else D.bannerAct.hidden = true;
    if (ttl) banner.t = setTimeout(() => { D.banner.hidden = true; }, ttl);
  }
  $('#banner-x').onclick = () => { D.banner.hidden = true; };

  /** After any plan operation: be honest if the vault write failed. */
  function reportSave(r) {
    if (r.saved === false) {
      banner(`Not saved to Obsidian: ${r.saveError || 'unknown problem'}. Your change is kept here and will be saved when I can reach the vault.`, 'error', { label: 'RETRY', run: retrySave });
      Sfx.error();
    } else if (!D.banner.hidden && D.banner.classList.contains('error')) {
      D.banner.hidden = true;
    }
  }
  async function retrySave() {
    const r = await pip.retrySave();
    if (!r.ok) return banner(r.message, 'error', { label: 'RETRY', run: retrySave });
    if (r.plan) S.plan = r.plan;
    if (r.saved === false) reportSave(r); else { D.banner.hidden = true; banner('Saved to Obsidian.', 'info', null, 3000); }
  }

  function updateKeys() {
    const hasPlan = S.phase === 'plan';
    const locked = S.phase === 'setup' || S.phase === 'boot';
    D.keyAdd.disabled = locked;
    D.keyView.disabled = !hasPlan;
    D.keyView.innerHTML = S.mode === 'list' ? '&#9679;' : '&#8801;';
    D.keyView.title = D.keyView.ariaLabel = S.mode === 'list' ? 'Back to focus mode' : 'Show full list';
    D.keySound.innerHTML = S.sound ? '&#9834;' : '&#10005;';
    D.keySound.classList.toggle('muted', !S.sound);
    D.keySound.title = D.keySound.ariaLabel = S.sound ? 'Mute sound' : 'Unmute sound';
    const done = hasPlan ? S.plan.done : 0; const total = hasPlan ? S.plan.total : 0;
    const txt = `${done}/${total}`;
    if (D.countN.textContent !== txt) { D.countN.textContent = txt; D.count.classList.remove('bump'); void D.count.offsetWidth; D.count.classList.add('bump'); }
    D.fill.style.width = total ? `${Math.round((done / total) * 100)}%` : '0%';
    D.fill.parentElement.setAttribute('aria-valuenow', total ? Math.round((done / total) * 100) : 0);
  }

  /* ================================================================ idle */
  function showIdle() {
    S.plan = null; S.mode = 'focus'; D.body.dataset.mode = 'focus';
    clearTimeout(S.advanceT);
    D.addRow.hidden = true;
    setPhase('idle');
    D.planError.hidden = true;
  }

  let phraseI = Math.floor(Math.random() * PHRASES.length);
  setInterval(() => {
    // rotate phrases only while idle, and never while you're typing
    if (S.phase !== 'idle' || document.hidden || document.activeElement === D.editor || S.modal) return;
    phraseI = (phraseI + 1 + Math.floor(Math.random() * 3)) % PHRASES.length;
    D.bubble.textContent = PHRASES[phraseI];
    D.bubble.classList.remove('swap'); void D.bubble.offsetWidth; D.bubble.classList.add('swap');
  }, 7500);

  const ERR_HINT = {
    empty: 'Write or paste a plan first.',
    'no-title': 'Start with a title line, like  # Today\'s Plan',
    'no-tasks': 'Add at least one task, like  - [ ] Do the thing',
    'too-big': 'That file is too big for a plan.',
  };
  function planProblem(msg, hint) {
    D.planError.innerHTML = `${esc(msg)}${hint ? `<br><span class="hint-ink">${esc(hint)}</span>` : ''}`;
    D.planError.hidden = false;
    for (const t of [D.editorBox, D.planError]) { t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); }
    Sfx.error();
  }

  async function submitPlan(kind, text, name) {
    if (S.busy) return;
    if (S.phase !== 'idle') return banner('Finish or put away the current plan first (Ctrl+C).', 'info');
    S.busy = true;
    try {
      const r = kind === 'import' ? await pip.importPlan(name, text) : await pip.createPlan(text);
      if (!r.ok) {
        if (r.code === 'INVALID_PLAN') planProblem("Couldn't read this plan :(", ERR_HINT[r.reason] || '');
        else if (r.code === 'NO_VAULT') openSetup();
        else planProblem(r.message || "Couldn't save the plan.");
        return;
      }
      D.planError.hidden = true;
      D.editor.value = '';
      showPlan(r.plan, { animate: true });
      reportSave(r);
    } finally { S.busy = false; }
  }

  $('#btn-load').onclick = () => submitPlan('write', D.editor.value);
  $('#btn-import').onclick = () => $('#file').click();
  $('#file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) await importFile(f); };
  async function importFile(f) {
    if (!/\.(md|markdown|txt)$/i.test(f.name)) return planProblem("Couldn't read this plan :(", 'Drop a Markdown (.md) file.');
    if (f.size > 1024 * 1024) return planProblem("Couldn't read this plan :(", ERR_HINT['too-big']);
    let text;
    try { text = await f.text(); } catch { return planProblem("Couldn't read that file."); }
    await submitPlan('import', text, f.name); // copy is made by the main process; the original is never touched
  }
  D.editor.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submitPlan('write', D.editor.value); } });

  // Ctrl+V anywhere on the idle screen drops the clipboard into the editor
  document.addEventListener('paste', (e) => {
    if (S.phase !== 'idle' || S.modal || e.target === D.editor || isEditable(e.target)) return;
    const t = e.clipboardData && e.clipboardData.getData('text/plain');
    if (!t) return;
    e.preventDefault();
    D.editor.value += (D.editor.value && !D.editor.value.endsWith('\n') ? '\n' : '') + t;
    D.editor.focus();
  });

  // drag & drop a .md file anywhere on the widget
  let dragDepth = 0;
  document.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; D.body.classList.add('dragging'); });
  document.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) D.body.classList.remove('dragging'); });
  document.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  document.addEventListener('drop', async (e) => {
    e.preventDefault(); dragDepth = 0; D.body.classList.remove('dragging');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    if (S.phase === 'idle') await importFile(f);
    else banner('Finish or put away the current plan first (Ctrl+C).', 'info');
  });

  /* ================================================================ plan view */
  function showPlan(plan, { animate = false } = {}) {
    S.plan = plan; S.mode = 'focus'; D.body.dataset.mode = 'focus';
    clearTimeout(S.advanceT);
    setPhase('plan');
    D.ptitle.textContent = plan.title;
    renderBody();
    if (animate) {
      D.paper.classList.remove('paper-in'); void D.paper.offsetWidth; D.paper.classList.add('paper-in');
      Sfx.print();
      react('cheer', 'Let\'s go!');
    }
    for (const w of plan.warnings || []) banner(w, 'info', null, 9000);
    updateKeys();
  }

  /** Consecutive tasks that share a section heading form one group. */
  function groups(plan) {
    const out = [];
    for (const t of plan.tasks) {
      const g = out[out.length - 1];
      if (g && g.name === t.section) g.tasks.push(t); else out.push({ name: t.section, tasks: [t] });
    }
    return out;
  }
  const groupOf = (plan, i) => groups(plan).find((g) => g.tasks.some((t) => t.i === i));
  const groupComplete = (g) => g.tasks.every((t) => t.done);
  const secTitle = (n) => n || 'To do';

  function taskRow(t) {
    const row = el('div', `task${t.done ? ' done' : ''}`);
    row.setAttribute('role', 'checkbox'); row.setAttribute('aria-checked', String(t.done)); row.tabIndex = 0; row.dataset.i = t.i;
    row.innerHTML = `<span class="box"><svg viewBox="0 0 24 24"><path class="tick" d="M5 12.5 L10 17.5 L19 6.5"/></svg></span><span class="label"><span class="txt">${esc(t.text)}</span></span>`;
    row.addEventListener('click', () => onToggle(t.i, row));
    row.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onToggle(t.i, row); } });
    return row;
  }
  function secHeader(name, complete, slam = false) {
    const h = el('div', 'sec', `<span class="name">${esc(secTitle(name))}</span>`);
    if (complete) h.appendChild(el('span', `stamp${slam ? ' slam' : ''}`, 'done!'));
    return h;
  }

  function renderBody({ enter = false } = {}) {
    clearTimeout(S.advanceT);
    D.pbody.innerHTML = '';
    D.ptitle.textContent = S.plan.title;
    if (S.mode === 'list') renderList(); else renderFocus(enter);
    updateKeys();
  }

  function renderFocus(enter) {
    const p = S.plan;
    const next = p.tasks.find((t) => !t.done);
    const wrap = el('div', `focus${enter ? ' enter' : ''}`);
    if (!next) {
      wrap.className = 'focus wrapup';
      wrap.innerHTML = `<div class="big">ALL DONE!</div><p>${p.total} of ${p.total} tasks complete.</p>`;
      const row = el('div', 'row');
      const wrapBtn = el('button', 'btn primary', 'WRAP UP');
      wrapBtn.onclick = () => openModal('complete');
      const listBtn = el('button', 'btn', 'VIEW LIST');
      listBtn.onclick = () => setMode('list');
      row.append(wrapBtn, listBtn); wrap.appendChild(row);
    } else {
      wrap.appendChild(secHeader(next.section, false));
      wrap.appendChild(taskRow(next));
      const left = p.tasks.filter((t) => !t.done).length - 1;
      wrap.appendChild(el('div', 'more', left > 0 ? `${left} more after this one` : 'last one!'));
    }
    D.pbody.appendChild(wrap);
  }

  function renderList(keepScroll = 0) {
    const scroll = el('div', 'list-scroll');
    for (const g of groups(S.plan)) {
      scroll.appendChild(secHeader(g.name, groupComplete(g) && !!g.name));
      for (const t of g.tasks) scroll.appendChild(taskRow(t));
    }
    D.pbody.appendChild(scroll);
    scroll.scrollTop = keepScroll;
  }

  async function setMode(m) {
    if (S.phase !== 'plan' || S.mode === m) return;
    clearTimeout(S.advanceT);
    S.mode = m; D.body.dataset.mode = m;
    await pip.setMode(m); // resize first so the list lays out at its final height
    renderBody(); // no paper-in animation here: switching modes must not replay the load
    Sfx.pop();
  }

  /* ================================================================ toggling */
  async function onToggle(i, rowEl) {
    if (S.busy || S.celebrating || S.modal) return;
    S.busy = true;
    let r;
    try {
      const was = S.plan.tasks[i].done;
      r = await pip.toggle(i); // persisted before we animate anything
      if (!r.ok) { banner(r.message || 'Could not update that task.', 'error'); Sfx.error(); return; }
      clearTimeout(S.advanceT);
      S.plan = r.plan;
      reportSave(r);
      updateKeys();
      if (!was) onChecked(i, rowEl, r); else onUnchecked(i, rowEl);
    } finally { S.busy = false; }
  }

  function onChecked(i, row, r) {
    const t = S.plan.tasks[i];
    row.classList.add('done', 'just'); row.setAttribute('aria-checked', 'true');
    Fx.burst(row, { size: S.mode === 'focus' ? 96 : 72 });
    Fx.streaks(row);
    Sfx.check();
    react('cheer', REACTIONS[Math.floor(Math.random() * REACTIONS.length)]);
    setTimeout(() => row.classList.remove('just'), 600);

    // section complete? reveal the tilted "done!" stamp
    const g = groupOf(S.plan, i);
    if (g && g.name && groupComplete(g) && !r.justCompleted) {
      const head = S.mode === 'list' ? findSecHeader(g) : $('.sec', D.pbody);
      if (head && !$('.stamp', head)) {
        head.appendChild(el('span', 'stamp slam', 'done!'));
        setTimeout(Sfx.stamp, 220);
      }
    }
    if (r.justCompleted) { setTimeout(celebrate, 500); return; }
    if (S.mode === 'focus') S.advanceT = setTimeout(advanceFocus, 750);
  }

  function onUnchecked(i, row) {
    row.classList.remove('done', 'just'); row.setAttribute('aria-checked', 'false');
    Sfx.uncheck();
    react('oops', OOPS[Math.floor(Math.random() * OOPS.length)]);
    if (S.mode === 'list') {
      // a section that is no longer complete loses its stamp
      for (const h of D.pbody.querySelectorAll('.sec')) {
        const g = groups(S.plan).find((x) => secTitle(x.name) === $('.name', h).textContent && x.tasks.some((t) => t.i === i));
        if (g && !groupComplete(g)) $('.stamp', h)?.remove();
      }
    } else renderBody({ enter: true }); // restored-complete view -> shows the first incomplete task again
  }

  /** list mode: the header element for a group (matched by its position among headers) */
  function findSecHeader(g) {
    const gs = groups(S.plan);
    return D.pbody.querySelectorAll('.sec')[gs.indexOf(g)];
  }

  function advanceFocus() {
    if (S.mode !== 'focus' || S.phase !== 'plan') return;
    const card = $('.focus', D.pbody);
    if (!card) return;
    card.classList.add('leave');
    S.advanceT = setTimeout(() => { if (S.mode === 'focus' && S.phase === 'plan') renderBody({ enter: true }); }, 240);
  }

  /* ================================================================ add task */
  function toggleAdd(force) {
    if (S.phase === 'idle') { D.editor.focus(); return; }
    if (S.phase !== 'plan') return;
    const show = force != null ? force : D.addRow.hidden;
    D.addRow.hidden = !show;
    D.addNote.textContent = ''; D.addNote.className = '';
    if (show) { D.addInput.value = ''; D.addInput.focus(); Sfx.pop(); }
  }
  D.keyAdd.onclick = () => toggleAdd();
  $('#add-row').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = D.addInput.value.trim();
    if (!text || S.busy) return;
    S.busy = true;
    try {
      const r = await pip.addTask(text);
      if (!r.ok) { D.addNote.textContent = r.message || 'Could not add that task.'; D.addNote.className = 'err'; Sfx.error(); return; }
      S.plan = r.plan; reportSave(r);
      D.addInput.value = '';
      D.addNote.className = ''; D.addNote.textContent = 'Added!';
      Sfx.pop();
      const keep = $('.list-scroll', D.pbody)?.scrollTop || 0;
      clearTimeout(S.advanceT);
      D.pbody.innerHTML = '';
      if (S.mode === 'list') renderList(keep); else renderFocus(false);
      updateKeys();
      if (S.mode === 'list' && r.newIndex >= 0) {
        const row = D.pbody.querySelector(`.task[data-i="${r.newIndex}"]`);
        if (row) { row.scrollIntoView({ block: 'nearest' }); row.classList.add('flash'); }
      }
    } finally { S.busy = false; }
  });
  D.addInput.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); toggleAdd(false); } });

  /* ================================================================ celebration */
  function celebrate() {
    if (S.celebrating || S.phase !== 'plan') return;
    S.celebrating = true;
    D.celebrate.hidden = false; D.celebrate.className = '';
    D.celebrate.getAnimations?.().forEach((a) => a.cancel());
    // re-trigger the CSS entrance animations
    for (const n of D.celebrate.querySelectorAll('.rays, .cheer-mascot, #alldone')) { n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; }
    D.device.classList.remove('thud'); void D.device.offsetWidth; D.device.classList.add('thud');
    Sfx.fanfare();
    Fx.confetti(D.confetti, 3200);
    react('cheer', 'ALL DONE!');
    setTimeout(() => {
      D.celebrate.classList.add('fade');
      openModal('complete');
      setTimeout(() => { D.celebrate.hidden = true; S.celebrating = false; D.device.classList.remove('thud'); }, 380);
    }, 1600);
  }

  /* ================================================================ modals */
  let lastFocus = null;
  function openModal(kind) {
    if (S.modal) return;
    S.modal = kind; lastFocus = document.activeElement;
    D.mErr.hidden = true; D.noteWrap.hidden = true; D.mActs.innerHTML = '';
    const btn = (label, cls, fn) => { const b = el('button', `btn ${cls || ''}`, label); b.onclick = fn; D.mActs.appendChild(b); return b; };
    if (kind === 'complete') {
      D.mTitle.textContent = '✓ PLAN COMPLETE!';
      D.mText.textContent = 'What did you accomplish today?';
      D.noteWrap.hidden = false; D.mNote.value = '';
      btn('SAVE + NEW PLAN', 'primary', () => finish(true));
      btn('SKIP', '', () => finish(false));
      setTimeout(() => D.mNote.focus(), 50);
    } else if (kind === 'abort') {
      D.mTitle.textContent = '✕ ABORT PLAN?';
      D.mText.textContent = 'Do you want to log your progress or discard this plan?';
      const b = btn('LOG IT', 'primary', () => abort('log'));
      btn('DISCARD', '', () => abort('discard'));
      btn('CANCEL', '', closeModal);
      setTimeout(() => b.focus(), 50);
    }
    D.modal.hidden = false;
    Sfx.pop();
  }
  function closeModal() {
    S.modal = null; D.modal.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function modalBusy(on) { for (const b of D.mActs.querySelectorAll('button')) b.disabled = on; }

  async function finish(withNote) {
    modalBusy(true);
    const r = await pip.finish(withNote ? D.mNote.value : '');
    if (!r.ok) { modalBusy(false); D.mErr.textContent = `${r.message} Nothing was lost; try again.`; D.mErr.hidden = false; Sfx.error(); return; }
    closeModal();
    await putAway();
  }
  async function abort(how) {
    modalBusy(true);
    const r = await pip.abort(how);
    if (!r.ok) { modalBusy(false); D.mErr.textContent = `${r.message} Nothing was changed.`; D.mErr.hidden = false; Sfx.error(); return; }
    closeModal();
    await putAway();
  }

  /** Paper slides away, idle Luffy-style scene returns, widget back to focused size, counters reset. */
  async function putAway() {
    clearTimeout(S.advanceT);
    D.addRow.hidden = true;
    D.paper.classList.remove('paper-in'); void D.paper.offsetWidth; D.paper.classList.add('paper-out');
    D.fill.style.width = '0%';
    await wait(420);
    D.celebrate.hidden = true; S.celebrating = false;
    Fx.stopConfetti(D.confetti);
    showIdle();
    D.countN.textContent = '0/0';
    D.bubble.textContent = 'Fresh page, fresh adventure!';
    updateKeys();
  }

  /* ================================================================ setup / settings */
  const SU = { lang: $('#voice-lang'), model: $('#voice-model'), path: $('#vault-path'), folder: $('#vault-folder'), err: $('#setup-error'), cancel: $('#setup-cancel'), where: $('#setup-where'), chips: $('#detected'), open: $('#setup-open') };
  let setupBackPhase = null;
  const cfg = { vaultPath: '', folder: 'Luffy-TypeWriter', detected: [], vaultLabel: '' };

  function openSetup({ error = '', canCancel = S.configured } = {}) {
    setupBackPhase = S.phase === 'setup' ? setupBackPhase : S.phase;
    SU.path.value = cfg.vaultPath || '';
    SU.folder.value = cfg.folder || 'Luffy-TypeWriter';
    SU.lang.value = S.voice.lang; SU.model.value = S.voice.model;
    SU.err.hidden = !error; SU.err.textContent = error;
    SU.cancel.hidden = !canCancel;
    SU.open.hidden = !S.configured;
    SU.where.hidden = !cfg.vaultLabel; SU.where.textContent = cfg.vaultLabel ? `Saving to: ${cfg.vaultLabel}` : '';
    SU.chips.innerHTML = '';
    for (const p of cfg.detected || []) {
      const c = el('button', 'chip', esc(p)); c.type = 'button';
      c.onclick = () => { SU.path.value = p; SU.folder.focus(); };
      SU.chips.appendChild(c);
    }
    D.setup.hidden = false;
    D.body.dataset.phase = 'setup';
    S.setupOpen = true;
    setTimeout(() => SU.path.focus(), 30);
  }
  function closeSetup() { D.setup.hidden = true; S.setupOpen = false; D.body.dataset.phase = S.phase; }

  $('#btn-browse').onclick = async () => { const r = await pip.browseVault(); if (r.ok && r.path) SU.path.value = r.path; };
  SU.cancel.onclick = closeSetup;
  SU.open.onclick = () => pip.openFolder();
  $('#btn-settings').onclick = () => {
    if (S.phase === 'plan') return banner('Finish or put away the current plan before changing the vault.', 'info');
    openSetup({ canCancel: S.configured });
  };
  for (const sel of [SU.lang, SU.model]) {
    sel.onchange = async () => { const r = await pip.setVoice({ lang: SU.lang.value, model: SU.model.value }); if (r.ok) S.voice = r.voice; };
  }
  const mascotAction = (fn) => async () => {
    SU.err.hidden = true;
    const r = await fn();
    if (!r.ok) { SU.err.textContent = r.message; SU.err.hidden = false; Sfx.error(); return; }
    if (!r.canceled) { setMascot(r.mascot); Sfx.pop(); }
  };
  $('#mascot-choose').onclick = mascotAction(() => pip.chooseMascot());
  $('#mascot-reset').onclick = mascotAction(() => pip.resetMascot());
  $('#setup-save').onclick = saveSetup;
  for (const i of [SU.path, SU.folder]) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveSetup(); });
  async function saveSetup() {
    SU.err.hidden = true;
    const r = await pip.setVault({ vaultPath: SU.path.value, folder: SU.folder.value });
    if (!r.ok) { SU.err.textContent = r.message; SU.err.hidden = false; Sfx.error(); return; }
    cfg.vaultPath = SU.path.value.trim(); cfg.folder = SU.folder.value.trim(); cfg.vaultLabel = r.vaultLabel; S.configured = true;
    closeSetup();
    if (S.phase === 'boot' || S.phase === 'setup') { showIdle(); maybeTour(); }
    banner(`Saving to ${r.vaultLabel}`, 'info', null, 5000);
  }

  /* ================================================================ keys & shortcuts */
  D.keyView.onclick = () => setMode(S.mode === 'list' ? 'focus' : 'list');
  D.keySound.onclick = async () => {
    S.sound = !S.sound; Sfx.enabled = S.sound; updateKeys();
    pip.setSound(S.sound);
    if (S.sound) Sfx.pop();
  };
  $('#btn-min').onclick = () => pip.minimize();
  $('#btn-close').onclick = () => pip.close();

  const isEditable = (t) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

  document.addEventListener('keydown', (e) => {
    // Ctrl+C: abort the plan, but only when it isn't a normal copy
    if (e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && (e.key === 'c' || e.key === 'C')) {
      if (isEditable(e.target) || isEditable(document.activeElement)) return;
      if (String(window.getSelection()).length) return; // copying selected text
      if (S.phase !== 'plan' || S.modal || S.celebrating || S.setupOpen) return;
      e.preventDefault();
      openModal('abort');
      return;
    }
    if (e.key === 'Escape') {
      if (V.state === 'recording') { cancelRecording(); e.preventDefault(); return; }
      if (!D.tour.hidden) { endTour(true); e.preventDefault(); return; }
      if (S.modal === 'abort') { closeModal(); e.preventDefault(); }
      else if (S.modal === 'complete') { closeModal(); e.preventDefault(); } // plan stays complete; "WRAP UP" reopens it
      else if (S.setupOpen && S.configured) { closeSetup(); e.preventDefault(); }
      else if (!D.addRow.hidden) { toggleAdd(false); e.preventDefault(); }
      else if (!D.banner.hidden) { D.banner.hidden = true; }
    }
    // keep Tab inside an open popup
    if (e.key === 'Tab' && S.modal) {
      const f = [...D.modal.querySelectorAll('button:not(:disabled), #note-wrap:not([hidden]) textarea')];
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { f[f.length - 1].focus(); e.preventDefault(); }
      else if (!e.shiftKey && i === f.length - 1) { f[0].focus(); e.preventDefault(); }
    }
  });


  /* ================================================================ platform hints */
  const MOD = () => (S.platform === 'darwin' ? '⌘' : 'Ctrl');
  function applyPlatform() {
    $('#idle-hint').textContent = `paste with ${MOD()}+V · speak with the mic · or drop a .md file anywhere`;
  }

  /* ================================================================ voice input */
  const V = { state: 'idle', kind: null, el: null, t0: 0, tick: 0, btn: null };
  const fmtTime = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

  function voiceBar(text, { rec = false, busy = false, meter = false } = {}) {
    D.voiceBar.hidden = !text;
    D.voiceBar.className = rec ? 'rec' : busy ? 'busy' : '';
    D.voiceText.textContent = text || '';
    D.voiceMeter.hidden = !meter;
  }
  function setMicButtons() {
    for (const b of document.querySelectorAll('.mic')) {
      const mine = V.btn === b;
      b.classList.toggle('rec', V.state === 'recording' && mine);
      b.classList.toggle('busy', V.state === 'busy' && mine);
      b.disabled = V.state === 'busy' || (V.state === 'recording' && !mine);
    }
  }
  const micTarget = (kind) => ({ editor: D.editor, task: D.addInput, note: D.mNote }[kind]);

  async function onMic(btn) {
    if (V.state === 'busy') return;
    if (V.state === 'recording') return stopRecording();
    V.kind = btn.dataset.kind; V.el = micTarget(V.kind); V.btn = btn;
    const acc = await pip.micAccess();
    if (!acc.granted) return micProblem(acc.denied ? 'Microphone access is turned off. Allow it in your system settings (Privacy ▸ Microphone), then try again.' : 'Microphone access was not granted.');
    try {
      await Voice.start((lvl) => { D.voiceMeter.firstElementChild.style.transform = `scaleX(${0.08 + lvl * 0.92})`; });
    } catch (e) {
      return micProblem(e && e.name === 'NotFoundError' ? 'No microphone found. Plug one in or pick it in your system sound settings.' : 'Could not use the microphone. Check that another app is not holding it.');
    }
    V.state = 'recording'; V.t0 = Date.now();
    setMicButtons(); Sfx.pop();
    react('wow', 'I\'m listening!');
    const tick = () => {
      const ms = Date.now() - V.t0;
      voiceBar(`Recording ${fmtTime(ms)}  ·  click the mic to finish`, { rec: true, meter: true });
      if (ms >= Voice.MAX_MS) stopRecording();
    };
    tick(); V.tick = setInterval(tick, 250);
  }
  function micProblem(msg) { resetVoice(); banner(msg, 'error', null, 9000); Sfx.error(); }
  function resetVoice() { clearInterval(V.tick); V.state = 'idle'; V.btn = null; voiceBar(''); setMicButtons(); }
  function cancelRecording() { clearInterval(V.tick); Voice.cancel(); resetVoice(); }

  async function stopRecording() {
    clearInterval(V.tick);
    V.state = 'busy'; setMicButtons();
    voiceBar('Listening back…', { busy: true });
    try {
      const { audio, seconds } = await Voice.stop();
      if (seconds < 0.6) { resetVoice(); return banner('That was too short. Hold on a little longer and try again.', 'info'); }
      voiceBar('Writing it down…', { busy: true });
      const r = await Voice.transcribe(audio, { model: S.voice.model, lang: S.voice.lang }, (p) => {
        voiceBar(`Downloading the speech model, one time only… ${p.pct}% (${p.mb} MB)`, { busy: true });
      });
      const text = (r.text || '').trim();
      if (!text || /^\[.*\]$|^\(.*\)$/.test(text)) { resetVoice(); return banner("I didn't catch anything. Try again a little closer to the mic.", 'info'); }
      insertSpoken(text);
      resetVoice();
      Sfx.check(); react('cheer', 'Got it!');
    } catch (e) {
      resetVoice();
      const m = String((e && e.message) || e);
      banner(/fetch|network|load failed|Failed to/i.test(m)
        ? "Couldn't download the speech model. Check your internet connection (it's only needed the first time)."
        : `Voice input failed: ${m.slice(0, 120)}`, 'error', null, 10000);
      Sfx.error();
    }
  }

  /** Put the transcript where the user was working. */
  function insertSpoken(text) {
    const el = V.el;
    if (V.kind === 'editor') {
      // arrange the ramble into clean tasks (filler removed, split, ordered, grouped) and merge into what's there
      const arranged = SmartPlan.arrange(text, { lang: S.voice.lang });
      if (!arranged.tasks.length) { banner("I heard you, but couldn't find any tasks in that. Try short sentences like \"Review the notes. Go for a run.\"", 'info'); return; }
      el.value = SmartPlan.merge(el.value, arranged);
      D.planError.hidden = true;
      banner(`Added ${arranged.tasks.length} task${arranged.tasks.length === 1 ? '' : 's'}${arranged.sections.length > 1 ? ` in ${arranged.sections.length} sections` : ''}. Check it over, then press LOAD PLAN.`, 'info', null, 6000);
    } else if (V.kind === 'task') {
      el.value = (el.value ? el.value + ' ' : '') + text.replace(/[.!?]+$/, '');
    } else {
      el.value = (el.value ? el.value.replace(/\s+$/, '') + ' ' : '') + text;
    }
    el.focus(); el.setSelectionRange(el.value.length, el.value.length);
    el.scrollTop = el.scrollHeight;
  }
  for (const b of document.querySelectorAll('.mic')) b.addEventListener('click', () => onMic(b));

  /* ================================================================ first-run tutorial (skippable, replayable with "?") */
  const TOUR = () => [
    { mood: 'wave', title: 'Ahoy, captain!', body: `<p>I'm your <b>typewriter crew</b>. Give me a plan and I'll turn it into a checklist you can tick off, one task at a time.</p><p>Everything is saved as plain notes in your <b>Obsidian</b> vault.</p>` },
    { mood: 'cheer', title: 'Write your plan', body: `<p>Type it, paste it (<kbd>${MOD()}</kbd>+<kbd>V</kbd>), drop a <b>.md</b> file on me, or just <b>speak</b> it.</p><pre>- title with #\n- sections with ##\n- tasks with - [ ]</pre><p>Then press <b>LOAD PLAN</b>.</p>` },
    { mood: 'idle', title: 'One task at a time', body: `<p>Click the task to check it off. I'll cheer and bring up the next one.</p><p><kbd>≡</kbd> shows the full list, <kbd>+</kbd> adds a quick task, <kbd>♪</kbd> mutes the sound.</p>` },
    { mood: 'wow', title: 'Talk instead of typing', body: `<p>Tap the <b>mic</b> beside the plan box, a quick task, or your finishing note. Tap it again when you're done.</p><p>It works <b>on your computer</b>: audio never leaves it. The first time, a small speech model downloads once (about 45–80 MB).</p>` },
    { mood: 'cheer', title: 'It all lands in Obsidian', body: `<p>Open Obsidian and look in your vault's <b>${esc(cfg.folder || 'Luffy-TypeWriter')}</b> folder: your plans, progress and an <b>Activity Log</b> that links to each plan.</p><p>Stop a plan early with <kbd>Ctrl</kbd>+<kbd>C</kbd>. Reopen this tour anytime with <b>?</b>.</p>` },
  ];
  let tourI = 0;
  function maybeTour() { if (!S.tourDone && S.phase === 'idle' && !S.setupOpen) startTour(); }
  function startTour() { tourI = 0; D.tour.hidden = false; renderTour(); }
  function renderTour() {
    const steps = TOUR(); const st = steps[tourI];
    $('#tour-art').innerHTML = mascotHTML(st.mood, 'bust');
    $('#tour-title').textContent = st.title;
    $('#tour-body').innerHTML = st.body;
    $('#tour-dots').innerHTML = steps.map((_, i) => `<i class="${i === tourI ? 'on' : ''}"></i>`).join('');
    $('#tour-back').hidden = tourI === 0;
    $('#tour-next').textContent = tourI === steps.length - 1 ? "LET'S GO!" : 'NEXT';
    $('#tour-skip').hidden = tourI === steps.length - 1;
    $('#tour-next').focus();
    $('#tour-card').classList.remove('step'); void $('#tour-card').offsetWidth; $('#tour-card').classList.add('step');
  }
  function endTour(skipped) {
    D.tour.hidden = true;
    if (!S.tourDone) { S.tourDone = true; pip.setTutorialDone(true); }
    if (S.phase === 'idle') D.editor.focus();
    if (skipped) banner('Tutorial skipped. Tap ? any time to see it again.', 'info', null, 4500);
    else Sfx.pop();
  }
  $('#tour-next').onclick = () => { if (tourI >= TOUR().length - 1) endTour(false); else { tourI++; renderTour(); Sfx.pop(); } };
  $('#tour-back').onclick = () => { if (tourI > 0) { tourI--; renderTour(); } };
  $('#tour-skip').onclick = () => endTour(true);
  $('#btn-help').onclick = () => { if (!S.modal && !S.setupOpen) startTour(); };

  /* ================================================================ window dragging (non-interactive surfaces only) */
  const NO_DRAG = 'button, input, select, textarea, select, a, label, .task, .list-scroll, #modal-box, #setup, #add-row, [contenteditable]';
  let drag = null;
  D.device.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest(NO_DRAG)) return;
    drag = { x: e.screenX, y: e.screenY, id: e.pointerId, started: false, pending: null, raf: 0 };
    D.device.setPointerCapture(e.pointerId);
  });
  D.device.addEventListener('pointermove', async (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.screenX - drag.x; const dy = e.screenY - drag.y;
    if (!drag.started) {
      if (Math.abs(dx) + Math.abs(dy) < 4) return;
      drag.started = true;
      drag.ready = pip.dragStart();
    }
    drag.pending = { dx, dy };
    if (!drag.raf) drag.raf = requestAnimationFrame(async () => {
      if (!drag) return;
      const d = drag; d.raf = 0;
      await d.ready;
      if (drag === d && d.pending) pip.dragMove(d.pending.dx, d.pending.dy);
    });
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.started) pip.dragEnd();
    drag = null;
  };
  D.device.addEventListener('pointerup', endDrag);
  D.device.addEventListener('pointercancel', endDrag);
  D.device.addEventListener('lostpointercapture', endDrag);

  // the load/unload animations are one-shots: drop their classes when done so a mode switch can never replay them
  D.paper.addEventListener('animationend', (e) => { if (e.target === D.paper && e.animationName === 'paperIn') D.paper.classList.remove('paper-in'); });

  // save CPU when the widget is hidden/minimised
  document.addEventListener('visibilitychange', () => D.body.classList.toggle('paused', document.hidden));

  /* ================================================================ boot */
  async function boot() {
    const r = await pip.init();
    if (!r.ok) { banner(r.message || 'Could not start.', 'error'); return; }
    S.sound = r.sound; Sfx.enabled = r.sound;
    S.platform = r.platform; S.voice = r.voice || S.voice; S.tourDone = !!r.tutorialDone;
    applyPlatform();
    if (r.mascot) setMascot(r.mascot);
    Object.assign(cfg, { vaultPath: r.vaultPath, folder: r.folder, detected: r.detected, vaultLabel: r.vaultLabel || '' });
    D.bubble.textContent = PHRASES[phraseI];
    if (r.state === 'setup') { S.configured = false; S.phase = 'setup'; setPhase('setup'); openSetup({ canCancel: false }); }
    else if (r.state === 'error') {
      S.configured = true; S.phase = 'setup'; setPhase('setup');
      openSetup({ error: r.error, canCancel: false });
      const retry = el('button', 'btn', 'TRY AGAIN'); retry.onclick = () => location.reload();
      $('#setup .row').appendChild(retry);
    } else {
      S.configured = true;
      if (r.plan) showPlan(r.plan, { animate: false }); else showIdle();
      if (r.notice) banner(r.notice, 'info', null, 9000);
      maybeTour();
    }
    updateKeys();
  }
  boot();
})();
