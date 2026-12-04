'use strict';

const HemoBloodUnitFactory = (() => {
  const rules = typeof module === 'undefined' ? HemoRules : require('./clinical-rules.js');
  const { day } = rules;
  const ok = (message) => ({ ok: true, message });
  const rejected = (message) => ({ ok: false, message });

  const states = Object.freeze({
    quarantined: Object.freeze({ clear: 'available', reject: 'discarded' }),
    available: Object.freeze({ reserve: 'reserved', expire: 'expired', discard: 'discarded' }),
    reserved: Object.freeze({ release: 'available', issue: 'issued', expire: 'expired', discard: 'discarded' }),
    issued: Object.freeze({ consume: 'used', expire: 'expired', discard: 'discarded' }),
    used: Object.freeze({}),
    expired: Object.freeze({}),
    discarded: Object.freeze({}),
  });

  class BloodUnit {
    #state;
    constructor(data) {
      this.#state = { orderId: null, ...data };
      this.#state.expiresAt ??= data.collectedAt + this.shelfLife(data);
    }
    view() { return { ...this.#state }; }

    compatible(order, now) {
      return this.matches(this.#state, order, now);
    }

    reserve(order, now, trainingOverride) {
      const unit = this.#state;
      if (unit.status !== 'available') return rejected('ถุงนี้ยังใช้ไม่ได้หรือถูกจองแล้ว');
      if (!trainingOverride && !this.compatible(order, now)) return rejected('ถุงไม่ตรงกับข้อกำหนดของเคสหรือการจ่ายฉุกเฉิน');
      unit.orderId = order.id;
      this.#transition('reserve');
      return ok('จองถุงและเริ่มตรวจตามใบขอ');
    }

    releaseResult(clear) { this.#transition(clear ? 'clear' : 'reject'); }
    unreserve() { this.#transition('release'); this.#state.orderId = null; }
    issue() { this.#transition('issue'); }
    consume() { this.#transition('consume'); }
    discard() { this.#transition('discard'); }
    expire() { this.#transition('expire'); }
    #transition(action) {
      const next = states[this.#state.status]?.[action];
      if (!next) throw new Error('Invalid blood unit transition');
      this.#state.status = next;
    }
    prepare(type, now) {
      const unit = this.#state;
      if (unit.status !== 'available') return rejected('เตรียมได้เฉพาะถุงพร้อมใช้ที่ยังไม่จอง');
      if (type === 'thaw' && unit.kind === 'FFP' && unit.thawedAt == null) unit.thawedAt = now;
      else if (type === 'irradiate' && unit.kind === 'RBC' && !unit.irradiated) unit.irradiated = true;
      else return rejected('ชนิดถุงหรือขั้นตอนเตรียมไม่ตรงกัน');
      unit.expiresAt = Math.min(now + day, unit.expiresAt);
      return ok(type === 'thaw' ? 'ละลายพลาสมาแล้ว ย้ายไปชั้น 2–6 °C' : 'ติดป้ายฉายรังสีแล้ว');
    }
  }

  class RedBloodCellUnit extends BloodUnit {
    shelfLife(data) { return rules.shelfLife(data); }
    matches(unit, order, now) {
      const sameType = order.urgency === 'emergency' ? rules.emergencyMatch(unit, order) : rules.BloodType.compatible(unit, order);
      return sameType && rules.specialMatch(unit, order, now);
    }
  }

  class PlateletUnit extends BloodUnit {
    shelfLife(data) { return rules.shelfLife(data); }
    matches(unit, order) { return rules.BloodType.compatible(unit, order); }
  }

  class PlasmaUnit extends BloodUnit {
    shelfLife() { return rules.shelfLife({ kind: 'FFP' }); }
    matches(unit, order) { return rules.BloodType.compatible(unit, order); }
  }

  class BloodUnitFactory {
    create(data) {
      const Type = { RBC: RedBloodCellUnit, PLT: PlateletUnit, FFP: PlasmaUnit }[data.kind];
      if (!Type) throw new Error('Unknown blood product');
      return new Type(data);
    }
  }

  return BloodUnitFactory;
})();

if (typeof module !== 'undefined') module.exports = HemoBloodUnitFactory;
