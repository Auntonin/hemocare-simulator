'use strict';

/**
 * UI Components for HemoCare Full-Screen Multi-Room Interface
 * Renders Room Panels, Hub Overview, Next-Step Guide, and Debrief Summary.
 */
window.HemoUI = (function () {
  const PRODUCT = { RBC: 'เม็ดเลือดแดง', PLT: 'เกล็ดเลือด', FFP: 'พลาสมา' };
  const URGENCY_RANK = { emergency: 0, urgent: 1, routine: 2, elective: 3 };
  const ORDER_STATUS = {
    waiting: 'รอเลือกถุง',
    testing: 'กำลังตรวจ',
    ready: 'พร้อมจ่าย',
    issued: 'รอยืนยันข้างเตียง',
    monitoring: 'กำลังเฝ้าระวัง',
    alert: 'พบเหตุผิดปกติ',
    escalated: 'ส่งต่อแล้ว',
    complete: 'เสร็จสิ้น',
    missed: 'พลาดกำหนด',
    reviewed: 'ทบทวน PBM แล้ว',
    'type-screen': 'ส่ง Type & Screen แล้ว',
  };
  const UNIT_STATUS = {
    available: 'พร้อมใช้',
    reserved: 'จองแล้ว',
    quarantined: 'กักรอผลตรวจ',
    issued: 'จ่ายแล้ว',
    used: 'เริ่มใช้แล้ว',
    discarded: 'คัดออก',
    expired: 'หมดอายุ',
  };
  const DONOR_STATUS = {
    waiting: 'รอคัดกรอง',
    rechecking: 'รอผลวัดซ้ำ',
    deferred: 'เลื่อนบริจาคแล้ว',
    collected: 'เก็บถุงแล้ว',
  };

  function formatTime(minute) {
    const absolute = minute + 480;
    const dayOffset = Math.floor(absolute / 1440);
    const time = String(Math.floor(absolute / 60) % 24).padStart(2, '0') + ':' + String(absolute % 60).padStart(2, '0');
    return dayOffset > 0 ? `วันที่ ${dayOffset + 1} ${time}` : time;
  }

  function bloodType({ group, rh }) {
    return group == null ? 'ยังไม่ทราบหมู่' : group + (rh ?? '');
  }

  function expiryTime(minute, now) {
    const days = Math.floor((minute - now) / 1440);
    return days > 0 ? `อีก ${days} วัน` : formatTime(minute);
  }

  function tag(label, status) {
    return `<span class="tag ${status}">${label}</span>`;
  }

  function actionBtn(type, id, label, value = '', primary = false, disabled = false) {
    return `<button type="button" class="game-btn ${primary ? 'primary' : ''}" data-action="${type}" data-id="${id}" data-value="${value}"${disabled ? ' disabled' : ''}>${label}</button>`;
  }

  function caseChoice(id, label, status) {
    return `<button type="button" class="vn-choice" data-case="${id}">
      <span>${label}</span><small>${id} · ${status}</small>
    </button>`;
  }

  function caseBack() {
    return '<button type="button" class="vn-choice vn-choice-back" data-case="">← กลับไปเลือกเคส</button>';
  }

  function getRoomCounts(snapshot) {
    if (snapshot.ended) return { donor: 0, lab: 0, desk: 0, ward: 0 };
    return {
      donor: snapshot.donors.filter((d) => d.status === 'waiting' || ['check', 'ready'].includes(d.recovery)).length,
      lab: snapshot.collections.filter((c) => c.status === 'queued').length,
      desk: snapshot.orders.filter((o) => ['waiting', 'ready'].includes(o.status)).length,
      ward: snapshot.orders.filter((o) => ['issued', 'alert'].includes(o.status)).length,
    };
  }

  function getNextStepHint(snapshot) {
    if (snapshot.ended) return 'จบเวรเช้าแล้ว กด "ดูสรุปเวร" เพื่อตรวจสอบผลการปฏิบัติงาน';
    const counts = getRoomCounts(snapshot);
    if (counts.ward > 0) return 'หอผู้ป่วยมีเคสรอดูแล';
    if (counts.desk > 0) return 'โต๊ะจ่ายเลือดมีใบขอรออยู่';
    if (counts.lab > 0) return 'ห้องแล็บมีงานรออยู่';
    if (counts.donor > 0) return 'มีผู้บริจาครอคัดกรอง';
    return 'กำลังรอผลตรวจหรือเคสถัดไป';
  }

  function renderHubPanel(snapshot) {
    const counts = getRoomCounts(snapshot);
    const rooms = [
      { id: 'donor', num: '01', name: 'ห้องรับบริจาคเลือด', desc: 'คัดกรองผู้บริจาคและเก็บถุงเลือด', count: counts.donor },
      { id: 'lab', num: '02', name: 'ห้องแล็บและคลังเลือด', desc: 'ปั่นแยกส่วนและตรวจคลัง Cold-Chain', count: counts.lab },
      { id: 'desk', num: '03', name: 'โต๊ะจ่ายเลือด', desc: 'ตรวจความเข้ากันและจ่ายตามใบขอ', count: counts.desk },
      { id: 'ward', num: '04', name: 'หอผู้ป่วย', desc: 'ยืนยันข้างเตียงและเฝ้าระวังอาการ', count: counts.ward },
    ];

    const roomCards = rooms.map((r) => `
      <button type="button" class="hub-room-card ${r.count > 0 ? 'has-task' : ''}" data-nav-room="${r.id}">
        <div class="hub-room-meta">
          <span class="code">ROOM ${r.num}</span>
          <strong>${r.name}</strong>
          <small>${r.desc}</small>
        </div>
        <span class="hub-room-badge ${r.count > 0 ? 'active' : ''}">${r.count > 0 ? `${r.count} งานรอ` : 'พร้อม'}</span>
      </button>
    `).join('');

    const recentLog = snapshot.activity.slice(0, 5).map((item) => `
      <li><time>${formatTime(item.at)}</time><span>${item.message}</span></li>
    `).join('');

    return `
      <div class="drawer-head">
        <h2>ภาพรวมเวร (08:00 – ${formatTime(snapshot.end)})</h2>
        <p>เลือกห้องด้านล่างหรือคลิกจุดบนแผนผังเพื่อเข้าปฏิบัติงาน</p>
      </div>
      <div class="hub-room-list">${roomCards}</div>
      <div class="drawer-section">
        <h3>เหตุการณ์ล่าสุด</h3>
        <ol class="compact-timeline">${recentLog}</ol>
      </div>
    `;
  }

  function renderDonorPanel(snapshot, selectedUnits, activeCase, zone) {
    const recoveryOnly = zone === 'donor-recovery';
    const donors = recoveryOnly ? snapshot.donors.filter((donor) => donor.recovery) : snapshot.donors;
    const cards = donors.map((donor) => {
      if (!activeCase) return caseChoice(donor.id, donor.name, donor.recovery === 'check' ? 'รอตรวจหลังบริจาค'
        : donor.recovery === 'ready' ? 'พร้อมประเมินหลังพัก' : donor.recovery === 'resting' ? 'กำลังพัก' : DONOR_STATUS[donor.status]);
      if (activeCase !== donor.id) return '';
      const options = !snapshot.ended && donor.status === 'waiting'
        ? `<div class="actions">
            ${actionBtn('screen', donor.id, 'เก็บ 350 mL', '350')}
            ${actionBtn('screen', donor.id, 'เก็บ 450 mL', '450', true)}
            ${actionBtn('screen', donor.id, 'ส่งวัดซ้ำ', 'recheck')}
            ${actionBtn('screen', donor.id, 'เลื่อนบริจาค', 'defer')}
            ${actionBtn('screen', donor.id, 'งดถาวร', 'permanent')}
            ${actionBtn('screen', donor.id, 'เก็บ 450 mL · งดผลิตเกล็ดเลือด', 'exclude')}
          </div>`
        : '';

      const history = [donor.cancer && 'มะเร็ง', donor.hiv && 'HIV', donor.hbv && 'HBV',
        donor.insulin && 'ใช้อินซูลิน', donor.uncontrolled && 'โรคประจำตัวควบคุมไม่ได้',
        donor.procedureLabel && `${donor.procedureLabel} · ${donor.procedureDays} วันก่อน`].filter(Boolean);
      const recovery = {
        check: `ความดันหลังบริจาค ${donor.postSystolic}/${donor.postDiastolic}`,
        resting: `พักถึง ${formatTime(donor.recoveryAt)}`,
        ready: 'พักครบแล้ว พร้อมประเมินก่อนกลับ',
        incident: 'เกิดเหตุหน้ามืด',
        done: 'เสร็จสิ้นการดูแลหลังบริจาค',
      }[donor.recovery];

      return `
        <article class="case-card">
          <div class="case-top">
            <div>
              <span class="code">${donor.id}</span>
              <h3>${donor.name} <span class="blood-pill">${bloodType(donor)}</span></h3>
            </div>
            ${tag(DONOR_STATUS[donor.status], donor.status)}
          </div>
          <div class="vitals-row">
            <span>อายุ ${donor.age} ปี</span>
            <span>น้ำหนัก ${donor.weight} กก.</span>
            <span>ยินยอม: ${donor.consent ? 'มี' : 'ไม่มี'}</span>
            <span>${donor.sex === 'F' ? 'หญิง' : 'ชาย'} · Hb ${donor.hb} g/dL</span>
            <span>BP ${donor.systolic}/${donor.diastolic} · ชีพจร ${donor.pulse}/นาที</span>
            <span>${donor.temperature} °C</span>
          </div>
          <p class="case-note">${donor.firstTime ? 'บริจาคครั้งแรก' : `บริจาคครั้งล่าสุด ${donor.daysSinceDonation} วันก่อน`}
            · นอน ${donor.sleep} ชม. · ดื่มแอลกอฮอล์ ${donor.alcoholHours} ชม. ก่อน · สูบบุหรี่ ${donor.smokingHours} ชม. ก่อน
            · ยาปฏิชีวนะ ${donor.antibioticDays} วันก่อน · NSAID ${donor.nsaidDays} วันก่อน · อาหารไขมันสูง ${donor.highFatHours} ชม. ก่อน
            ${history.length ? `· ประวัติ ${history.join(' / ')}` : ''}
          </p>
          ${donor.status === 'rechecking' ? `<p>วัดซ้ำได้เวลา ${formatTime(donor.readyAt)}</p>` : ''}
          ${recovery ? `<p>${recovery}</p>` : ''}
          ${options}
          ${!snapshot.ended && ['check', 'ready'].includes(donor.recovery) ? `<div class="actions">
            ${donor.recovery === 'check' ? actionBtn('recover', donor.id, 'พักและดื่มน้ำ 10 นาที', 'rest') : ''}
            ${actionBtn('recover', donor.id, 'เสร็จสิ้นการดูแล', 'discharge')}
          </div>` : ''}
        </article>
      `;
    });

    return `
      <div class="drawer-head">
        <h2>${recoveryOnly ? 'ดูแลหลังบริจาค' : 'คิวผู้บริจาคเลือด'}</h2>
        <p>${recoveryOnly ? 'เลือกผู้บริจาคเพื่อดูความดันและสถานะการพัก' : 'ตรวจสอบข้อมูลผู้บริจาคและเลือกวิธีดำเนินการ'}</p>
      </div>
      ${cards.join('') || `<p class="empty-note">${recoveryOnly ? 'ยังไม่มีผู้บริจาคที่เก็บเลือดแล้ว' : 'ยังไม่มีผู้บริจาคในคิว'}</p>`}
      ${activeCase ? caseBack() : ''}
    `;
  }

  function renderLabPanel(snapshot, selectedUnits, activeCase, zone) {
    const queue = snapshot.collections.map((record) => {
      const statusLabel = {
        queued: 'รอแยกส่วน',
        testing: `ผลพร้อม ${formatTime(record.readyAt)}`,
        cleared: 'เข้าคลังแล้ว',
        rejected: 'ผลตรวจไม่ผ่าน',
      }[record.status];

      if (!activeCase) return `<li>${caseChoice(record.id, 'ถุงจากจุดรับบริจาค', statusLabel)}</li>`;
      if (activeCase !== record.id) return '';

      return `
        <li class="lab-queue-item">
          <div>
            <strong>${record.id}</strong>
            <small>${bloodType(record)} · ${record.volume} mL</small>
            <small>เก็บ ${formatTime(record.collectedAt)} · แยก PLT/FFP ได้ถึง ${formatTime(record.processBy)}</small>
          </div>
          <div>
            ${record.status === 'queued' && !snapshot.ended
              ? `<div class="actions">
                ${actionBtn('process', record.id, 'แยกส่วน · SAGM', 'SAGM', true)}
                ${actionBtn('process', record.id, 'แยกส่วน · CPDA-1', 'CPDA-1')}
                ${actionBtn('process', record.id, `กรองเม็ดเลือดขาว${snapshot.minute < record.filtrationAt ? ` · เปิด ${formatTime(record.filtrationAt)}` : ''}`,
                  'ldprc', false, snapshot.minute < record.filtrationAt)}
              </div>`
              : tag(statusLabel, record.status)}
          </div>
        </li>
      `;
    }).join('');

    const shelves = [
      ...Object.keys(PRODUCT).map((kind) => ({ kind, ...snapshot.zones[kind] })),
      { kind: 'FFP', thawed: true, name: 'ชั้นเย็น · พลาสมาละลายแล้ว', label: '2–6 °C' },
    ];
    const cabinets = shelves.map(({ kind, thawed = false, ...storage }) => {
      const units = snapshot.units.filter((u) => u.kind === kind && (u.thawedAt != null) === thawed);
      return `
        <div class="cabinet-box">
          <h4>${storage.name} <span class="code">${kind}</span></h4>
          <p class="case-note">${storage.temperature != null ? `${storage.temperature} °C · เกณฑ์ ` : ''}${storage.label}
            ${kind === 'PLT' ? (storage.agitating ? ' · เครื่องเขย่าทำงาน' : ' · เครื่องเขย่าหยุด') : ''}</p>
          ${kind === 'PLT' && !storage.agitating && !snapshot.ended ? actionBtn('repair', '', 'ซ่อมเครื่องเขย่า') : ''}
          ${units.length
            ? `<ul class="unit-list">${units.map((u) => `
                <li>
                  <div><strong>${u.id}</strong> <small>${bloodType(u)} · ใช้ก่อน ${expiryTime(u.expiresAt, snapshot.minute)}
                    ${u.thawedAt != null ? ' · ละลายแล้ว เก็บ 2–6 °C' : ''}
                    ${u.irradiated ? ' · ฉายรังสีแล้ว' : ''}${u.leukodepleted ? ' · กรองแล้ว' : ''}</small></div>
                  ${tag(UNIT_STATUS[u.status], u.status)}
                  ${u.status === 'available' && !snapshot.ended && kind === 'FFP' && u.thawedAt == null ? actionBtn('thaw', u.id, 'ละลาย') : ''}
                  ${u.status === 'available' && !snapshot.ended && kind === 'RBC' && !u.irradiated ? actionBtn('irradiate', u.id, 'ฉายรังสี') : ''}
                </li>`).join('')}</ul>`
            : '<p class="empty-note">ยังไม่มีถุงในตู้</p>'}
        </div>
      `;
    }).join('');

    return `
      <div class="drawer-head">
        <h2>ห้องแล็บและคลังเลือด</h2>
        <p>ปั่นแยกส่วนถุงเลือด และตรวจสอบสต็อกตามชนิด</p>
      </div>
      ${zone === 'stock' ? '' : `<div class="case-card">
        <h3>ถุงรอแยกส่วนและผลตรวจ</h3>
        <p class="case-note">กักถุงระหว่างตรวจ HIV, HBV, HCV และซิฟิลิส · ผลตรวจในเกมออกหลัง 20 นาที</p>
        ${queue ? `<ul class="lab-queue-list">${queue}</ul>` : '<p class="empty-note">ยังไม่มีถุงส่งมาจากห้องรับบริจาค</p>'}
        ${activeCase ? caseBack() : ''}
      </div>`}
      ${zone === 'stock' ? `<button type="button" class="vn-choice" data-nav-room="lab" data-zone="lab-queue">← คิวปั่นแยกและผลตรวจ</button>
        <p class="case-note">ในภาพตู้เย็น ถุงสีแดงคือเม็ดเลือดแดง ถุงสีเหลืองคือพลาสมาที่ละลายแล้ว</p>
        <div class="cabinet-stack">${cabinets}</div>
        ${snapshot.replenishAt !== null ? `<p>ของเติมคลังจะมาถึง ${formatTime(snapshot.replenishAt)}</p>` :
          !snapshot.ended && !snapshot.units.some((u) => u.id === 'RBC-900') ? actionBtn('replenish', '', 'ขอเติมคลัง') : ''}`
        : '<button type="button" class="vn-choice" data-nav-room="lab" data-zone="stock">เปิดคลังเลือด</button>'}
    `;
  }

  function renderDeskPanel(snapshot, selectedUnits, activeCase) {
    const orders = snapshot.orders.filter((o) => o.id === activeCase ||
      ['waiting', 'testing', 'ready', 'missed', 'reviewed', 'type-screen'].includes(o.status))
      .sort((a, b) => URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency] || a.due - b.due);
    const available = snapshot.units.filter((u) => u.status === 'available');

    const cards = orders.map((order) => {
      if (!activeCase) return caseChoice(order.id, order.name, ORDER_STATUS[order.status]);
      if (activeCase !== order.id) return '';
      const units = available.filter((u) => u.kind === order.kind && (u.kind !== 'FFP' || u.thawedAt != null));
      const selected = units.find((unit) => unit.id === selectedUnits.get(order.id));
      let controls = '';
      if (!snapshot.ended && order.status === 'waiting' && units.length) {
        const choices = units.map((u) => `
          <button type="button" class="vn-choice unit-choice" data-order="${order.id}" data-unit="${u.id}"
             aria-pressed="${selected?.id === u.id}">
            <span>${u.id} · ${u.kind} ${bloodType(u)}${u.id === order.recommended ? ' · แนะนำ' : ''}</span>
            <small>ใช้ก่อน ${expiryTime(u.expiresAt, snapshot.minute)} · อายุถุง ${Math.floor(u.ageHours)} ชม.</small>
          </button>
        `).join('');
        controls = `
          <div class="actions">
            <div class="unit-choices" role="group" aria-label="เลือกถุงเลือด">${choices}</div>
            ${!selected ? '<p class="case-note">เลือกถุงก่อนจอง</p>' : ''}
            ${actionBtn('reserve', order.id, order.test ? 'จองและตรวจ' : 'จองสำหรับจ่ายฉุกเฉิน', '', true, !selected)}
            ${snapshot.scenario === 'emergency' && order.urgency === 'routine' && order.kind === 'RBC'
              ? actionBtn('reserve-training', order.id, 'จำลองเหตุจากถุงที่ไม่ตรงเกณฑ์', '', false, !selected) : ''}
          </div>
        `;
      } else if (!snapshot.ended && order.status === 'ready') {
        controls = `<div class="actions">${actionBtn('issue', order.id, 'จ่ายให้หอผู้ป่วย', '', true)}</div>`;
      } else if (order.status === 'waiting' && !units.length) {
        controls = order.kind === 'FFP' && available.some((u) => u.kind === 'FFP')
          ? '<p class="case-note">พลาสมายังแช่แข็งอยู่ ต้องละลายก่อนจอง</p><button type="button" class="vn-choice" data-nav-room="lab" data-zone="stock">ไปคลังเลือด</button>'
          : '<p class="empty-note">ขณะนี้ไม่มีถุงชนิดที่ต้องการพร้อมใช้ในคลัง</p>';
      } else if (order.issuedAt != null) {
        controls = `<button type="button" class="vn-choice" data-nav-room="ward" data-nav-case="${order.id}">ไปดูเคสที่หอผู้ป่วย →</button>`;
      }
      if (!snapshot.ended && order.status === 'waiting') {
        controls += `<div class="actions">
          ${order.kind === 'RBC' && order.hb != null ? actionBtn('pbm', order.id, 'ทบทวน PBM') : ''}
          ${order.urgency === 'elective' ? actionBtn('type-screen', order.id, 'เลือก Type &amp; Screen') : ''}
        </div>`;
      }

      return `
        <article class="case-card">
          <div class="case-top">
            <div>
              <span class="code">${order.id}</span>
              <h3>${order.name} <span class="blood-pill">${bloodType(order)}</span></h3>
            </div>
            ${tag(ORDER_STATUS[order.status], order.status)}
          </div>
          <p class="case-note">
            ต้องการ <strong>${PRODUCT[order.kind]} (${order.kind})</strong> · ${{
              emergency: 'ฉุกเฉิน', urgent: 'เร่งด่วน', routine: 'ปกติ', elective: 'ผ่าตัดนัดหมาย',
            }[order.urgency]} · จ่ายก่อน ${formatTime(order.due)}
            ${order.unitId ? ` · ถุง ${order.unitId}` : ''}
            ${order.status === 'testing' ? ` · ผลพร้อม ${formatTime(order.readyAt)}` : ''}
            ${order.releaseAt != null ? ` · CRP ถึง ${formatTime(order.releaseAt)}` : ''}
            ${order.hb != null ? ` · Hb ${order.hb} g/dL${order.stable ? ' · อาการคงที่' : ''}` : ''}
            ${order.probability != null ? ` · โอกาสใช้เลือด ${order.probability * 100}% · C:T เดิม ${order.historicalCt}` : ''}
            ${order.profile === 'neonatal' ? ' · ต้องการถุงใหม่ฉายรังสี' : ''}
            ${order.profile === 'tdt' ? ` · ต้องการถุงกรองและไม่มีแอนติเจน ${order.antibody}` : ''}
          </p>
          ${controls}
        </article>
      `;
    });

    return `
      <div class="drawer-head">
        <h2>โต๊ะจ่ายเลือด</h2>
        <p>เลือกถุงที่เข้ากันได้กับใบขอ แล้วจ่ายเมื่อผล Crossmatch พร้อม</p>
      </div>
      ${!activeCase && !snapshot.ended ? `<div class="actions">
        ${Object.entries({ fifo: 'FIFO', threshold: 'ตามอายุคงเหลือ', age: 'แยกตามอายุถุง' })
          .map(([value, label]) => actionBtn('policy', '', label, value, snapshot.policy === value)).join('')}
      </div>` : ''}
      ${cards.join('') || '<p class="empty-note">ขณะนี้ไม่มีใบขอเลือดค้างที่โต๊ะจ่าย</p>'}
      ${activeCase ? caseBack() : ''}
    `;
  }

  function renderWardPanel(snapshot, selectedUnits, activeCase) {
    const orders = snapshot.orders.filter((o) => o.issuedAt != null || ['issued', 'monitoring', 'alert', 'escalated', 'complete'].includes(o.status));
    const cards = orders.map((order) => {
      if (!activeCase) return caseChoice(order.id, order.name, ORDER_STATUS[order.status]);
      if (activeCase !== order.id) return '';
      const controls = snapshot.ended
        ? ''
        : order.status === 'issued'
          ? actionBtn('start', order.id, 'ยืนยันตัวตนและเริ่มให้เลือด', '', true)
          : order.status === 'alert'
            ? actionBtn('alert', order.id, 'หยุดให้เลือด', 'stop') +
              actionBtn('alert', order.id, 'ให้สารน้ำ Normal Saline ในเคสจำลอง', 'support') +
              actionBtn('alert', order.id, 'แจ้งแพทย์และธนาคารเลือด', 'notify')
            : '';

      const state = order.status === 'issued'
        ? ` · เริ่มใช้ก่อน ${formatTime(order.readyAt)}`
        : order.status === 'monitoring'
          ? ` · เฝ้าระวังถึง ${formatTime(order.readyAt)}`
          : order.status === 'alert' ? ` · ตอบสนองแล้ว ${order.reactionStep}/3 · ก่อน ${formatTime(order.readyAt)}` : '';

      return `
        <article class="case-card">
          <div class="case-top">
            <div>
              <span class="code">${order.id}</span>
              <h3>${order.name} <span class="blood-pill">${bloodType(order)}</span></h3>
            </div>
            ${tag(ORDER_STATUS[order.status], order.status)}
          </div>
          <p class="case-note">ถุงที่ใช้: ${order.unitId}${state}</p>
          ${order.status === 'alert' ? `<p role="alert" class="case-note">เหตุผิดปกติ${order.simulatedReaction ? ` · ${order.simulatedReaction}` : ''}</p>` : ''}
          ${controls ? `<div class="actions">${controls}</div>` : ''}
        </article>
      `;
    });

    return `
      <div class="drawer-head">
        <h2>หอผู้ป่วย</h2>
        ${activeCase ? caseBack() : ''}
        <p>ยืนยันตัวตนผู้ป่วยข้างเตียง และติดตามอาการหลังเริ่มให้เลือด</p>
      </div>
      ${cards.join('') || '<p class="empty-note">ยังไม่มีถุงเลือดส่งมาที่หอผู้ป่วย</p>'}
    `;
  }

  function renderDebriefHtml(snapshot) {
    const feedback = snapshot.activity.filter((entry) => entry.kind === 'warning').slice(0, 8)
      .map((entry) => `<li><time>${formatTime(entry.at)}</time><span>${entry.message}</span></li>`).join('');
    const rows = snapshot.orders.map((o) => `
      <li>
        <div><strong>${o.id} · ${o.name}</strong><small>${PRODUCT[o.kind]} (${bloodType(o)}) · กำหนด ${formatTime(o.due)}</small></div>
        ${tag(ORDER_STATUS[o.status], o.status)}
      </li>
    `).join('');

    return `
      <p class="debrief-lead">สรุปผลการปฏิบัติงานเวรเช้า ณ เวลา ${formatTime(snapshot.minute)}</p>
      <div class="debrief-grid">
        <div><span>คะแนนรวม · ระดับ ${snapshot.kpi.grade}</span><strong>${snapshot.kpi.score}/100</strong></div>
        <div><span>เคสสำเร็จ</span><strong>${snapshot.metrics.done} / ${snapshot.totalOrders}</strong></div>
        <div><span>พลาดกำหนด</span><strong>${snapshot.metrics.missed}</strong></div>
        <div><span>ถุงคัดออก</span><strong>${snapshot.metrics.wasted}</strong></div>
        <div><span>คำสั่งที่ระบบเตือน</span><strong>${snapshot.metrics.blocks}</strong></div>
      </div>
      <div class="debrief-grid">
        ${Object.entries({ service: 'บริการทันเวลา · 30%', safety: 'ความปลอดภัย · 25%',
          wastage: 'การสูญเสีย · 20%', conservation: 'ใช้เลือดอย่างเหมาะสม · 15%', ct: 'ประสิทธิภาพ C:T · 10%' })
          .map(([key, label]) => `<div><span>${label}</span><strong>${Math.round(snapshot.kpi.axes[key] * 100)}%</strong></div>`).join('')}
        <div><span>C:T</span><strong>${snapshot.kpi.ct?.toFixed(2) ?? '—'}</strong></div>
        <div><span>ต้นทุนถุงหมดอายุ</span><strong>฿${snapshot.kpi.expiredCost.toLocaleString('th-TH')}</strong></div>
        <div><span>ประหยัดจาก Type &amp; Screen</span><strong>฿${snapshot.kpi.saved.toLocaleString('th-TH')}</strong></div>
        <div><span>ถุง O− สำรอง</span><strong>${snapshot.kpi.oNegative}</strong></div>
      </div>
      <ul class="lab-queue-list" style="margin-top:14px;">${rows}</ul>
      ${feedback ? `<h3>เหตุที่ควรทบทวน</h3><ol class="compact-timeline">${feedback}</ol>` : ''}
    `;
  }

  return {
    formatTime,
    getRoomCounts,
    getNextStepHint,
    renderHubPanel,
    renderDonorPanel,
    renderLabPanel,
    renderDeskPanel,
    renderWardPanel,
    renderDebriefHtml,
  };
})();
