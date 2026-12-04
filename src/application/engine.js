'use strict';

const rules = typeof module === 'undefined' ? HemoRules : require('../domain/clinical-rules.js');
const { timings, day } = rules;
const Donor = typeof module === 'undefined' ? HemoDonor : require('../domain/donor.js');
const BloodUnitFactory = typeof module === 'undefined' ? HemoBloodUnitFactory : require('../domain/blood-unit.js');
const BloodInventory = typeof module === 'undefined' ? HemoBloodInventory : require('../domain/blood-inventory.js');
const bloodUnits = new BloodUnitFactory();
const scorer = new rules.ScoringService();
const DONORS = [
  { id: 'D-101', name: 'ภัทรา', at: 0, age: 24, weight: 54, group: 'A', rh: '+', consent: true, recheck: false, labClear: true },
  { id: 'D-102', name: 'ณัฐ', at: 10, age: 17, weight: 51, group: 'O', rh: '+', consent: false, recheck: false, labClear: true },
  { id: 'D-103', name: 'ธนกร', at: 20, age: 31, weight: 63, group: 'B', rh: '+', consent: true, sex: 'M', systolic: 165, pulse: 106, labClear: false },
  { id: 'D-104', name: 'นภา', at: 35, age: 29, weight: 48, group: 'AB', rh: '+', consent: true, postSystolic: 94, postDiastolic: 62, labClear: true },
];
const ORDERS = [
  { id: 'P-201', name: 'กิตติ', group: 'O', rh: '−', kind: 'RBC', at: 0, due: 5, test: 0, urgency: 'emergency', age: 34, sex: 'M', hb: 6.2 },
  { id: 'P-202', name: 'อารี', group: 'A', rh: '+', kind: 'RBC', at: 12, due: 72, test: 45, urgency: 'routine', age: 49, sex: 'F', hb: 6.8 },
  { id: 'P-203', name: 'เมธา', group: 'A', rh: '+', kind: 'FFP', at: 28, due: 88, test: 45, urgency: 'routine', age: 37, sex: 'M' },
  { id: 'P-204', name: 'ริน', group: 'A', rh: '+', kind: 'PLT', at: 40, due: 100, test: 45, urgency: 'routine', age: 31, sex: 'F', alert: 'reaction' },
];
class Mulberry32Random {
  #seed;
  constructor(seed) { this.#seed = seed >>> 0; }
  next() {
    let t = this.#seed = (this.#seed + 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
}
const SCENARIOS = {
  training: { seed: 2026, rhMinus: 0.04, end: 120 },
  realistic: { seed: 2539, rhMinus: 0.003, end: 120 },
  emergency: { seed: 191, rhMinus: 0.04, end: 540 },
};

class DonorFactory {
  create(id, at, random, rhMinus, profile) {
    const abo = random.next();
    const group = abo < 0.377 ? 'O' : abo < 0.713 ? 'B' : abo < 0.927 ? 'A' : 'AB';
    return new Donor({ id, name: 'ผู้บริจาค ' + id, at, age: 22 + Math.floor(random.next() * 28), weight: 48 + Math.floor(random.next() * 27),
      group, rh: random.next() < rhMinus ? '−' : '+', consent: true, labClear: random.next() >= 0.023,
      antigens: ['E', 'Mi(a)'].filter((_, index) => random.next() < [0.3856, 0.091][index]), ...profile });
  }
}

const ADVANCED_ORDERS = [
  { id: 'P-205', name: 'ผู้ป่วยทบทวน PBM', group: 'A', rh: '+', kind: 'RBC', at: 75, due: 135, test: 45, urgency: 'routine', stable: true, hb: 7.6 },
  { id: 'P-206', name: 'เคสผ่าตัดความเสี่ยงต่ำ', group: 'O', rh: '+', kind: 'RBC', at: 95, due: 210, test: 45, urgency: 'elective', probability: 0.22, historicalCt: 3, crp: 20 },
  { id: 'P-207', name: 'เคสเปลี่ยนถ่ายเม็ดเลือดแดง', group: 'A', rh: '+', kind: 'RBC', at: 125, due: 185, test: 45, urgency: 'routine', profile: 'neonatal' },
  { id: 'P-208', name: 'เคสธาลัสซีเมีย', group: 'A', rh: '+', kind: 'RBC', at: 265, due: 325, test: 45, urgency: 'routine', profile: 'tdt', antibody: 'E' },
  { id: 'P-209', name: 'เคสเร่งด่วน', group: 'O', rh: '+', kind: 'RBC', at: 65, due: 80, test: 2, urgency: 'urgent' },
  { id: 'P-210', name: 'อุบัติเหตุไม่ทราบหมู่เลือด', group: null, rh: null, kind: 'RBC', at: 90, due: 95, test: 0, urgency: 'emergency', age: 55, sex: 'M' },
];
const PRODUCTS = ['RBC', 'PLT', 'FFP'];
const ok = (message) => ({ ok: true, message });
const rejected = (message) => ({ ok: false, message });
function freezeSnapshot(data) {
  for (const value of Object.values(data)) {
    if (value !== null && typeof value === 'object') freezeSnapshot(value);
  }
  return Object.freeze(data);
}

class SimulationEngine {
  #minute = 0;
  #donors = DONORS.map((data) => new Donor(data));
  #inventory = new BloodInventory([
    bloodUnits.create({ id: 'RBC-010', kind: 'RBC', group: 'O', rh: '−', status: 'available', collectedAt: -10 * day }),
    bloodUnits.create({ id: 'RBC-011', kind: 'RBC', group: 'A', rh: '+', status: 'available', collectedAt: -20 * day }),
    bloodUnits.create({ id: 'RBC-012', kind: 'RBC', group: 'B', rh: '+', status: 'available', collectedAt: 110 - 35 * day, additive: 'CPDA-1' }),
  ]);
  #collections = [];
  #orders = ORDERS.map((data) => ({ ...data, status: 'waiting', readyAt: null, unitId: null, reactionStep: 0 }));
  #activity = [{ at: 0, message: 'เปิดเวร · มีผู้บริจาคและใบขอเข้าคิว' }];
  #blocks = 0;
  #policy = 'fifo';
  #stats = { crossmatched: 0, transfused: 0, safetyFailures: 0, conservationFailures: 0, typeScreen: 0 };
  #scenario;
  #end;
  #replenishAt = null;

  constructor(scenario) {
    if (!Object.hasOwn(SCENARIOS, scenario)) throw new Error('Invalid scenario');
    this.#scenario = scenario;
    const config = SCENARIOS[scenario];
    this.#end = config.end;
    const random = new Mulberry32Random(config.seed);
    const factory = new DonorFactory();
    for (let i = 0; i < 4; i += 1) {
      const profiles = [
        { nsaidDays: 1 },
        { highFatHours: 2 },
        { procedure: 'tattoo', procedureDays: 36, procedureLabel: 'สักนอกรพ.' },
        { cancer: true },
      ];
      this.#donors.push(factory.create('D-' + (105 + i), 46 + 12 * i, random, config.rhMinus, profiles[i]));
    }
    if (scenario === 'emergency') {
      this.#orders.push(...ADVANCED_ORDERS.map((data) => ({ ...data, status: 'waiting', readyAt: null, unitId: null, reactionStep: 0 })));
      this.#inventory.add(bloodUnits.create({ id: 'RBC-013', kind: 'RBC', group: 'O', rh: '+', status: 'available', collectedAt: -2 * day }));
      this.#donors.push(new Donor({ id: 'D-109', name: 'ผู้บริจาคสำหรับแล็บขั้นสูง', at: 0, age: 27,
        weight: 57, group: 'A', rh: '+', labClear: true, antigens: [] }));
    }
  }

  snapshot() {
    const units = this.#inventory.units().map((unit) => {
      const data = unit.view();
      return { ...data, ageHours: (this.#minute - data.collectedAt) / 60 };
    });
    const orders = this.#orders.filter((order) => order.at <= this.#minute).map((order) => {
      const recommended = order.status === 'waiting' ? this.#inventory.recommend(order, this.#policy, this.#minute) : null;
      return { ...order, recommended };
    });
    return freezeSnapshot({
      minute: this.#minute, end: this.#end, ended: this.#minute === this.#end, scenario: this.#scenario,
      donors: this.#donors.map((donor) => donor.view()).filter((donor) => donor.at <= this.#minute),
      collections: this.#collections.map(({ labClear, ...record }) => ({ ...record, filtrationAt: record.collectedAt + timings.filtration })),
      orders, units,
      totalOrders: this.#orders.length,
      zones: this.#inventory.zones(),
      policy: this.#policy, replenishAt: this.#replenishAt,
      kpi: scorer.score(orders, units, this.#stats),
      activity: this.#activity.slice(),
      metrics: {
        done: orders.filter((order) => ['complete', 'escalated', 'reviewed', 'type-screen'].includes(order.status)).length,
        missed: orders.filter((order) => order.status === 'missed').length,
        wasted: units.filter((unit) => ['discarded', 'expired'].includes(unit.status)).length,
        blocks: this.#blocks,
      },
    });
  }

  #log(message, kind = 'activity') { this.#activity.unshift({ at: this.#minute, message, kind }); }

  act({ type, id, value }) {
    if (this.#minute >= this.#end) return rejected('จบเวรแล้ว');
    let result;
    switch (type) {
      case 'screen': result = this.#screen(id, value); break;
      case 'recover': {
        result = this.#donors.find((item) => item.view().id === id)?.recover(value, this.#minute) ?? rejected('ไม่พบผู้บริจาค');
        this.#stats.safetyFailures += Number(Boolean(result.incident));
        break;
      }
      case 'process': result = this.#process(id, value); break;
      case 'thaw': case 'irradiate':
        result = this.#inventory.get(id)?.prepare(type, this.#minute) ?? rejected('ไม่พบถุงเลือด');
        break;
      case 'policy':
        if (!Object.hasOwn(rules.policies, value)) return rejected('ไม่พบวิธีจัดสรรที่เลือก');
        this.#policy = value;
        result = ok('เปลี่ยนวิธีแนะนำถุงเลือดแล้ว');
        break;
      case 'reserve': case 'reserve-training': result = this.#reserve(id, value, type === 'reserve-training'); break;
      case 'pbm': case 'type-screen': result = this.#review(type, id); break;
      case 'repair':
        if (!this.#inventory.repairAgitation()) return rejected('เครื่องเขย่าทำงานตามปกติ');
        result = ok('ซ่อมเครื่องเขย่าเกล็ดเลือดแล้ว');
        break;
      case 'replenish':
        if (this.#replenishAt !== null || this.#inventory.get('RBC-900')) return rejected('เวรนี้ส่งคำขอเติมคลังแล้ว');
        this.#replenishAt = this.#minute + 20;
        result = ok('ส่งคำขอเติมคลัง จะได้รับใน 20 นาทีจำลอง');
        break;
      case 'issue': case 'start': case 'alert': result = this.#ward(type, id, value); break;
      default: return rejected('ไม่รู้จักคำสั่ง');
    }
    if (!result.ok && ['screen', 'reserve'].includes(type)) this.#blocks += 1;
    this.#log(id ? id + ' · ' + result.message : result.message, !result.ok || result.incident ? 'warning' : 'activity');
    return result;
  }

  #screen(id, value) {
    const donor = this.#donors.find((item) => item.view().id === id);
    if (!donor) return rejected('ไม่พบผู้บริจาค');
    const result = donor.screen(value, this.#minute);
    const data = donor.collection();
    if (result.ok && data.status === 'collected') {
      const { group, rh, volume, labClear, excludePlatelets, highFatHours, antigens } = data;
      this.#collections.push({ id: id.replace('D-', 'WB-'), group, rh, volume, labClear, excludePlatelets, lipemic: highFatHours < 6,
        collectedAt: this.#minute, processBy: this.#minute + timings.processing, antigens: antigens ?? [], status: 'queued', readyAt: null });
    }
    return result;
  }

  #process(id, value) {
    const record = this.#collections.find((item) => item.id === id);
    if (!record || record.status !== 'queued') return rejected('ถุงนี้ไม่ได้รอแยกส่วน');
    const elapsed = this.#minute - record.collectedAt;
    const filtered = value === 'ldprc';
    if (filtered && elapsed < timings.filtration) return rejected('การกรองตามโจทย์เปิดเมื่อครบ 4 ชั่วโมงจำลอง');
    Object.assign(record, { status: 'testing', readyAt: this.#minute + timings.lab });
    for (const kind of PRODUCTS) {
      if (kind !== 'RBC' && elapsed > timings.processing) continue;
      if (kind === 'PLT' && (record.volume !== 450 || record.excludePlatelets)) continue;
      this.#inventory.add(bloodUnits.create({
        id: id.replace('WB', kind), kind, group: record.group, rh: record.rh, source: id,
        status: 'quarantined', collectedAt: record.collectedAt, receivedAt: this.#minute,
        additive: value === 'CPDA-1' ? 'CPDA-1' : 'SAGM', leukodepleted: filtered, antigens: record.antigens,
      }));
    }
    return ok('แยกส่วนแล้ว กักถุงรอผลตรวจ 20 นาทีจำลอง');
  }

  #reserve(id, unitId, trainingOverride) {
    const order = this.#orders.find((item) => item.id === id);
    if (!order || order.status !== 'waiting' || order.at > this.#minute) return rejected('ใบขอนี้ยังจองถุงไม่ได้');
    const unit = this.#inventory.get(unitId);
    if (!unit) return rejected('เลือกถุงจากคลังก่อนจอง');
    if (order.kind === 'FFP' && unit.view().thawedAt == null) return rejected('ต้องละลายพลาสมาที่คลังก่อนจอง');
    if (trainingOverride && (this.#scenario !== 'emergency' || order.urgency !== 'routine')) {
      return rejected('ใช้ทางเลือกจำลองข้อผิดพลาดได้เฉพาะเคสปกติในเวรฉุกเฉิน');
    }
    const data = unit.view();
    const reaction = trainingOverride && data.kind === 'RBC' && order.kind === 'RBC'
      ? !rules.BloodType.compatible(data, order) ? 'AHTR'
        : !rules.specialMatch(data, order, this.#minute) ? (order.profile === 'neonatal' ? 'Hyperkalemia' : 'FNHTR') : null
      : null;
    if (trainingOverride && !reaction) return rejected('ถุงที่เลือกไม่เข้ากรณีจำลองเหตุผิดปกติ');
    const result = unit.reserve(order, this.#minute, Boolean(reaction));
    if (result.ok) Object.assign(order, { unitId, status: order.test ? 'testing' : 'ready',
      readyAt: order.test ? this.#minute + order.test : null, releaseAt: null, simulatedReaction: reaction });
    return result;
  }

  #review(type, id) {
    const order = this.#orders.find((item) => item.id === id);
    if (!order || order.at > this.#minute || order.status !== 'waiting') return rejected('ใบขอนี้ยังทบทวนไม่ได้');
    if (type === 'pbm' && order.kind === 'RBC' && order.stable && order.hb >= (order.orthopedicOrCardiac ? 8 : 7)) {
      order.status = 'reviewed';
      return ok('บันทึกทบทวน PBM สำหรับใบขอจำลอง');
    }
    if (type === 'type-screen' && order.urgency === 'elective' && order.probability < 0.3 && order.historicalCt > 2) {
      order.status = 'type-screen';
      this.#stats.typeScreen += 1;
      return ok('เปลี่ยนเป็น Type & Screen แล้ว ไม่ล็อกถุงและประหยัด 80 บาทในเกม');
    }
    return rejected('ใบขอไม่เข้าเงื่อนไขที่กำหนดไว้ในเคส');
  }

  #ward(type, id, value) {
    const order = this.#orders.find((item) => item.id === id);
    if (!order) return rejected('ไม่พบใบขอ');
    const unit = this.#inventory.get(order.unitId);
    if (!unit) return rejected('ใบขอนี้ยังไม่มีถุงที่จอง');
    if (type === 'issue' && order.status === 'ready') {
      unit.issue();
      Object.assign(order, { status: 'issued', issuedAt: this.#minute, releaseAt: null, readyAt: this.#minute + timings.handoff,
        backgroundAhgAt: order.urgency === 'emergency' || order.urgency === 'urgent' ? this.#minute + 45 : null });
      return ok('ส่งถุงไปหอผู้ป่วยแล้ว');
    }
    if (type === 'start' && order.status === 'issued') {
      const incident = order.simulatedReaction;
      Object.assign(order, { status: incident ? 'alert' : 'monitoring', readyAt: this.#minute + 5 });
      unit.consume();
      const data = unit.view();
      this.#stats.transfused += 1;
      if (incident) {
        this.#stats.safetyFailures += 1;
        return ok('เหตุจำลอง ' + incident + ' · เปิดเคสเพื่อจัดการทันที');
      }
      if (data.kind === 'PLT' && (data.group !== order.group || order.sex === 'F' && order.age < 50 && order.rh === '−' && data.rh !== '−') ||
          order.urgency !== 'emergency' && data.kind === 'RBC' && data.group === 'O' && data.rh === '−' && order.rh === '+') {
        this.#stats.conservationFailures += 1;
      }
      return ok('ยืนยันตัวตนในเกมและเริ่มเฝ้าระวัง');
    }
    if (type === 'alert' && order.status === 'alert') {
      if (value !== rules.reactionSteps[order.reactionStep]) return rejected('เลือกขั้นตอนตอบสนองตามลำดับในเคสจำลอง');
      order.reactionStep += 1;
      if (order.reactionStep === rules.reactionSteps.length) {
        Object.assign(order, { status: 'escalated', readyAt: null });
        return ok('บันทึกส่งต่อเหตุผิดปกติครบแล้ว');
      }
      return ok('บันทึกขั้นตอนแล้ว');
    }
    return rejected('คำสั่งนี้ใช้ไม่ได้กับสถานะปัจจุบัน');
  }

  advance(amount) {
    if (!Number.isSafeInteger(amount) || amount < 1 || this.#minute >= this.#end) return false;
    const target = Math.min(this.#minute + amount, this.#end);
    // Advance through each minute so batched and individual ticks resolve events in the same order.
    while (this.#minute < target) {
      this.#minute += 1;
      this.#update();
    }
    return true;
  }

  #update() {
    const now = this.#minute;
    if (this.#scenario === 'emergency' && now === 60) {
      this.#inventory.stopAgitation(now);
      this.#log('เครื่องเขย่าเกล็ดเลือดขัดข้อง');
    }
    if (now === this.#replenishAt) {
      this.#replenishAt = null;
      this.#inventory.add(bloodUnits.create({ id: 'RBC-900', kind: 'RBC', group: 'O', rh: '+', status: 'available', collectedAt: now - day }));
      this.#log('ถุงเติมคลังมาถึงแล้ว');
    }
    for (const donor of this.#donors) {
      if (donor.update(now)) {
        const data = donor.view();
        this.#log(data.id + (data.recovery === 'ready' ? ' · พักครบแล้ว พร้อมประเมินก่อนกลับ' : ' · พร้อมตรวจซ้ำแล้ว'));
      }
    }
    for (const record of this.#collections) {
      if (record.status !== 'testing' || record.readyAt !== now) continue;
      record.status = record.labClear ? 'cleared' : 'rejected';
      for (const unit of this.#inventory.units().filter((item) => item.view().source === record.id)) {
        const data = unit.view();
        const lipemic = data.kind === 'FFP' && record.lipemic;
        unit.releaseResult(record.labClear && !lipemic);
        if (record.labClear && lipemic) this.#log(data.id + ' · คัดพลาสมาขุ่นออก', 'warning');
      }
      this.#log(record.id + (record.labClear ? ' · ผลตรวจผ่าน เข้าคลังแล้ว' : ' · ผลตรวจไม่ผ่าน คัดถุงออก'));
    }
    for (const unit of this.#inventory.units()) {
      const data = unit.view();
      const result = this.#inventory.audit(unit, now);
      if (!result) continue;
      this.#log(data.id + (result === 'agitation' ? ' · คัดออกเพราะเครื่องเขย่าหยุดเกิน 60 นาที' : ' · หมดเวลาจัดเก็บ'), 'warning');
      const order = this.#orders.find((item) => item.id === data.orderId);
      if (order) {
        const status = data.status === 'issued' ? 'missed' : 'waiting';
        Object.assign(order, { status, unitId: data.status === 'issued' ? data.id : null, readyAt: null, releaseAt: null });
      }
    }
    for (const order of this.#orders) {
      if (['waiting', 'testing', 'ready', 'issued'].includes(order.status) &&
          (order.status === 'issued' ? now >= order.readyAt : now >= order.due)) {
        const unit = this.#inventory.get(order.unitId);
        if (unit && order.status === 'issued') unit.discard();
        if (unit && ['testing', 'ready'].includes(order.status)) unit.unreserve();
        Object.assign(order, { status: 'missed', readyAt: null });
        this.#log(order.id + (unit && unit.view().status === 'discarded'
          ? ' · เกิน 30 นาทีหลังจ่าย ต้องคัดถุงออก' : ' · พลาดกำหนดจ่ายตามระดับความด่วน'), 'warning');
      } else if (now === order.readyAt && order.status === 'testing') {
        order.status = 'ready';
        this.#stats.crossmatched += 1;
        order.releaseAt = order.urgency === 'elective' ? now + order.crp : null;
        this.#log(order.id + ' · ตรวจเสร็จ พร้อมจ่ายถุง');
      } else if (now === order.readyAt && order.status === 'monitoring') {
        order.status = order.alert ? 'alert' : 'complete';
        order.readyAt = order.alert ? now + 5 : null;
        this.#log(order.id + (order.alert ? ' · พบสัญญาณผิดปกติในเคสจำลอง' : ' · จบการเฝ้าระวัง'));
      } else if (order.status === 'alert' && now === order.readyAt) {
        this.#stats.safetyFailures += 1;
        Object.assign(order, { status: 'missed', readyAt: null });
        this.#log(order.id + ' · พลาดเวลาตอบสนองเหตุผิดปกติ', 'warning');
      } else if (order.status === 'ready' && now === order.releaseAt) {
        this.#inventory.get(order.unitId)?.unreserve();
        Object.assign(order, { status: 'waiting', unitId: null, readyAt: null, releaseAt: null });
        this.#log(order.id + ' · ครบ CRP คืนถุงเข้าคลัง');
      }
      if (order.backgroundAhgAt === now) {
        this.#stats.crossmatched += 1;
        this.#log(order.id + ' · ตรวจ AHG ย้อนหลังเสร็จ');
      }
    }
  }
}

class GameEngineFacade {
  #engine;
  #history = [];
  #snapshot;
  #listeners = new Set();
  constructor(scenario = 'training') {
    this.#engine = new SimulationEngine(scenario);
    this.#snapshot = this.#engine.snapshot();
  }
  getSnapshot() { return this.#snapshot; }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  static #valid({ type, id, value }, end) {
    const unit = (unitId) => typeof unitId === 'string' && /^(RBC|FFP|PLT)-\d{3}$/.test(unitId);
    if (type === 'advance') return id == null && Number.isSafeInteger(value) && value > 0 && value <= end;
    if (type === 'policy') return id == null && typeof value === 'string' && Object.hasOwn(rules.policies, value);
    if (['repair', 'replenish'].includes(type)) return id == null && (value === undefined || value === '');
    if (typeof id !== 'string') return false;
    if (type === 'screen') return /^D-10[1-9]$/.test(id) && ['350', '450', 'defer', 'recheck', 'permanent', 'exclude'].includes(value);
    if (type === 'recover') return /^D-10[1-9]$/.test(id) && ['rest', 'discharge'].includes(value);
    if (type === 'process') return /^WB-10[1-9]$/.test(id) && [undefined, '', 'SAGM', 'CPDA-1', 'ldprc'].includes(value);
    if (['thaw', 'irradiate'].includes(type)) return unit(id);
    if (!/^P-(20[1-9]|210)$/.test(id)) return false;
    if (type === 'reserve' || type === 'reserve-training') return value === '' || unit(value);
    if (type === 'alert') return rules.reactionSteps.includes(value);
    return ['issue', 'start', 'pbm', 'type-screen'].includes(type);
  }

  dispatch(command) {
    if (!command || !GameEngineFacade.#valid(command, this.#snapshot.end)) return rejected('คำสั่งหรือข้อมูลไม่ถูกต้อง');
    let result;
    if (command.type === 'advance') {
      if (!this.#engine.advance(command.value)) return rejected('ขยับเวลาไม่ได้');
      result = ok('');
    } else {
      if (this.#snapshot.ended) return rejected('จบเวรแล้ว');
      result = this.#engine.act(command);
    }
    const { type, id, value } = command;
    this.#history.push({ type, id, value });
    this.#snapshot = this.#engine.snapshot();
    for (const listener of this.#listeners) listener();
    return result;
  }

  exportSave() { return JSON.stringify({ version: 2, scenario: this.#snapshot.scenario, actions: this.#history }); }

  static fromSave(text) {
    const saved = JSON.parse(text);
    if (saved?.version === 1) throw new Error('บันทึกรุ่น 1 ใช้กับกติกาเดิม เปิดไฟล์นี้ใน project-notes/archive/legacy/HemoCare.html');
    if (saved?.version !== 2 || !Object.hasOwn(SCENARIOS, saved.scenario) || !Array.isArray(saved.actions) || saved.actions.length > 10000) throw new Error('Invalid save');
    const game = new GameEngineFacade(saved.scenario);
    for (const action of saved.actions) {
      if (!action || typeof action !== 'object' || game.getSnapshot().ended) throw new Error('Invalid action');
      if (!GameEngineFacade.#valid(action, game.getSnapshot().end)) throw new Error('Invalid action');
      game.dispatch(action);
    }
    return game;
  }
}

if (typeof module !== 'undefined') module.exports = { GameEngineFacade };
