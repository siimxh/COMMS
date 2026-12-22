/* chatting.js — ala CHATTING (Simone, 22/12): pipeline dei lead contattati in chat su Instagram.
 *
 * Decisioni di Simone (non cambiarle senza chiedere):
 * - La usa Hamza: interruttore "Chatting" in 👤 Account (db.settings.chattingOn), SPENTO di default.
 * - Due viste della stessa pipeline: Colonne (si trascina la scheda) e Lista (si trascina la riga
 *   o si usa la tendina). Il browser si ricorda la vista scelta.
 * - Passi: vedi STAGES. L'id è salvato nei dati e non si cambia mai; l'etichetta si può ritoccare.
 * - Follow-up: entrando in Follow-up 1, 2 o 3 parte un conto di 48 ore ESATTE (l.stageAt). Alla
 *   scadenza il lead diventa rosso in pipeline, sale il numero nella barra laterale e arriva la
 *   notifica, nella stessa pila dei Da richiamare. Cambiando passo il conto riparte.
 * - Scartato = lead morto: nessun conto, nessuna notifica.
 * - Appuntamento Fissato: chiede giorno e ora e crea un normale appuntamento Setter (statistiche,
 *   conferme, no show e Round Recupero come tutti gli altri). Annulla = il lead resta dov'era.
 *
 * Dati: db.chattingLeads[] = { id, igName, source, sourceOther, phone, stage, stageAt, createdAt,
 *   updatedAt, notes: [{ id, text, createdAt, editedAt? }], appointmentId, dismissedAt, notifiedAt }.
 * Stanno nella riga "stato" online e si uniscono voce per voce (cloud-sync.js).
 *
 * Come lead.js: tutto dentro Chatting, usa le funzioni globali e si carica prima di app.js.
 */

const Chatting = (function () {
  const STAGES = [
    { id: 'primo_messaggio', label: 'Primo messaggio' },
    { id: 'attesa', label: 'Attesa risposta' },
    { id: 'fu1', label: 'Follow-up 1' },
    { id: 'fu2', label: 'Follow-up 2' },
    { id: 'fu3', label: 'Follow-up 3' },
    { id: 'conversazione', label: 'In conversazione' },
    { id: 'scartato', label: 'Scartato' },
    { id: 'appuntamento', label: 'Appuntamento fissato' }
  ];
  const SOURCES = ['Nuovo follower', 'Like a reel/post', "Like a un'inserzione", 'Commento a post/inserzione', 'Altro'];
  const FU_STAGES = ['fu1', 'fu2', 'fu3'];
  const FU_MS = 48 * 3600000;
  const VIEW_KEY = 'comms_chattingVista';
  const COLLAPSED_KEY = 'comms_chattingColonneChiuse';
  const PAGE = 40;            // schede per passo prima di "Mostra altri"
  const NOTIFY_MAX = 3;       // oltre, una notifica sola riassuntiva: la pila non copre lo schermo

  const ui = { search: '', more: {}, noteSearch: '', noteOldFirst: false, noteAdding: false, noteEditId: null };
  let drag = null;
  let suppressClick = false;
  let lastDueKey = '';

  const esc = escapeHtml;
  const isOn = () => !!(db.settings && db.settings.chattingOn === true);
  const leads = () => (db.chattingLeads = Array.isArray(db.chattingLeads) ? db.chattingLeads : []);
  const byId = id => leads().find(l => l.id === id);
  const stageDef = id => STAGES.find(s => s.id === id) || STAGES[0];
  const nameOf = l => l.igName || '(senza nome)';
  const sourceOf = l => (l.source === 'Altro' && l.sourceOther) ? l.sourceOther : (l.source || '');

  function readStore(key, fallback) { try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; } }
  function writeStore(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* solo comodità */ } }
  const view = () => readStore(VIEW_KEY, 'colonne') === 'lista' ? 'lista' : 'colonne';
  const collapsed = () => readStore(COLLAPSED_KEY, '').split(',').filter(Boolean);

  /* ===================== Follow-up: 48 ore ===================== */
  const dueMs = l => FU_STAGES.includes(l.stage) ? new Date(l.stageAt).getTime() + FU_MS : NaN;
  const isDue = l => dueMs(l) <= Date.now();
  const markCovers = (l, field) => !!l[field] && new Date(l[field]).getTime() >= dueMs(l);
  const dueLeads = () => isOn() ? leads().filter(isDue).sort((a, b) => dueMs(a) - dueMs(b)) : [];

  function spanLabel(ms) {
    const min = Math.floor(ms / 60000);
    if (min < 60) return Math.max(min, 1) + ' min';
    const h = Math.floor(min / 60);
    return h < 48 ? h + ' h' : Math.floor(h / 24) + ' giorni';
  }
  /** Etichetta del conto: rossa se scaduto, grigia con il tempo che manca. */
  function followUpHtml(l) {
    const due = dueMs(l);
    if (isNaN(due)) return '';
    if (due <= Date.now()) return `<span class="ch-due">${l.stage === 'fu3' ? 'Giro finito' : 'Da followuppare'}</span>`;
    return `<span class="ch-wait">${l.stage === 'fu3' ? 'scade' : 'follow-up'} fra ${spanLabel(due - Date.now())}</span>`;
  }

  /* ===================== Cambio di passo ===================== */
  /** Appuntamento attuale del lead: se è stato spostato segue quello nuovo. */
  function apptOf(l) {
    let a = l.appointmentId && db.appointments.find(x => x.id === l.appointmentId);
    for (let i = 0; a && a.rescheduledToId && i < 50; i++) {
      const next = db.appointments.find(x => x.id === a.rescheduledToId);
      if (!next) break;
      a = next;
    }
    return a || null;
  }
  const apptOpen = a => !!a && (!a.presentedStatus || a.presentedStatus === 'no' || a.presentedStatus === 'confirmed24h');

  function setStage(l, stage) {
    l.stage = stage;
    l.stageAt = l.updatedAt = new Date().toISOString();
    persist();
  }
  /** Punto unico per cambiare passo (trascinamento, tendina, scheda). onDone ridisegna sempre. */
  function moveTo(l, stage, onDone) {
    if (!l || !STAGES.some(s => s.id === stage) || l.stage === stage) { onDone(); return; }
    // Appuntamento ancora in piedi già creato da qui: niente doppione.
    if (stage === 'appuntamento' && !apptOpen(apptOf(l))) {
      onDone(); // rimette tendina e scheda al loro posto finché non si salva
      openApptModal(l, onDone);
      return;
    }
    const leavingAppt = l.stage === 'appuntamento' && apptOpen(apptOf(l));
    setStage(l, stage);
    onDone();
    showToast(leavingAppt ? "Spostato. L'appuntamento resta in Setting → Appuntamenti." : nameOf(l) + ' → ' + stageDef(stage).label);
  }

  function openApptModal(l, onDone) {
    openModal(`
      <h3>Appuntamento fissato</h3>
      <p class="modal-sub">Entra tra gli appuntamenti di Setting, come tutti gli altri.</p>
      <label class="field">Nome<input type="text" id="chApptName" maxlength="120" value="${esc(l.igName || '')}"></label>
      <label class="field">Telefono (facoltativo)<input type="tel" id="chApptPhone" value="${esc(l.phone || '')}" placeholder="Per il WhatsApp delle conferme"></label>
      <label class="field">Data e ora<input type="datetime-local" id="chApptWhen"></label>
      <div class="modal-actions">
        <button class="btn-ghost" id="chApptCancel">Annulla</button>
        <button class="btn-primary" id="chApptSave">Salva</button>
      </div>`);
    document.getElementById('chApptCancel').addEventListener('click', closeModal);
    document.getElementById('chApptSave').addEventListener('click', () => {
      const cur = byId(l.id); // un'unione con l'altro dispositivo può aver sostituito l'oggetto
      const name = document.getElementById('chApptName').value.trim();
      const when = document.getElementById('chApptWhen').value;
      if (!cur) { closeModal(); onDone(); return; }
      if (!name) { showToast("Inserisci il nome dell'appuntamento.", true); return; }
      if (!when) { showToast("Inserisci data e ora dell'appuntamento.", true); return; }
      const apt = newAppointment('setter');
      apt.clientName = name;
      apt.phone = document.getElementById('chApptPhone').value.trim() || null;
      apt.scheduledAt = when;
      apt.chattingLeadId = cur.id;
      db.appointments.unshift(apt);
      if (apt.phone && !cur.phone) cur.phone = apt.phone;
      cur.appointmentId = apt.id;
      setStage(cur, 'appuntamento');
      closeModal();
      onDone();
      showToast('Appuntamento aggiunto in Setting → Appuntamenti.');
    });
  }

  /* ===================== Nuovo lead ===================== */
  const sourceOptions = cur => '<option value="">—</option>' + SOURCES.map(s => `<option ${s === cur ? 'selected' : ''}>${esc(s)}</option>`).join('');
  function wireSource(selId, wrapId) {
    const sel = document.getElementById(selId);
    sel.addEventListener('change', () => { document.getElementById(wrapId).hidden = sel.value !== 'Altro'; });
  }

  function openNewLead(stage) {
    openModal(`
      <h3>Nuovo lead</h3>
      <p class="modal-sub">Entra in "${esc(stageDef(stage).label)}". La data di ingresso la mette il tool.</p>
      <label class="field">Nome IG<input type="text" id="chName" maxlength="120" placeholder="@nome"></label>
      <label class="field">Fonte lead (facoltativa)<select id="chSource">${sourceOptions('')}</select></label>
      <label class="field" id="chOtherWrap" hidden>Quale? (facoltativo)<input type="text" id="chOther" maxlength="120"></label>
      <label class="field">Note (facoltative)<textarea id="chNote" rows="3"></textarea></label>
      <div class="modal-actions">
        <button class="btn-ghost" id="chCancel">Annulla</button>
        <button class="btn-primary" id="chSave">Salva</button>
      </div>`);
    wireSource('chSource', 'chOtherWrap');
    document.getElementById('chCancel').addEventListener('click', closeModal);
    document.getElementById('chSave').addEventListener('click', () => {
      const name = document.getElementById('chName').value.trim();
      if (!name) { showToast('Inserisci il nome IG.', true); document.getElementById('chName').focus(); return; }
      const now = new Date().toISOString();
      const source = document.getElementById('chSource').value;
      const note = document.getElementById('chNote').value.trim();
      leads().push({
        id: uid('chat'), igName: name, source,
        sourceOther: source === 'Altro' ? document.getElementById('chOther').value.trim() : '',
        phone: '', stage, stageAt: now, createdAt: now, updatedAt: now,
        notes: note ? [{ id: uid('nota'), text: note, createdAt: now }] : [],
        appointmentId: null, dismissedAt: null, notifiedAt: null
      });
      persist();
      closeModal();
      drawBoard();
      showToast('Lead aggiunto.');
    });
  }

  /* ===================== Pipeline: colonne e lista ===================== */
  function renderPage() {
    appRoot.innerHTML = `
      <div class="ch-toolbar">
        <div class="tabs" role="group" aria-label="Vista">
          <button class="tab" data-ch-view="colonne">Colonne</button>
          <button class="tab" data-ch-view="lista">Lista</button>
        </div>
        <input type="search" class="crm-search-input" id="chSearch" placeholder="Cerca un lead" aria-label="Cerca un lead" value="${esc(ui.search)}">
        <button class="btn-primary" id="chNew">+ Nuovo lead</button>
      </div>
      <div id="chBoard"></div>`;
    appRoot.querySelectorAll('[data-ch-view]').forEach(b => b.addEventListener('click', () => { writeStore(VIEW_KEY, b.dataset.chView); drawBoard(); }));
    document.getElementById('chSearch').addEventListener('input', e => { ui.search = e.target.value; drawBoard(); });
    document.getElementById('chNew').addEventListener('click', () => openNewLead('primo_messaggio'));
    const board = document.getElementById('chBoard');
    board.addEventListener('click', onBoardClick);
    board.addEventListener('change', e => {
      const sel = e.target.closest('[data-ch-stage]');
      if (sel) moveTo(byId(sel.dataset.chStage), sel.value, drawBoard);
    });
    board.addEventListener('pointerdown', onPointerDown);
    drawBoard();
  }

  function leadsIn(stage) {
    const q = ui.search.trim().toLowerCase().replace(/^@/, '');
    const list = leads().filter(l => stageDef(l.stage).id === stage &&
      (!q || String(l.igName || '').toLowerCase().includes(q) || String(l.phone || '').replace(/\s/g, '').includes(q.replace(/\s/g, ''))));
    // Follow-up: prima chi scade prima. Gli altri: prima gli ultimi arrivati nel passo.
    const dir = FU_STAGES.includes(stage) ? 1 : -1;
    return list.sort((a, b) => dir * String(a.stageAt).localeCompare(String(b.stageAt)));
  }

  function apptLineHtml(l) {
    const a = l.stage === 'appuntamento' ? apptOf(l) : null;
    if (!a) return '';
    const st = a.presentedStatus && a.presentedStatus !== 'no' ? ' · ' + SETTER_PRESENTED_LABEL[a.presentedStatus] : '';
    return `<span class="ch-appt">${esc(fmtApptWhen(a.scheduledAt) + st)}</span>`;
  }
  const notesCountHtml = l => (l.notes || []).length ? `<span class="ch-notes-n" title="Note">📒 ${l.notes.length}</span>` : '';
  const isLate = l => isDue(l) ? 'is-due' : '';

  function cardHtml(l) {
    const foot = followUpHtml(l) + apptLineHtml(l) + notesCountHtml(l);
    return `
      <article class="ch-card ${isLate(l)}" data-ch-lead="${l.id}">
        <button type="button" class="ch-name" data-ch-open="${l.id}">${esc(nameOf(l))}</button>
        ${sourceOf(l) ? `<div class="ch-meta">${esc(sourceOf(l))}</div>` : ''}
        <div class="ch-meta">Ingresso ${esc(fmtDateTime(l.createdAt))}</div>
        ${foot ? `<div class="ch-foot">${foot}</div>` : ''}
      </article>`;
  }

  function moreHtml(stage, n) {
    return n > (ui.more[stage] || PAGE) ? `<button type="button" class="linkish ch-more" data-ch-more="${stage}">Mostra altri (${n - (ui.more[stage] || PAGE)})</button>` : '';
  }

  function columnHtml(s) {
    const all = leadsIn(s.id);
    const late = all.filter(isDue).length;
    const lateHtml = late ? `<span class="ch-late-n" title="Da followuppare">${late}</span>` : '';
    if (collapsed().includes(s.id)) return `
      <section class="ch-col is-collapsed" data-ch-drop="${s.id}">
        <button type="button" class="ch-col-open" data-ch-toggle="${s.id}" aria-expanded="false" title="Apri la colonna">
          <span class="ch-tag ch-s-${s.id}">${s.label}</span><span class="ch-count">${all.length}</span>${lateHtml}
        </button>
      </section>`;
    return `
      <section class="ch-col" data-ch-drop="${s.id}" aria-label="${s.label}">
        <header class="ch-col-head">
          <span class="ch-tag ch-s-${s.id}">${s.label}</span><span class="ch-count">${all.length}</span>${lateHtml}
          <button type="button" class="ch-col-close" data-ch-toggle="${s.id}" aria-expanded="true" title="Chiudi la colonna" aria-label="Chiudi la colonna ${s.label}">«</button>
        </header>
        <div class="ch-col-body" data-ch-scroll="${s.id}">
          ${all.slice(0, ui.more[s.id] || PAGE).map(cardHtml).join('')}
          ${moreHtml(s.id, all.length)}
          ${addHtml(s.id)}
        </div>
      </section>`;
  }
  const addHtml = stage => stage === 'scartato' || stage === 'appuntamento' ? '' : `<button type="button" class="ch-add" data-ch-add="${stage}">+ Aggiungi lead</button>`;

  function rowHtml(l) {
    return `
      <div class="ch-row ${isLate(l)}" data-ch-lead="${l.id}">
        <button type="button" class="ch-name" data-ch-open="${l.id}">${esc(nameOf(l))}</button>
        <span class="ch-row-foot">${followUpHtml(l)}${apptLineHtml(l)}${notesCountHtml(l)}</span>
        <span class="ch-meta">${esc(sourceOf(l) || '—')}</span>
        <span class="ch-meta">${esc(fmtDateTime(l.createdAt))}</span>
        <select class="setter-status-select" data-ch-stage="${l.id}" aria-label="Passo di ${esc(nameOf(l))}">${stageOptions(l)}</select>
      </div>`;
  }
  const stageOptions = l => STAGES.map(s => `<option value="${s.id}" ${s.id === stageDef(l.stage).id ? 'selected' : ''}>${s.label}</option>`).join('');

  function groupHtml(s) {
    const all = leadsIn(s.id);
    return `
      <section class="ch-group" data-ch-drop="${s.id}" aria-label="${s.label}">
        <header class="ch-group-head"><span class="ch-tag ch-s-${s.id}">${s.label}</span><span class="ch-count">${all.length}</span></header>
        <div class="ch-rows">
          ${all.length ? all.slice(0, ui.more[s.id] || PAGE).map(rowHtml).join('') : '<div class="ch-row-empty">Nessun lead</div>'}
        </div>
        ${moreHtml(s.id, all.length)}
      </section>`;
  }

  /** Ridisegna solo la pipeline: la ricerca non perde il cursore, lo scorrimento resta. */
  function drawBoard() {
    const board = document.getElementById('chBoard');
    if (!board) return;
    const v = view();
    const left = board.scrollLeft;
    const tops = {};
    board.querySelectorAll('[data-ch-scroll]').forEach(el => { tops[el.dataset.chScroll] = el.scrollTop; });
    board.className = v === 'lista' ? 'ch-list' : 'ch-board';
    board.innerHTML = STAGES.map(v === 'lista' ? groupHtml : columnHtml).join('');
    board.scrollLeft = left;
    board.querySelectorAll('[data-ch-scroll]').forEach(el => { el.scrollTop = tops[el.dataset.chScroll] || 0; });
    appRoot.querySelectorAll('[data-ch-view]').forEach(b => {
      b.classList.toggle('active', b.dataset.chView === v);
      b.setAttribute('aria-pressed', b.dataset.chView === v);
    });
  }

  function onBoardClick(e) {
    if (suppressClick) return;
    const t = sel => e.target.closest(sel);
    const toggle = t('[data-ch-toggle]'), add = t('[data-ch-add]'), more = t('[data-ch-more]');
    if (toggle) {
      const id = toggle.dataset.chToggle, now = collapsed();
      writeStore(COLLAPSED_KEY, (now.includes(id) ? now.filter(x => x !== id) : now.concat(id)).join(','));
      drawBoard();
    } else if (add) openNewLead(add.dataset.chAdd);
    else if (more) { ui.more[more.dataset.chMore] = (ui.more[more.dataset.chMore] || PAGE) + PAGE; drawBoard(); }
    else if (!t('select')) {
      const card = t('[data-ch-lead]');
      if (card) location.hash = '#/chatting/' + card.dataset.chLead;
    }
  }

  /* ---------- Trascinamento ----------
   * Con gli eventi pointer e non col drag del browser, che sul telefono non esiste. Mouse:
   * parte dopo 6 px. Dito: tenendo premuto 300 ms, così lo scorrimento normale resta. */
  function onPointerDown(e) {
    if (e.button !== 0 || drag || e.target.closest('select, [data-ch-more]')) return;
    const el = e.target.closest('[data-ch-lead]');
    if (!el) return;
    drag = { id: el.dataset.chLead, pointerId: e.pointerId, el, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse', active: false };
    if (drag.touch) drag.timer = setTimeout(startDrag, 300);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', cancelDrag);
    document.addEventListener('touchmove', blockScroll, { passive: false });
    document.addEventListener('contextmenu', blockMenu);
    document.addEventListener('keydown', onDragKey);
  }
  function blockScroll(e) { if (drag && drag.active) e.preventDefault(); }
  function blockMenu(e) { if (drag && drag.touch) e.preventDefault(); }
  function onDragKey(e) { if (e.key === 'Escape') cancelDrag(); }

  function startDrag() {
    if (!drag || drag.active) return;
    const r = drag.el.getBoundingClientRect();
    drag.active = true;
    drag.dx = drag.x0 - r.left; drag.dy = drag.y0 - r.top;
    drag.ghost = drag.el.cloneNode(true);
    drag.ghost.classList.add('ch-ghost');
    drag.ghost.style.width = r.width + 'px';
    document.body.appendChild(drag.ghost);
    drag.el.classList.add('is-dragging');
    document.body.classList.add('ch-dragging');
    drag.scroller = setInterval(autoScroll, 16);
    placeGhost();
  }
  function placeGhost() {
    drag.ghost.style.transform = `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px)`;
    const under = document.elementFromPoint(drag.x, drag.y);
    const over = under && under.closest('[data-ch-drop]');
    if (over === drag.over) return;
    if (drag.over) drag.over.classList.remove('is-over');
    drag.over = over || null;
    if (over) over.classList.add('is-over');
  }
  function autoScroll() {
    const board = document.getElementById('chBoard');
    if (!drag || !board) return;
    const EDGE = 70, STEP = 14;
    if (view() === 'lista') {
      if (drag.y < EDGE + 60) window.scrollBy(0, -STEP); else if (drag.y > window.innerHeight - EDGE) window.scrollBy(0, STEP);
    } else {
      const r = board.getBoundingClientRect();
      if (drag.x < r.left + EDGE) board.scrollLeft -= STEP; else if (drag.x > r.right - EDGE) board.scrollLeft += STEP;
    }
    placeGhost();
  }
  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.active) {
      if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6) return;
      if (drag.touch) { cancelDrag(); return; } // si è mosso prima dei 300 ms: sta scorrendo
      startDrag();
    }
    placeGhost();
  }
  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag, over = d.over;
    cancelDrag();
    if (!d.active) return;
    suppressClick = true; // il clic che segue il rilascio non deve aprire la scheda
    setTimeout(() => { suppressClick = false; }, 0);
    if (over) moveTo(byId(d.id), over.dataset.chDrop, drawBoard);
  }
  function cancelDrag() {
    if (!drag) return;
    clearTimeout(drag.timer); clearInterval(drag.scroller);
    if (drag.ghost) drag.ghost.remove();
    if (drag.over) drag.over.classList.remove('is-over');
    drag.el.classList.remove('is-dragging');
    document.body.classList.remove('ch-dragging');
    document.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', cancelDrag);
    document.removeEventListener('touchmove', blockScroll);
    document.removeEventListener('contextmenu', blockMenu);
    document.removeEventListener('keydown', onDragKey);
    drag = null;
  }

  /* ===================== Scheda lead ===================== */
  function renderLead(id) {
    const l = byId(id);
    if (!l) { location.hash = '#/chatting'; return; }
    if (ui.leadId !== id) Object.assign(ui, { leadId: id, noteSearch: '', noteAdding: false, noteEditId: null });
    const a = apptOf(l);
    appRoot.innerHTML = `
      <a class="back-link" href="#/chatting">← Chatting</a>
      <div class="lead-grid">
        <section class="card">
          <h2 class="ch-title">${esc(nameOf(l))}</h2>
          <div class="ch-foot">${followUpHtml(l)}</div>
          <label class="field">Passo<select id="chlStage">${stageOptions(l)}</select></label>
          <label class="field">Nome IG<input type="text" id="chlName" maxlength="120" value="${esc(l.igName || '')}"></label>
          <label class="field">Fonte lead<select id="chlSource">${sourceOptions(l.source)}</select></label>
          <label class="field" id="chlOtherWrap" ${l.source === 'Altro' ? '' : 'hidden'}>Quale? (facoltativo)<input type="text" id="chlOther" maxlength="120" value="${esc(l.sourceOther || '')}"></label>
          <label class="field">Telefono (facoltativo)<input type="tel" id="chlPhone" value="${esc(l.phone || '')}"></label>
          <div class="field">Data ingresso<span class="ld-static">${esc(fmtDateTime(l.createdAt))}</span></div>
          ${a ? `<div class="field">Appuntamento<span class="ld-static">${esc(fmtApptWhen(a.scheduledAt))} · ${esc(a.presentedStatus && a.presentedStatus !== 'no' ? SETTER_PRESENTED_LABEL[a.presentedStatus] : 'in programma')}</span></div>` : ''}
          <button type="button" class="btn-danger-ghost" id="chlDel">Elimina lead</button>
        </section>
        <section class="card ch-notes">
          <div class="ch-notes-head">
            <h2>Note</h2>
            <button type="button" class="btn-ghost btn-sm" id="chnSort"></button>
            <input type="search" class="crm-search-input" id="chnSearch" placeholder="Cerca le note" aria-label="Cerca le note" value="${esc(ui.noteSearch)}">
          </div>
          <div id="chnAdd"></div>
          <div id="chnList"></div>
        </section>
      </div>`;
    const again = () => renderLead(id);
    const save = (field, v) => {
      const cur = byId(id); if (!cur) return;
      cur[field] = v; cur.updatedAt = new Date().toISOString(); persist();
    };
    document.getElementById('chlStage').addEventListener('change', e => moveTo(byId(id), e.target.value, again));
    document.getElementById('chlName').addEventListener('change', e => {
      const v = e.target.value.trim();
      if (!v) { showToast('Il nome IG non può essere vuoto.', true); e.target.value = nameOf(byId(id)); return; }
      save('igName', v);
      appRoot.querySelector('.ch-title').textContent = v;
    });
    wireSource('chlSource', 'chlOtherWrap');
    document.getElementById('chlSource').addEventListener('change', e => save('source', e.target.value));
    document.getElementById('chlOther').addEventListener('change', e => save('sourceOther', e.target.value.trim()));
    document.getElementById('chlPhone').addEventListener('change', e => save('phone', e.target.value.trim()));
    document.getElementById('chlDel').addEventListener('click', () => showConfirm(
      `Eliminare "${nameOf(l)}" da Chatting?${a ? " L'appuntamento in Setting resta." : ''}`, () => {
        db.chattingLeads = leads().filter(x => x.id !== id);
        persist();
        location.hash = '#/chatting';
        showToast('Lead eliminato.');
      }, { confirmLabel: 'Elimina' }));
    document.getElementById('chnSearch').addEventListener('input', e => { ui.noteSearch = e.target.value; drawNotes(id); });
    document.getElementById('chnSort').addEventListener('click', () => { ui.noteOldFirst = !ui.noteOldFirst; drawNotes(id); });
    appRoot.querySelector('.ch-notes').addEventListener('click', e => onNotesClick(e, id));
    drawNoteAdd();
    drawNotes(id);
  }

  function drawNoteAdd() {
    document.getElementById('chnAdd').innerHTML = ui.noteAdding ? `
      <div class="ch-note-form">
        <textarea class="ld-input" id="chnText" rows="3" placeholder="Scrivi una nota" aria-label="Nuova nota"></textarea>
        <div class="modal-actions"><button class="btn-ghost btn-sm" data-chn="cancel">Annulla</button><button class="btn-primary btn-sm" data-chn="save">Salva nota</button></div>
      </div>` : '<button type="button" class="ch-note-add" data-chn="add">+ Aggiungi nota</button>';
    if (ui.noteAdding) document.getElementById('chnText').focus();
  }

  function drawNotes(id) {
    const l = byId(id); if (!l) return;
    const q = ui.noteSearch.trim().toLowerCase();
    const all = l.notes || [];
    const list = all.filter(n => !q || n.text.toLowerCase().includes(q))
      .sort((x, y) => (ui.noteOldFirst ? 1 : -1) * String(x.createdAt).localeCompare(String(y.createdAt)));
    document.getElementById('chnSort').textContent = ui.noteOldFirst ? '↑ Prima le vecchie' : '↓ Prima le nuove';
    document.getElementById('chnList').innerHTML = list.map(n => ui.noteEditId === n.id ? `
      <article class="ch-note">
        <textarea class="ld-input" id="chnEdit" rows="3" aria-label="Modifica nota">${esc(n.text)}</textarea>
        <div class="modal-actions"><button class="btn-ghost btn-sm" data-chn="edit-cancel">Annulla</button><button class="btn-primary btn-sm" data-chn="edit-save" data-id="${n.id}">Salva</button></div>
      </article>` : `
      <article class="ch-note">
        <p class="ch-note-text">${esc(n.text)}</p>
        <footer><span>${esc(fmtDateTime(n.createdAt))}${n.editedAt ? ' · modificata' : ''}</span>
          <details class="ch-note-menu"><summary aria-label="Altro" title="Altro">⋮</summary>
            <div><button type="button" data-chn="edit" data-id="${n.id}">Modifica</button><button type="button" data-chn="del" data-id="${n.id}">Elimina</button></div>
          </details></footer>
      </article>`).join('') || `<p class="text-dim">${all.length ? 'Nessuna nota trovata.' : 'Nessuna nota.'}</p>`;
  }

  function onNotesClick(e, id) {
    const b = e.target.closest('[data-chn]');
    const l = byId(id);
    if (!b || !l) return;
    const now = new Date().toISOString();
    const act = b.dataset.chn;
    const note = (l.notes || []).find(n => n.id === b.dataset.id);
    const commit = () => { l.updatedAt = now; persist(); };
    if (act === 'add' || act === 'cancel') { ui.noteAdding = act === 'add'; drawNoteAdd(); return; }
    if (act === 'save') {
      const text = document.getElementById('chnText').value.trim();
      if (!text) { showToast('Scrivi la nota.', true); return; }
      l.notes = (l.notes || []).concat({ id: uid('nota'), text, createdAt: now });
      ui.noteAdding = false;
      commit(); drawNoteAdd();
    } else if (act === 'edit' || act === 'edit-cancel') ui.noteEditId = act === 'edit' ? b.dataset.id : null;
    else if (act === 'edit-save' && note) {
      const text = document.getElementById('chnEdit').value.trim();
      if (!text) { showToast('Scrivi la nota.', true); return; }
      if (text !== note.text) { note.text = text; note.editedAt = now; commit(); }
      ui.noteEditId = null;
    } else if (act === 'del' && note) {
      showConfirm('Eliminare questa nota?', () => {
        const cur = byId(id); if (!cur) return;
        cur.notes = (cur.notes || []).filter(n => n.id !== note.id);
        cur.updatedAt = new Date().toISOString();
        persist(); drawNotes(id);
      }, { confirmLabel: 'Elimina' });
      return;
    }
    drawNotes(id);
  }

  /* ===================== Notifiche (pila dei Da richiamare, app.js) ===================== */
  const toNotify = () => dueLeads().filter(l => !markCovers(l, 'dismissedAt'));
  const notifySub = l => l.stage === 'fu3' ? 'Follow-up 3 · 48 ore senza risposta: scartalo?' : stageDef(l.stage).label + ' · passate 48 ore';

  function notifyCard(id, title, sub) {
    return `
    <div class="cb-notify" data-ch-notify-card="${id}" role="group" aria-label="Follow-up">
      <button type="button" class="cb-notify-open" title="Apri in Chatting">
        <span class="cb-notify-ico" aria-hidden="true">${taskIconSvg('message')}</span>
        <span class="cb-notify-main"><span class="cb-notify-title">${title}</span><span class="cb-notify-sub">${esc(sub)}</span></span>
      </button>
      <button type="button" class="cb-notify-close" data-ch-notify-close aria-label="Chiudi la notifica" title="Chiudi">×</button>
    </div>`;
  }
  function notificationsHtml() {
    const list = toNotify();
    const rest = list.length - NOTIFY_MAX;
    return list.slice(0, NOTIFY_MAX).map(l => notifyCard(l.id, `${l.stage === 'fu3' ? 'Giro finito:' : 'Followuppa'} <strong>${esc(nameOf(l))}</strong>${l.stage === 'fu3' ? '' : ' adesso'}`, notifySub(l))).join('') +
      (rest > 0 ? notifyCard('*', `<strong>Altri ${rest}</strong> da followuppare`, 'Apri Chatting') : '');
  }

  /** Clic nella pila. Ritorna true se era una notifica di Chatting. */
  function onNotifyClick(e) {
    const card = e.target.closest('[data-ch-notify-card]');
    if (!card) return false;
    e.stopPropagation();
    const id = card.dataset.chNotifyCard;
    if (e.target.closest('[data-ch-notify-close]')) {
      const now = new Date().toISOString();
      (id === '*' ? toNotify().slice(NOTIFY_MAX) : [byId(id)]).forEach(l => { if (l) l.dismissedAt = now; });
      persist();
    } else openFromNotification(id);
    return true;
  }
  function openFromNotification(id) {
    // Round e richiamata coprono ogni pagina: la notifica resta lì per dopo.
    if (db.callbackCallActiveId || (!db.activeSession && (db.confirmRoundActive || db.recoveryRoundActive))) {
      showToast('Finisci o esci da questa schermata, poi apri il lead.', true);
      return;
    }
    if (modalRoot.innerHTML) closeModal();
    if (db.activeSession) uiState.sessionMinimized = true; // come "Esci": la sessione resta aperta
    const l = byId(id);
    if (l) { l.dismissedAt = new Date().toISOString(); persist(); } // aperta = vista, come i richiami
    const hash = '#/chatting' + (l ? '/' + l.id : '');
    if (location.hash === hash) renderRoute(); else location.hash = hash;
  }

  function showSystemNotifications() {
    if (typeof window.Notification === 'undefined' || Notification.permission !== 'granted') return;
    const fresh = toNotify().filter(l => !markCovers(l, 'notifiedAt'));
    if (!fresh.length) return;
    const send = (title, body, id) => {
      try {
        const n = new Notification(title, { body, tag: 'chat-' + id });
        n.onclick = () => { try { window.focus(); } catch (e) {} openFromNotification(id); n.close(); };
      } catch (e) { /* resta quella nella pagina */ }
    };
    if (fresh.length > NOTIFY_MAX) send(fresh.length + ' lead da followuppare', 'Apri Chatting', '*');
    else fresh.forEach(l => send((l.stage === 'fu3' ? 'Giro finito: ' : 'Followuppa ') + nameOf(l), notifySub(l), l.id));
    fresh.forEach(l => { l.notifiedAt = new Date().toISOString(); });
    Storage.save(db); CloudSync.schedule();
  }

  /** Dal giro delle notifiche (ogni 20 s e a ogni salvataggio): numero nella barra laterale e
   * pipeline aggiornata quando un lead scade mentre la si guarda. */
  function tick() {
    const due = dueLeads();
    const badge = document.getElementById('chattingBadge');
    if (badge) { badge.hidden = !due.length; badge.textContent = due.length; badge.title = due.length + ' da followuppare'; }
    showSystemNotifications();
    const key = due.map(l => l.id + l.stageAt).join();
    const changed = key !== lastDueKey;
    lastDueKey = key;
    // Una tendina aperta o un trascinamento in corso non vanno disturbati.
    if (changed && !drag && !(document.activeElement && document.activeElement.matches('[data-ch-stage]'))) drawBoard();
  }

  /* ===================== 👤 Account: interruttore ===================== */
  function accountToggleHtml() {
    return `<div class="setrow"><div><b>Chatting</b><p>Pipeline dei lead in chat, con i follow-up ogni 48 ore.</p></div><button type="button" class="tog ${isOn() ? '' : 'off'}" id="togChatting" aria-pressed="${isOn()}" aria-label="Chatting"></button></div>`;
  }
  function wireAccountToggle() {
    const t = document.getElementById('togChatting'); if (!t) return;
    t.addEventListener('click', () => {
      db.settings.chattingOn = !isOn();
      t.classList.toggle('off', !isOn()); t.setAttribute('aria-pressed', isOn());
      persist(); renderRoute();
      showToast(isOn() ? 'Chatting acceso.' : 'Chatting spento.');
    });
  }
  function applyNav() {
    document.querySelectorAll('[data-chatting-only]').forEach(el => { el.hidden = !isOn(); });
  }

  return { isOn, applyNav, renderPage, renderLead, notificationsHtml, onNotifyClick, tick, accountToggleHtml, wireAccountToggle };
})();
