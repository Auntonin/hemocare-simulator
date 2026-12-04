'use strict';

const HemoBloodInventory = (() => {
  const rules = typeof module === 'undefined' ? HemoRules : require('./clinical-rules.js');

  class StorageUnit {
    #definition;
    #kind;

    constructor(kind) {
      this.#kind = kind;
      this.#definition = rules.zones[kind];
    }

    accepts(unit) { return unit.kind === this.#kind; }
    view() { return this.#definition; }
    check() { return null; }
  }

  class RedCellRefrigerator extends StorageUnit {
    constructor() { super('RBC'); }
    accepts(unit) { return super.accepts(unit) || (unit.kind === 'FFP' && unit.thawedAt != null); }
  }

  class PlateletIncubator extends StorageUnit {
    #stoppedAt = null;

    constructor() { super('PLT'); }
    view() { return { ...super.view(), agitating: this.#stoppedAt === null }; }
    stop(now) { this.#stoppedAt ??= now; }
    repair() {
      if (this.#stoppedAt === null) return false;
      this.#stoppedAt = null;
      return true;
    }
    check(unit, now) {
      return this.accepts(unit) && unit.status !== 'issued' && this.#stoppedAt !== null && now - this.#stoppedAt > 60
        ? 'agitation' : null;
    }
  }

  class PlasmaFreezer extends StorageUnit {
    constructor() { super('FFP'); }
    accepts(unit) { return super.accepts(unit) && unit.thawedAt == null; }
  }

  class BloodInventory {
    #units = new Map();
    #refrigerator = new RedCellRefrigerator();
    #incubator = new PlateletIncubator();
    #freezer = new PlasmaFreezer();

    constructor(units) { for (const unit of units) this.add(unit); }

    add(unit) {
      const data = unit.view();
      if (!this.#storage(data) || this.#units.has(data.id)) throw new Error('Invalid inventory entry');
      this.#units.set(data.id, unit);
    }

    get(id) { return this.#units.get(id); }
    units() { return [...this.#units.values()]; }
    zones() { return { RBC: this.#refrigerator.view(), PLT: this.#incubator.view(), FFP: this.#freezer.view() }; }
    stopAgitation(now) { this.#incubator.stop(now); }
    repairAgitation() { return this.#incubator.repair(); }

    recommend(order, policy, now) {
      const eligible = this.units().filter((unit) => {
        const data = unit.view();
        return data.status === 'available' && (data.kind !== 'FFP' || data.thawedAt != null) && unit.compatible(order, now);
      });
      return rules.policies[policy].rank(eligible.map((unit) => unit.view()), order, now)[0]?.id ?? null;
    }

    #storage(data) {
      return [this.#refrigerator, this.#incubator, this.#freezer].find((storage) => storage.accepts(data));
    }

    audit(unit, now) {
      const data = unit.view();
      if (!['available', 'reserved', 'issued'].includes(data.status)) return null;
      const fault = this.#storage(data)?.check(data, now);
      if (fault) {
        unit.discard();
        return fault;
      }
      if (now >= data.expiresAt) {
        unit.expire();
        return 'expired';
      }
      return null;
    }
  }

  return BloodInventory;
})();

if (typeof module !== 'undefined') module.exports = HemoBloodInventory;
