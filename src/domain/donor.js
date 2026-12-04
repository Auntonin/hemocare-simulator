'use strict';

const HemoDonor = (() => {
  const rules = typeof module === 'undefined' ? HemoRules : require('./clinical-rules.js');
  const { timings } = rules;
  const ok = (message) => ({ ok: true, message });
  const rejected = (message) => ({ ok: false, message });

  const screening = new rules.ScreeningService();

  class Donor {
    #state;
    constructor(data) {
      this.#state = { sex: 'F', hb: 14, systolic: 120, diastolic: 78, pulse: 76, temperature: 36.7, sleep: 7,
        alcoholHours: 48, smokingHours: 12, antibioticDays: 30, nsaidDays: 14, highFatHours: 12,
        firstTime: true, fixedCenter: true, ...data, status: 'waiting', readyAt: null, recovery: null };
    }
    view() {
      const { labClear, postSystolic, postDiastolic, ...view } = this.#state;
      return this.#state.recovery ? { ...view, postSystolic: postSystolic ?? view.systolic, postDiastolic: postDiastolic ?? view.diastolic } : view;
    }
    collection() { return { ...this.#state }; }

    screen(choice, now) {
      const donor = this.#state;
      if (now < donor.at || donor.status !== 'waiting') return rejected('เคสนี้ยังทำรายการไม่ได้');
      const expected = screening.evaluate(donor);
      if (choice !== expected.choice) return rejected(expected.reason);
      if (choice === 'recheck') {
        donor.readyAt = now + timings.recheck;
        donor.status = 'rechecking';
        return ok('พักผู้บริจาค 15 นาทีจำลองก่อนวัดซ้ำ');
      }
      const deferred = ['defer', 'permanent'].includes(choice);
      donor.status = deferred ? 'deferred' : 'collected';
      donor.volume = deferred ? null : choice === 'exclude' ? 450 : Number(choice);
      donor.excludePlatelets = choice === 'exclude';
      donor.recovery = deferred ? null : 'check';
      return ok(deferred ? 'บันทึกผลการคัดกรองแล้ว' : 'เก็บถุงแล้ว ตรวจความดันหลังบริจาค');
    }

    recover(choice, now) {
      const d = this.#state;
      if (d.recovery !== 'check' && d.recovery !== 'ready') return rejected('ยังตรวจหลังบริจาคไม่ได้');
      const low = d.recovery === 'check' && (d.systolic - (d.postSystolic ?? d.systolic) > 20 ||
        d.diastolic - (d.postDiastolic ?? d.diastolic) > 10);
      if (choice === 'rest' && low) {
        Object.assign(d, { recovery: 'resting', recoveryAt: now + timings.recovery });
        return ok('พักและดื่มน้ำ 10 นาทีจำลอง');
      }
      if (choice !== 'discharge') return rejected('เลือกการดูแลตามใบเคส');
      d.recovery = low ? 'incident' : 'done';
      return { ok: true, incident: low, message: low ? 'ผู้บริจาคมีเหตุหน้ามืดในเคสจำลอง' : 'ตรวจหลังบริจาคเรียบร้อย' };
    }

    update(now) {
      if (this.#state.status === 'rechecking' && now >= this.#state.readyAt) {
        this.#state.status = 'waiting';
        Object.assign(this.#state, { systolic: 128, diastolic: 80, pulse: 82 });
        this.#state.readyAt = null;
        return true;
      }
      if (this.#state.recovery === 'resting' && now >= this.#state.recoveryAt) {
        this.#state.recovery = 'ready';
        return true;
      }
      return false;
    }
  }

  return Donor;
})();

if (typeof module !== 'undefined') module.exports = HemoDonor;
