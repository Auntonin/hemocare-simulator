'use strict';

// Timing and thresholds belong to the training scenarios from core-project-detail.md.
const HemoRules = (() => {
  const day = 1440;
  const timings = Object.freeze({ recheck: 15, recovery: 10, lab: 20, handoff: 30, processing: 480, filtration: 240 });
  const zones = Object.freeze({
    RBC: Object.freeze({ name: 'ตู้แช่เม็ดเลือดแดง', temperature: 4, label: '1–6 °C' }),
    PLT: Object.freeze({ name: 'ตู้เขย่าเกล็ดเลือด', temperature: 22, label: '20–24 °C', agitating: true }),
    FFP: Object.freeze({ name: 'ตู้แช่แข็งพลาสมา', temperature: -22, label: '≤ −18 °C' }),
  });
  const temporaryPeriods = { scaling: 3, filling: 3, extraction: 7, rootCanal: 7, diarrhea: 7, minorSurgery: 7, tattoo: 120, piercing: 120, surgery: 180, childbirth: 180, transfusion: 365 };

  class ScreeningService {
    evaluate(donor) {
      const decision = (choice, reason) => ({ choice, reason });
      if (donor.cancer || donor.hiv || donor.hbv) return decision('permanent', 'ประวัติในใบคัดกรองต้องงดถาวรในเวรจำลอง');
      if (donor.age < 17 || donor.age > 70 || donor.weight < 45 ||
          (donor.age === 17 && !donor.consent) || (donor.firstTime && donor.age > 60)) {
        return decision('defer', 'ตรวจเกณฑ์อายุ น้ำหนัก และเอกสารยินยอม');
      }
      if (donor.age >= 65 && (!donor.regular || !donor.fixedCenter || donor.daysSinceDonation < 180) ||
          donor.age >= 60 && donor.age < 65 && !donor.firstTime && (!donor.regular || donor.daysSinceDonation < 90)) {
        return decision('defer', 'ตรวจประวัติและช่วงห่างการบริจาคในใบเคส');
      }
      const minimumHb = donor.sex === 'F' ? 12.5 : 13;
      const maximumHb = donor.sex === 'F' ? 16.5 : 18.5;
      if (donor.hb < minimumHb || donor.hb > maximumHb || donor.systolic < 100 || donor.diastolic < 50 ||
          donor.pulse < 50 || donor.temperature > 37.5 || donor.regularPulse === false ||
          donor.systolic >= 180 || donor.diastolic >= 110) {
        return decision('defer', 'สัญญาณชีพหรือ Hb ไม่ผ่านเงื่อนไขของเคส');
      }
      if (donor.insulin || donor.uncontrolled || donor.sleep < 5 || donor.alcoholHours < 24 ||
          donor.smokingHours < 1 || donor.antibioticDays < 7 ||
          Object.entries(temporaryPeriods).some(([key, days]) => donor.procedure === key && donor.procedureDays < days)) {
        return decision('defer', 'ประวัติสุขภาพหรือช่วงเวลาพักยังไม่ผ่านเงื่อนไข');
      }
      if (donor.systolic > 160 || donor.diastolic > 100 || donor.pulse > 100) return decision('recheck', 'พัก 15 นาทีจำลองแล้วจึงวัดซ้ำ');
      if (donor.weight < 50) return decision('350', 'น้ำหนักในใบเคสกำหนดถุง 350 mL');
      return donor.nsaidDays < 2 ? decision('exclude', 'รับได้ตามใบเคสโดยงดผลิตเกล็ดเลือด') : decision('450', 'ใบเคสกำหนดถุง 450 mL');
    }
  }

  class BloodType {
    static compatible(unit, order) {
      if (unit.kind !== order.kind) return false;
      if (unit.kind === 'PLT') return true;
      if (unit.kind === 'FFP') return unit.group === 'AB' || order.group === 'O' || unit.group === order.group;
      return (order.rh === '+' || unit.rh === '−') &&
        (unit.group === 'O' || order.group === 'AB' || unit.group === order.group);
    }
  }

  function shelfLife(unit) {
    if (unit.kind === 'PLT') return unit.pooled ? 240 : 5 * day;
    if (unit.kind === 'FFP') return 365 * day;
    return (unit.additive === 'CPDA-1' ? 35 : 42) * day;
  }

  function specialMatch(unit, order, now) {
    if (unit.kind !== 'RBC') return true;
    if (order.profile === 'neonatal') return unit.irradiated && now - unit.collectedAt <= 5 * day;
    if (order.profile === 'tdt') return unit.leukodepleted && now - unit.collectedAt < 14 * day &&
      (!order.antibody || !unit.antigens?.includes(order.antibody));
    return true;
  }

  function emergencyMatch(unit, order) {
    if (unit.kind !== 'RBC' || unit.group !== 'O') return false;
    const negative = order.rh === '−' || order.sex === 'F' && order.age < 50;
    return unit.rh === (negative ? '−' : '+');
  }

  class FifoIssuingPolicy {
    preference(unit, order) {
      if (order.kind === 'PLT') {
        return Number(unit.group !== order.group) * 2 + Number(order.sex === 'F' && order.age < 50 && order.rh === '−' && unit.rh !== '−');
      }
      return Number(unit.kind === 'RBC' && unit.group === 'O' && unit.rh === '−' && order.rh !== '−');
    }

    rank(candidates, order) {
      return [...candidates].sort((a, b) => this.preference(a, order) - this.preference(b, order) ||
        a.expiresAt - b.expiresAt || a.id.localeCompare(b.id));
    }
  }
  class ThresholdAllocationPolicy extends FifoIssuingPolicy {
    #threshold;
    constructor(thresholdDays = 14) {
      super();
      this.#threshold = thresholdDays * day;
    }
    rank(candidates, order, now) {
      const ranked = super.rank(candidates, order);
      if (order.kind !== 'RBC' || order.profile) return ranked;
      const near = (unit) => Number(unit.expiresAt - now > this.#threshold);
      return ranked.sort((a, b) => this.preference(a, order) - this.preference(b, order) || near(a) - near(b));
    }
  }
  class AgeDifferentiatedPolicy extends FifoIssuingPolicy {
    rank(candidates, order, now) {
      const ranked = super.rank(candidates, order);
      if (order.kind !== 'RBC') return ranked;
      if (order.profile) return ranked.filter((unit) => specialMatch(unit, order, now));
      const fresh = (unit) => Number(now - unit.collectedAt <= 5 * day);
      return ranked.sort((a, b) => this.preference(a, order) - this.preference(b, order) || fresh(a) - fresh(b));
    }
  }

  const policies = Object.freeze({ fifo: new FifoIssuingPolicy(), threshold: new ThresholdAllocationPolicy(), age: new AgeDifferentiatedPolicy() });
  const reactionSteps = Object.freeze(['stop', 'support', 'notify']);
  const loss = Object.freeze({ RBC: 1006.32, PLT: 766.16 });

  class ScoringService {
    score(orders, units, stats) {
      const completed = orders.filter((order) => ['complete', 'escalated', 'reviewed', 'type-screen'].includes(order.status)).length;
      const wasted = units.filter((unit) => ['discarded', 'expired'].includes(unit.status)).length;
      const ct = stats.transfused ? stats.crossmatched / stats.transfused : null;
      const ratio = (n, d) => d ? Math.max(0, Math.min(1, n / d)) : 1;
      const axes = {
        service: ratio(completed, orders.length),
        safety: ratio(orders.length + 1 - stats.safetyFailures, orders.length + 1),
        wastage: ratio(units.length - wasted, units.length),
        conservation: ratio(stats.transfused - stats.conservationFailures, stats.transfused),
        ct: ct === null ? Number(stats.crossmatched === 0) : ratio(2, ct),
      };
      const score = Math.round(100 * (0.30 * axes.service + 0.25 * axes.safety + 0.20 * axes.wastage + 0.15 * axes.conservation + 0.10 * axes.ct));
      return { axes, score, grade: score >= 95 ? 'S' : score >= 85 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'F',
        ct, expiredCost: Math.round(units.filter((unit) => unit.status === 'expired')
          .reduce((sum, unit) => sum + (loss[unit.kind] || 0), 0) * 100) / 100,
        saved: stats.typeScreen * 80, oNegative: units.filter((unit) => unit.kind === 'RBC' && unit.group === 'O' && unit.rh === '−' && unit.status === 'available').length };
    }
  }
  return { day, timings, zones, ScreeningService, BloodType, policies, shelfLife, specialMatch, emergencyMatch, reactionSteps, ScoringService };
})();

if (typeof module !== 'undefined') module.exports = HemoRules;
