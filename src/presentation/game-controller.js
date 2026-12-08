'use strict';

/**
 * Main HemoCare Game Controller
 * Coordinates Title Screen, Save/Load Slots, Settings, Web Audio, Scene, and Engine.
 */
(() => {
  const byId = (id) => document.getElementById(id);
  const manifest = window.HemoManifest;
  const UI = window.HemoUI;
  const Audio = window.AudioManager;
  const Saves = window.SaveManager;
  const TitleFX = window.TitleSceneFX;

  TitleFX?.init(byId('title-fx-canvas'));
  TitleFX?.start();

  let game = new GameEngineFacade();
  let currentRoom = 'hub';
  let demo = null;
  let timer = null;
  let activeShift = false;
  let drawerMarkup = '';
  let noticeMarkup = '';
  let pressedPanel = null;
  let activeCase = '';
  let workZone = '';
  const pendingArrivals = [];
  let saveDialogMode = 'save';
  let lastAutosaveAt = 0;
  const selectedUnits = new Map();

  // Apply persisted settings
  const settings = Saves.loadSettings();
  const clockSpeeds = [0, 1, 2, 4];
  let clockSpeed = clockSpeeds.includes(settings.clockSpeed) ? settings.clockSpeed : 1;
  let lastRunningSpeed = clockSpeed || 1;
  Audio.configure(settings);

  const spriteController = new window.CharacterSprite(byId('character-slot'));
  const dialogue = new window.DialogueSystem({
    boxEl: byId('dialogue-box'),
    nameEl: byId('dialogue-name'),
    roleEl: byId('dialogue-role'),
    textEl: byId('dialogue-text'),
    nextHintEl: byId('dialogue-hint'),
    spriteController,
    workDialogue: byId('work-dialogue'),
    workSpeaker: byId('work-dialogue-speaker'),
    workText: byId('work-dialogue-text'),
  });
  dialogue.setSpeed(settings.textSpeed);

  const sceneRenderer = new window.SceneRenderer({
    bgEl: byId('scene-bg'),
    hotspotLayerEl: byId('scene-hotspots'),
    characterSlotEl: byId('character-slot'),
    titleEl: byId('room-title'),
    subtitleEl: byId('room-subtitle'),
    onHotspotClick: (spot, button) => {
      Audio.playSfx('click');
      if (spot.targetRoom) {
        travel(spot.targetRoom, spot.zone);
        return;
      }
      const line = manifest.dialogues[spot.dialogueKey];
      if (line) {
        document.querySelector('.scene-hotspot[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
        openWork(spot.label, '', spot.zone);
        sayLine(spot.dialogueKey);
      }
    },
    onCharacterClick: () => {
      Audio.playSfx('click');
      const room = manifest.rooms[currentRoom];
      if (currentRoom === 'donor' || currentRoom === 'ward') openWork();
      sayLine(`room_${room.id}`);
    },
  });

  function showToast(message, isError = false) {
    const dialog = ['save-load-dialog', 'work-dialog', 'clock-dialog'].find((id) => byId(id).open);
    const feedback = dialog ? byId(dialog + '-feedback')
      : byId('title-screen').classList.contains('hidden') ? null : byId('title-feedback');
    if (feedback) {
      feedback.textContent = message;
      feedback.classList.toggle('error', isError);
      return;
    }
    const toast = byId('game-toast');
    toast.textContent = message;
    toast.className = 'game-toast show' + (isError ? ' error' : '');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove('show'), 4000);
  }

  function updateAudioButton() {
    const s = Audio.getSettings();
    const btn = byId('btn-audio-toggle');
    if (btn) {
      btn.title = s.muted ? 'เปิดเสียง' : 'ปิดเสียง';
      btn.setAttribute('aria-pressed', s.muted ? 'false' : 'true');
    }
  }

  function sayLine(key, speaker, name, role) {
    const line = manifest.dialogues[key];
    if (line) dialogue.say(speaker || line.speaker, line.text, name, role);
  }

  function enterRoom(roomId, silent = false, lineKey = `room_${roomId}`) {
    if (!Object.hasOwn(manifest.rooms, roomId)) return;
    currentRoom = roomId;
    activeCase = '';
    workZone = '';
    for (const id of ['map-dialog', 'work-dialog']) {
      if (byId(id).open) byId(id).close();
    }
    if (!silent) Audio.playSfx('room');
    renderAll();
    sayLine(lineKey);
  }

  function travel(room, zone, caseId) {
    enterRoom(room, false, zone === 'stock' || caseId ? null : undefined);
    if (zone === 'stock') {
      openWork('คลังเลือด', '', 'stock');
      sayLine('labFridge');
    } else if (zone === 'lab-queue' || caseId) {
      openWork();
      if (caseId) chooseCase(caseId);
    }
  }

  function performAutosave() {
    if (!activeShift || demo) return;
    lastAutosaveAt = Date.now();
    const snap = game.getSnapshot();
    Saves.saveSlot('autosave', {
      engineSave: game.exportSave(),
      currentRoom,
      roomTitle: manifest.rooms[currentRoom].title,
      minuteLabel: UI.formatTime(snap.minute),
      doneCount: snap.metrics.done,
      clockSpeed,
    });
  }

  function renderAll() {
    const snapshot = game.getSnapshot();
    const counts = UI.getRoomCounts(snapshot);

    byId('clock').textContent = UI.formatTime(snapshot.minute);
    byId('shift-progress').max = snapshot.end;
    byId('shift-progress').value = snapshot.minute;
    byId('hud-done').textContent = `${snapshot.metrics.done}/${snapshot.totalOrders}`;
    byId('hud-kpi').textContent = `O− ${snapshot.kpi.oNegative} · C:T ${snapshot.kpi.ct?.toFixed(1) ?? '—'} · ฿${snapshot.kpi.expiredCost.toLocaleString('th-TH')}`;
    byId('hud-service').textContent = `บริการ ${Math.round(snapshot.kpi.axes.service * 100)}%`;
    document.querySelectorAll('#clock-dialog [data-action="policy"]').forEach((button) => {
      button.setAttribute('aria-pressed', String(snapshot.policy === button.dataset.value));
      button.disabled = snapshot.ended;
    });
    byId('clock-rate').textContent = snapshot.scenario === 'training'
      ? 'ที่ 1× โหมดฝึกใช้เวลา 4 วินาทีจริงต่อ 1 นาทีจำลอง'
      : 'ที่ 1× เวลาเดิน 2 นาทีจำลองต่อ 1 วินาทีจริง';
    byId('next-step-hint').textContent = UI.getNextStepHint(snapshot);

    document.querySelectorAll('[data-nav-room]').forEach((btn) => {
      if (btn.classList.contains('room-tab') && !btn.dataset.zone) {
        btn.setAttribute('aria-current', btn.dataset.navRoom === currentRoom ? 'page' : 'false');
      }
    });
    Object.entries(counts).forEach(([key, count]) => {
      const badge = byId(`badge-${key}`);
      if (badge) {
        badge.textContent = String(count);
        badge.classList.toggle('has-items', count > 0);
      }
    });

    sceneRenderer.renderRoom(manifest.rooms[currentRoom], counts);

    const drawer = byId('room-drawer');
    const panel = { hub: UI.renderHubPanel, donor: UI.renderDonorPanel, lab: UI.renderLabPanel, desk: UI.renderDeskPanel, ward: UI.renderWardPanel };
    const markup = panel[currentRoom](snapshot, selectedUnits, activeCase, workZone);
    if (pressedPanel?.element !== drawer && drawerMarkup !== markup) {
      const focused = document.activeElement;
      const key = (el) => [el.id, el.dataset.action, el.dataset.id, el.dataset.value, el.dataset.navRoom, el.dataset.case, el.dataset.unit].join('|');
      const focusKey = focused && drawer.contains(focused) ? key(focused) : null;
      drawer.innerHTML = markup;
      drawerMarkup = markup;
      if (focusKey) [...drawer.querySelectorAll('button, select')].find((el) => key(el) === focusKey)?.focus({ preventScroll: true });
    }
    const workCount = byId('work-count');
    const waiting = currentRoom === 'hub' ? Object.values(counts).reduce((sum, count) => sum + count, 0) : counts[currentRoom] || 0;
    workCount.textContent = String(waiting);
    workCount.hidden = waiting === 0;
    byId('btn-hub').hidden = currentRoom === 'hub';
    renderDemo(snapshot);
  }

  function renderDemo(snapshot = game.getSnapshot()) {
    if (!demo) return;
    const order = snapshot.orders.find((item) => item.id === window.HemoDemo.orderId);
    const workOpen = byId('work-dialog').open;
    const mapOpen = byId('map-dialog').open;
    const clockOpen = byId('clock-dialog').open;
    const step = window.HemoDemo.getStep({
      order, workOpen, mapOpen, clockOpen, activeCase, room: currentRoom,
      speed: clockSpeed, unit: selectedUnits.get(order.id),
    });
    const hints = [[workOpen, 'work'], [mapOpen, 'map'], [clockOpen, 'clock']];
    for (const [open, location] of hints) {
      const hint = byId(`demo-${location}-hint`);
      if (hint.textContent !== step.text) hint.textContent = step.text;
      hint.hidden = !open;
    }
    byId('demo-resume').hidden = !step.resumeInWork;
    byId('next-step-hint').textContent = step.text;
    const target = step.target && document.querySelector(step.target);
    if (demo.highlight !== target) {
      demo.highlight?.removeAttribute('data-demo-highlight');
      target?.setAttribute('data-demo-highlight', '');
      demo.highlight = target;
    }
    if (order.status === 'complete' && demo.finishTimer === null) {
      demo.finishTimer = setTimeout(() => byId('demo-complete').showModal(), 4500);
      setClockSpeed(0);
    }
  }

  function openWork(title = 'สมุดงาน', detail = '', zone = '') {
    activeCase = '';
    workZone = zone;
    byId('work-title').textContent = title;
    const description = byId('work-detail');
    description.textContent = detail;
    description.hidden = !detail;
    const dialog = byId('work-dialog');
    byId('work-dialog-feedback').textContent = '';
    byId('work-dialogue').hidden = true;
    dialog.dataset.room = currentRoom;
    dialog.dataset.caseOpen = 'false';
    renderAll();
    if (!dialog.open) dialog.showModal();
    renderDemo();
  }

  function chooseCase(id) {
    byId('work-dialog-feedback').textContent = '';
    activeCase = id;
    byId('work-dialog').dataset.caseOpen = String(Boolean(id));
    byId('work-detail').hidden = true;
    const snap = game.getSnapshot();
    const donor = currentRoom === 'donor' && snap.donors.find((item) => item.id === id);
    const patient = currentRoom === 'ward' && snap.orders.find((item) => item.id === id);
    const order = snap.orders.find((item) => item.id === id);
    byId('work-title').textContent = id ? `เคส ${id}` : 'สมุดงาน';
    const portrait = manifest.casePortraits[id];
    if (donor) sayLine('case_donor', portrait, donor.name, 'ผู้มาบริจาคเลือด');
    else if (patient) sayLine('case_patient', portrait, patient.name, 'ผู้ป่วยในหอ');
    else if (id && currentRoom === 'lab') sayLine('case_lab');
    else if (id && order) sayLine('case_order');
    else sayLine(`room_${currentRoom}`);
    renderAll();
    byId('room-drawer').querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }

  function resetNotice() {
    pendingArrivals.length = 0;
    renderNotice();
  }

  function renderNotice() {
    const stack = byId('arrival-stack');
    if (pressedPanel?.element === stack) return;
    const markup = [...pendingArrivals].reverse().map(([id, room, name]) =>
      `<button type="button" class="arrival-card" data-arrival="${id}" data-arrival-room="${room}">
        <span class="arrival-icon" aria-hidden="true">!</span>
        <span><strong>${name}</strong><span>${id}</span></span>
        <span aria-hidden="true">›</span>
      </button>`).join('');
    stack.hidden = !markup;
    if (noticeMarkup !== markup) {
      stack.innerHTML = markup;
      noticeMarkup = markup;
    }
  }

  function queueNotice(id, room, label) {
    const previous = pendingArrivals.findIndex(([caseId, caseRoom]) => caseId === id && caseRoom === room);
    if (previous !== -1) pendingArrivals.splice(previous, 1);
    pendingArrivals.push([id, room, label]);
  }

  function dispatchAction(command) {
    const before = game.getSnapshot();
    if (demo && !window.HemoDemo.allows(command, before.orders.find((item) => item.id === window.HemoDemo.orderId))) {
      if (command.type !== 'advance') showToast('เดโมนี้ใช้เคส P-201 และถุง RBC-010 กดตามกรอบขาวเพื่อไปต่อ', true);
      return;
    }
    const result = game.dispatch(command);
    if (!result.ok) {
      Audio.playSfx('error');
      showToast(result.message, true);
      if (game.getSnapshot() !== before) performAutosave();
      renderAll();
      return;
    }

    if (command.type !== 'advance') {
      Audio.playSfx('success');
      performAutosave();
    }

    if (result.message) showToast(result.message, false);

    const after = game.getSnapshot();
    const changedOrders = after.orders.filter((order) => !before.orders.some((old) => old.id === order.id && old.status === order.status));
    const newAlerts = changedOrders.filter((order) => order.status === 'alert');
    const arrivals = [];
    for (const donor of after.donors) {
      if (donor.at > before.minute) arrivals.push([donor.id, 'donor', 'ผู้บริจาคใหม่']);
    }
    for (const order of changedOrders) {
      if (order.at > before.minute) arrivals.push([order.id, 'desk', order.urgency === 'emergency' ? 'ใบขอฉุกเฉิน' : 'ใบขอเลือดใหม่']);
      if (order.status === 'ready' && command.type === 'advance') arrivals.push([order.id, 'desk', 'ใบขอพร้อมจ่าย']);
      if (order.status === 'issued') arrivals.push([order.id, 'ward', 'ถุงรอเริ่มใช้']);
    }
    if (arrivals.length) {
      for (const notice of arrivals) queueNotice(...notice);
      renderNotice();
      Audio.playSfx('notice');
      if (command.type === 'advance') performAutosave();
    }
    if (newAlerts.length) {
      Audio.playSfx('alert');
      for (const alert of newAlerts) queueNotice(alert.id, 'ward', 'เหตุเฝ้าระวัง');
      renderNotice();
      const activeAlert = currentRoom === 'ward' && newAlerts.find((item) => item.id === activeCase);
      if (activeAlert) {
        sayLine('case_alert', manifest.casePortraits[activeAlert.id], activeAlert.name, 'แจ้งเตือนจากหอผู้ป่วย');
      }
    }

    renderAll();
    if (command.type === 'advance' && Date.now() - lastAutosaveAt >= 3000) performAutosave();
    if (after.ended && !before.ended) {
      clearInterval(timer);
      timer = null;
      resetNotice();
      performAutosave();
      if (byId('title-screen').classList.contains('hidden') && !byId('debrief').open) openDebrief();
    }
  }

  function startClock() {
    clearInterval(timer);
    const snapshot = game.getSnapshot();
    const duration = snapshot.scenario === 'training' ? 4000 : 500;
    timer = snapshot.ended || clockSpeed === 0 ? null
      : setInterval(() => dispatchAction({ type: 'advance', value: 1 }), duration / clockSpeed);
  }

  function renderClockSpeed() {
    byId('clock-speed').textContent = clockSpeed === 0 ? 'พัก' : `${clockSpeed}×`;
    for (const button of document.querySelectorAll('[data-clock-speed]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.clockSpeed) === clockSpeed));
    }
  }

  function setClockSpeed(speed) {
    if (!clockSpeeds.includes(speed) || speed === clockSpeed) return;
    if (demo && speed !== 0 &&
        game.getSnapshot().orders.find((item) => item.id === window.HemoDemo.orderId).status !== 'monitoring') {
      showToast('เวลาในเดโมจะเริ่มเดินหลังยืนยันที่หอผู้ป่วย');
      return;
    }
    if (speed > 0) lastRunningSpeed = speed;
    clockSpeed = speed;
    if (!demo) Saves.saveSettings({ ...Saves.loadSettings(), clockSpeed });
    if (activeShift) startClock();
    renderClockSpeed();
    renderDemo();
  }

  // Title Screen
  function refreshTitleScreen() {
    const latest = Saves.getLatestSave();
    const contBtn = byId('title-continue');
    const contSub = byId('title-continue-sub');
    if (activeShift) {
      contBtn.disabled = false;
      contSub.textContent = `เวรปัจจุบัน · ${UI.formatTime(game.getSnapshot().minute)}`;
    } else if (latest) {
      contBtn.disabled = false;
      contSub.textContent = `${latest.roomTitle} · เวลา ${latest.minuteLabel} · สำเร็จ ${latest.doneCount} เคส`;
    } else {
      contBtn.disabled = true;
      contSub.textContent = 'ยังไม่มีบันทึกเกม';
    }
  }

  function startGameFromTitle() {
    Audio.ensureContext();
    Audio.startBgm();
    Audio.playSfx('start');
    TitleFX?.stop();
    byId('title-screen').classList.add('hidden');
    byId('game-viewport').inert = false;
    activeShift = true;
    if (timer === null) startClock();
    byId('btn-tasks').focus();
    if (game.getSnapshot().ended && !byId('debrief').open) openDebrief();
  }

  byId('title-new').addEventListener('click', () => {
    const scenario = document.querySelector('input[name="scenario"]:checked')?.value || 'training';
    game = new GameEngineFacade(scenario);
    if (scenario !== 'training') clockSpeed = 0;
    else if (clockSpeed === 0) clockSpeed = 1;
    renderClockSpeed();
    selectedUnits.clear();
    resetNotice();
    startClock();
    startGameFromTitle();
    enterRoom('hub', true, 'welcome');
    performAutosave();
  });

  byId('title-demo').addEventListener('click', () => {
    performAutosave();
    demo = { finishTimer: null, highlight: null, previousSpeed: clockSpeed };
    game = new GameEngineFacade('training');
    clockSpeed = 0;
    lastRunningSpeed = 1;
    renderClockSpeed();
    selectedUnits.clear();
    resetNotice();
    startClock();
    startGameFromTitle();
    enterRoom('hub', true, 'welcome');
  });

  byId('title-continue').addEventListener('click', () => {
    if (activeShift) return startGameFromTitle();
    const latest = Saves.getLatestSave();
    if (!latest) return;
    if (loadSlotData(latest)) {
      startGameFromTitle();
      performAutosave();
    }
  });

  byId('title-load').addEventListener('click', () => {
    Audio.ensureContext();
    openSaveLoadDialog('load');
  });

  byId('title-settings').addEventListener('click', () => {
    Audio.ensureContext();
    openSettingsDialog();
  });

  byId('title-help').addEventListener('click', () => byId('help-dialog').showModal());

  // Save / Load Dialog
  function restoreShift(engine, room, speed) {
    game = engine;
    clockSpeed = clockSpeeds.includes(speed) ? speed : 0;
    lastRunningSpeed = clockSpeed || 1;
    renderClockSpeed();
    selectedUnits.clear();
    const snapshot = game.getSnapshot();
    pendingArrivals.length = 0;
    if (!snapshot.ended) {
      for (const order of snapshot.orders) {
        if (order.status === 'alert') pendingArrivals.push([order.id, 'ward', 'เหตุเฝ้าระวัง']);
        if (order.status === 'issued') pendingArrivals.push([order.id, 'ward', 'ถุงรอเริ่มใช้']);
        if (order.status === 'ready') pendingArrivals.push([order.id, 'desk', 'ใบขอพร้อมจ่าย']);
      }
    }
    renderNotice();
    startClock();
    enterRoom(Object.hasOwn(manifest.rooms, room) ? room : 'hub', true);
  }

  function loadSlotData(slotData) {
    try {
      restoreShift(GameEngineFacade.fromSave(slotData.engineSave), slotData.currentRoom, slotData.clockSpeed);
      return true;
    } catch (error) {
      showToast(error.message.startsWith('บันทึกรุ่น') ? error.message : 'ไฟล์บันทึกไม่ถูกต้อง', true);
      return false;
    }
  }

  function renderSaveSlots() {
    const container = byId('save-slots-list');
    const slots = Saves.listSlots();
    container.innerHTML = slots.map((slot) => {
      const d = slot.data;
      const isAutosave = slot.id === 'autosave';
      const room = d && Object.hasOwn(manifest.rooms, d.currentRoom) ? manifest.rooms[d.currentRoom].title : 'โถงธนาคารเลือด';
      const meta = d
        ? `<strong>${room}</strong><small>เวลา ${/^\d{2}:\d{2}$/.test(d.minuteLabel) ? d.minuteLabel : '—'} · เคสสำเร็จ ${Number(d.doneCount) || 0} · ${new Date(d.savedAt).toLocaleString('th-TH')}</small>`
        : '<small>ช่องว่าง (Empty Slot)</small>';

      const btns = [];
      if (saveDialogMode === 'save' && !isAutosave) {
        btns.push(`<button type="button" class="game-btn primary" data-slot-save="${slot.id}">บันทึกทับ</button>`);
      }
      if (d) {
        btns.push(`<button type="button" class="game-btn ${saveDialogMode === 'load' ? 'primary' : ''}" data-slot-load="${slot.id}">โหลด</button>`);
        btns.push(`<button type="button" class="game-btn" data-slot-del="${slot.id}">ลบ</button>`);
      }

      return `
        <div class="save-slot-row">
          <div class="save-slot-info">
            <span class="code">${slot.label}</span>
            ${meta}
          </div>
          <div class="save-slot-actions">${btns.join('') || '<span class="empty-note">-</span>'}</div>
        </div>
      `;
    }).join('');
  }

  function openSaveLoadDialog(mode = 'save') {
    if (demo) {
      showToast('เดโมนำเสนอเริ่มใหม่ได้จากเมนูหลัก');
      return;
    }
    if (!activeShift) mode = 'load';
    saveDialogMode = mode;
    byId('save-load-dialog-feedback').textContent = '';
    byId('mode-tab-save').disabled = !activeShift;
    byId('btn-export-json').disabled = !activeShift;
    byId('save-load-title').textContent = mode === 'save' ? 'บันทึกเกม (Save Game)' : 'โหลดเกม (Load Game)';
    byId('mode-tab-save').setAttribute('aria-pressed', mode === 'save' ? 'true' : 'false');
    byId('mode-tab-load').setAttribute('aria-pressed', mode === 'load' ? 'true' : 'false');
    renderSaveSlots();
    byId('save-load-dialog').showModal();
  }

  byId('mode-tab-save').addEventListener('click', () => openSaveLoadDialog('save'));
  byId('mode-tab-load').addEventListener('click', () => openSaveLoadDialog('load'));

  byId('save-slots-list').addEventListener('click', (e) => {
    const saveId = e.target.dataset.slotSave;
    const loadId = e.target.dataset.slotLoad;
    const delId = e.target.dataset.slotDel;

    if (saveId) {
      const snap = game.getSnapshot();
      const saved = Saves.saveSlot(saveId, {
        engineSave: game.exportSave(),
        currentRoom,
        roomTitle: manifest.rooms[currentRoom].title,
        minuteLabel: UI.formatTime(snap.minute),
        doneCount: snap.metrics.done,
        clockSpeed,
      });
      if (!saved) {
        showToast('บันทึกเกมไม่สำเร็จ ลองส่งออกไฟล์ JSON เพื่อเก็บเวรนี้', true);
        return;
      }
      Audio.playSfx('success');
      showToast(`บันทึกเกมลงช่อง ${saveId.split('-')[1]} แล้ว`);
      renderSaveSlots();
      refreshTitleScreen();
    } else if (loadId) {
      const data = Saves.readSlot(loadId);
      if (data && loadSlotData(data)) {
        byId('save-load-dialog').close();
        startGameFromTitle();
        performAutosave();
        showToast(`โหลดเซฟเวลา ${UI.formatTime(game.getSnapshot().minute)} แล้ว`);
      }
    } else if (delId) {
      if (!Saves.deleteSlot(delId)) {
        showToast('ลบช่องบันทึกไม่สำเร็จ', true);
        return;
      }
      Audio.playSfx('click');
      renderSaveSlots();
      refreshTitleScreen();
    }
  });

  // JSON Export / Import inside Save/Load Modal
  byId('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([game.exportSave()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hemocare-save-${UI.formatTime(game.getSnapshot().minute).replace(':', '')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ส่งออกไฟล์ JSON เรียบร้อย');
  });

  byId('btn-import-json').addEventListener('click', () => byId('import-file').click());
  byId('import-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      restoreShift(GameEngineFacade.fromSave(await file.text()), 'hub', 0);
      byId('save-load-dialog').close();
      startGameFromTitle();
      performAutosave();
      showToast('นำเข้าไฟล์บันทึก JSON สำเร็จ');
    } catch (error) {
      showToast(error.message.startsWith('บันทึกรุ่น') ? error.message : 'ไฟล์ JSON ไม่ถูกต้อง', true);
    }
    event.target.value = '';
  });

  // Settings Dialog
  function renderVolumeMeters() {
    for (const id of ['set-bgm', 'set-sfx']) {
      const input = byId(id);
      const percent = `${input.value}%`;
      byId(`${id}-val`).textContent = percent;
      input.style.setProperty('--level', percent);
    }
  }

  function openSettingsDialog() {
    const s = Audio.getSettings();
    byId('set-bgm').value = Math.round(s.bgmVolume * 100);
    byId('set-sfx').value = Math.round(s.sfxVolume * 100);
    renderVolumeMeters();
    byId('set-mute').checked = s.muted;
    const speeds = [...byId('set-text-speed').querySelectorAll('input')];
    const choice = speeds.find((input) => Number(input.value) === dialogue.textSpeed) ||
      speeds.find((input) => input.defaultChecked);
    choice.checked = true;
    byId('settings-dialog').showModal();
  }

  function syncSettingsFromUI() {
    const bgmVolume = Number(byId('set-bgm').value) / 100;
    const sfxVolume = Number(byId('set-sfx').value) / 100;
    const muted = byId('set-mute').checked;
    const textSpeed = Number(byId('set-text-speed').querySelector('input:checked').value);

    renderVolumeMeters();

    Audio.configure({ bgmVolume, sfxVolume, muted });
    dialogue.setSpeed(textSpeed);
    Saves.saveSettings({ bgmVolume, sfxVolume, muted, textSpeed, clockSpeed: demo ? Saves.loadSettings().clockSpeed : clockSpeed });
    updateAudioButton();
  }

  ['set-bgm', 'set-sfx'].forEach((id) => byId(id).addEventListener('input', syncSettingsFromUI));
  ['set-mute', 'set-text-speed'].forEach((id) => byId(id).addEventListener('change', syncSettingsFromUI));

  // Backlog Dialog
  function openBacklogDialog() {
    const list = byId('backlog-list');
    const items = dialogue.getHistory().slice().reverse();
    list.innerHTML = items.length
      ? items.map((h) => `<li><div><strong>${h.speaker}</strong><small>${h.at}</small></div><p>${h.text}</p></li>`).join('')
      : '<p class="empty-note">ยังไม่มีประวัติบทสนทนา</p>';
    byId('backlog-dialog').showModal();
  }

  function openDebrief() {
    byId('debrief-content').innerHTML = UI.renderDebriefHtml(game.getSnapshot());
    byId('debrief').showModal();
  }

  // Event Delegation
  document.addEventListener('click', (event) => {
    const arrival = event.target.closest('[data-arrival]');
    if (arrival) {
      const index = pendingArrivals.findIndex(([id, room]) => id === arrival.dataset.arrival && room === arrival.dataset.arrivalRoom);
      if (index === -1) return;
      const [[id, room]] = pendingArrivals.splice(index, 1);
      renderNotice();
      travel(room, '', id);
      return;
    }

    const navBtn = event.target.closest('[data-nav-room]');
    if (navBtn) {
      travel(navBtn.dataset.navRoom, navBtn.dataset.zone, navBtn.dataset.navCase);
      return;
    }

    const caseButton = event.target.closest('[data-case]');
    if (caseButton) return chooseCase(caseButton.dataset.case);

    const unitButton = event.target.closest('[data-unit][data-order]');
    if (unitButton) {
      selectedUnits.set(unitButton.dataset.order, unitButton.dataset.unit);
      renderAll();
      return;
    }

    const speedButton = event.target.closest('[data-clock-speed]');
    if (speedButton) {
      setClockSpeed(Number(speedButton.dataset.clockSpeed));
      byId('clock-dialog').close();
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (actionEl) {
      const type = actionEl.dataset.action;
      const id = actionEl.dataset.id || null;
      let value = actionEl.dataset.value || '';
      if (type === 'reserve' || type === 'reserve-training') value = selectedUnits.get(id) || '';
      else if (type === 'advance') value = Number(value);
      dispatchAction({ type, id, value });
    }
  });

  // Top & VN Quick Controls
  byId('btn-audio-toggle').addEventListener('click', () => {
    Audio.ensureContext();
    const cur = Audio.getSettings();
    const nextMuted = !cur.muted;
    Audio.configure({ muted: nextMuted });
    Saves.saveSettings({ ...cur, textSpeed: dialogue.textSpeed, muted: nextMuted, clockSpeed: demo ? Saves.loadSettings().clockSpeed : clockSpeed });
    updateAudioButton();
    if (!nextMuted) {
      Audio.startBgm();
      Audio.playSfx('click');
    }
  });

  function returnToTitle() {
    dialogue.stop?.();
    performAutosave();
    if (demo) {
      clearTimeout(demo.finishTimer);
      demo.highlight?.removeAttribute('data-demo-highlight');
      clockSpeed = demo.previousSpeed;
      demo = null;
      activeShift = false;
      activeCase = '';
      clearInterval(timer);
      timer = null;
      for (const id of ['demo-complete', 'work-dialog', 'map-dialog', 'clock-dialog']) {
        if (byId(id).open) byId(id).close();
      }
      for (const id of ['demo-work-hint', 'demo-map-hint', 'demo-clock-hint', 'demo-resume']) byId(id).hidden = true;
      resetNotice();
      renderClockSpeed();
    }
    byId('title-feedback').textContent = '';
    refreshTitleScreen();
    TitleFX?.start();
    byId('title-screen').classList.remove('hidden');
    byId('game-viewport').inert = true;
    byId(byId('title-continue').disabled ? 'title-new' : 'title-continue').focus();
  }
  byId('btn-title-menu').addEventListener('click', returnToTitle);
  byId('demo-exit').addEventListener('click', returnToTitle);
  byId('demo-complete').addEventListener('cancel', (event) => event.preventDefault());
  byId('demo-resume').addEventListener('click', () => setClockSpeed(1));

  byId('vn-save').addEventListener('click', () => openSaveLoadDialog('save'));
  byId('vn-load').addEventListener('click', () => openSaveLoadDialog('load'));
  byId('vn-log').addEventListener('click', openBacklogDialog);
  byId('vn-settings').addEventListener('click', openSettingsDialog);
  byId('vn-summary').addEventListener('click', openDebrief);
  byId('btn-clock').addEventListener('click', () => {
    byId('clock-dialog-feedback').textContent = '';
    byId('clock-dialog').showModal();
    renderDemo();
  });
  byId('btn-hub').addEventListener('click', () => enterRoom('hub'));
  byId('btn-map').addEventListener('click', () => {
    byId('map-dialog').showModal();
    renderDemo();
  });
  for (const id of ['map-dialog', 'clock-dialog']) byId(id).addEventListener('close', () => renderDemo());
  byId('btn-tasks').addEventListener('click', () => openWork());
  byId('work-dialogue-replay').addEventListener('click', () => dialogue.replay?.());
  byId('work-dialog').addEventListener('close', () => {
    if (byId('work-dialog').open) return;
    document.querySelector('.scene-hotspot[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    if (activeCase) chooseCase('');
    renderDemo();
  });

  // Keep the actual press target mounted until the browser delivers its click.
  document.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const element = event.target.closest('#room-drawer, #arrival-stack');
    if (element) pressedPanel = { element, pointerId: event.pointerId };
  });
  function releasePanel(event) {
    if (!pressedPanel || (event.pointerId !== undefined && event.pointerId !== pressedPanel.pointerId)) return;
    const press = pressedPanel;
    setTimeout(() => {
      if (pressedPanel !== press) return;
      pressedPanel = null;
      renderAll();
      renderNotice();
    }, 0);
  }
  window.addEventListener('pointerup', releasePanel);
  window.addEventListener('pointercancel', releasePanel);
  window.addEventListener('blur', releasePanel);
  window.addEventListener('pagehide', performAutosave);
  document.addEventListener('click', (event) => {
    if (!pressedPanel?.element.contains(event.target)) return;
    pressedPanel = null;
    setTimeout(() => { renderAll(); renderNotice(); }, 0);
  }, true);

  // Native dialogs retarget backdrop clicks to the dialog. Check both ends of
  // the click so selecting text or dragging a scrollbar out of the panel is safe.
  for (const dialog of document.querySelectorAll('dialog')) {
    if (dialog.id === 'demo-complete') continue;
    let downOnBackdrop = false;
    const onBackdrop = (event) => {
      if (event.target !== dialog) return false;
      const rect = dialog.getBoundingClientRect();
      return event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom;
    };
    dialog.addEventListener('pointerdown', (event) => {
      downOnBackdrop = event.button === 0 && onBackdrop(event);
    });
    dialog.addEventListener('pointercancel', () => { downOnBackdrop = false; });
    dialog.addEventListener('click', (event) => {
      const dismiss = downOnBackdrop && onBackdrop(event);
      downOnBackdrop = false;
      if (dismiss && dialog.open) dialog.close();
    });
  }

  // Keyboard shortcuts (1-5 to switch rooms)
  let holdingS = false;
  window.addEventListener('blur', () => { holdingS = false; });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'KeyS') holdingS = false;
  });
  window.addEventListener('keydown', (event) => {
    if (byId('demo-complete').open) return;
    const editing = event.target.matches?.('select, input, textarea, [contenteditable]');
    if (event.code === 'KeyP' && !editing && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey &&
        activeShift && !game.getSnapshot().ended && byId('title-screen').classList.contains('hidden')) {
      event.preventDefault();
      setClockSpeed(clockSpeed ? 0 : lastRunningSpeed);
      return;
    }
    if (event.code === 'KeyS' && !editing) holdingS = true;
    if ((event.key === 'F4' || (!editing && holdingS && event.key === '4')) &&
        !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      if (!event.repeat && !document.querySelector('dialog[open]')) openSettingsDialog();
      return;
    }
    if (editing) return;
    if (!byId('title-screen').classList.contains('hidden')) return;
    if (document.querySelector('dialog[open]:not(#map-dialog)')) return;
    const roomMap = { '1': 'hub', '2': 'donor', '3': 'lab', '4': 'desk', '5': 'ward' };
    if (roomMap[event.key]) enterRoom(roomMap[event.key]);
  });

  window.__hemoGame = {
    getRoom: () => currentRoom,
    enterRoom,
    getSnapshot: () => game.getSnapshot(),
  };

  updateAudioButton();
  renderClockSpeed();
  refreshTitleScreen();
  renderAll();
  spriteController.mount(manifest.rooms[currentRoom].speaker);
})();
