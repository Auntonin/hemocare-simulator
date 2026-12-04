'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { GameEngineFacade } = require('../src/application/engine.js');
const { BloodType, ScreeningService, specialMatch, shelfLife, day } = require('../src/domain/clinical-rules.js');

function act(game, type, id, value) {
  return game.dispatch({ type, id, value });
}

function play(game, type, id, value) {
  const result = act(game, type, id, value);
  assert.equal(result.ok, true, `${type} ${id ?? value}: ${result.message}`);
}

function advanceTo(game, minute) {
  play(game, 'advance', null, minute - game.getSnapshot().minute);
}

function view(game, collection, id) {
  return game.getSnapshot()[collection].find((item) => item.id === id);
}

test('complete the four-station shift with the documented timers and replay the save', () => {
  const game = new GameEngineFacade();
  const initial = game.getSnapshot();
  assert.strictEqual(game.getSnapshot(), initial);
  assert.throws(() => { initial.units[0].status = 'used'; }, TypeError);
  let observed = 0;
  const unsubscribe = game.subscribe(() => { observed += 1; });

  play(game, 'screen', 'D-101', '450');
  assert.equal(observed, 1);
  unsubscribe();
  play(game, 'recover', 'D-101', 'discharge');
  play(game, 'process', 'WB-101', 'SAGM');
  assert.equal(view(game, 'units', 'RBC-101').status, 'quarantined');
  assert.equal(act(game, 'reserve', 'P-201', 'RBC-101').ok, false);
  play(game, 'reserve', 'P-201', 'RBC-010');
  play(game, 'issue', 'P-201');
  play(game, 'start', 'P-201');
  assert.equal(act(game, 'start', 'P-201').ok, false);

  advanceTo(game, 10);
  play(game, 'screen', 'D-102', 'defer');
  advanceTo(game, 12);
  assert.equal(act(game, 'reserve', 'P-202', 'RBC-012').ok, false);
  play(game, 'reserve', 'P-202', 'RBC-011');
  advanceTo(game, 19);
  assert.equal(view(game, 'units', 'RBC-101').status, 'quarantined');
  advanceTo(game, 20);
  assert.equal(view(game, 'units', 'RBC-101').status, 'available');
  play(game, 'screen', 'D-103', 'recheck');
  advanceTo(game, 28);
  assert.equal(act(game, 'reserve', 'P-203', 'FFP-101').ok, false);
  play(game, 'thaw', 'FFP-101');
  assert.equal(view(game, 'units', 'FFP-101').expiresAt, 28 + day);
  play(game, 'reserve', 'P-203', 'FFP-101');
  advanceTo(game, 34);
  assert.equal(view(game, 'donors', 'D-103').status, 'rechecking');
  advanceTo(game, 35);
  play(game, 'screen', 'D-103', '450');
  play(game, 'process', 'WB-103');
  play(game, 'screen', 'D-104', '350');
  play(game, 'process', 'WB-104');
  play(game, 'recover', 'D-104', 'rest');
  advanceTo(game, 40);
  play(game, 'reserve', 'P-204', 'PLT-101');
  advanceTo(game, 45);
  play(game, 'recover', 'D-104', 'discharge');
  advanceTo(game, 55);
  assert.equal(view(game, 'units', 'PLT-104'), undefined);
  assert.equal(view(game, 'units', 'RBC-103').status, 'discarded');
  advanceTo(game, 57);
  play(game, 'issue', 'P-202');
  play(game, 'start', 'P-202');
  advanceTo(game, 73);
  play(game, 'issue', 'P-203');
  play(game, 'start', 'P-203');
  advanceTo(game, 85);
  play(game, 'issue', 'P-204');
  play(game, 'start', 'P-204');
  advanceTo(game, 90);
  assert.equal(act(game, 'alert', 'P-204', 'notify').ok, false);
  for (const step of ['stop', 'support', 'notify']) play(game, 'alert', 'P-204', step);

  advanceTo(game, 120);
  const completed = game.getSnapshot();
  assert.deepEqual(completed.metrics, { done: 4, missed: 0, wasted: 4, blocks: 3 });
  assert.equal(completed.kpi.expiredCost, 1006.32);
  assert.equal(completed.ended, true);
  assert.deepEqual(GameEngineFacade.fromSave(game.exportSave()).getSnapshot(), completed);
  assert.equal(act(game, 'advance', null, 1).ok, false);
  assert.throws(() => GameEngineFacade.fromSave('{"version":1,"actions":[]}'), /บันทึกรุ่น 1/);
  assert.throws(() => GameEngineFacade.fromSave('{"version":2,"scenario":"training","actions":[{"type":"advance","value":-1}]}'));
});

test('urgency and the 30-minute cold-chain deadline stay independent on single and batched ticks', () => {
  const games = Array.from({ length: 2 }, () => new GameEngineFacade());
  for (const game of games) {
    play(game, 'reserve', 'P-201', 'RBC-010');
    play(game, 'issue', 'P-201');
    assert.equal(act(game, 'issue', 'P-201').ok, false);
    advanceTo(game, 5);
    assert.equal(view(game, 'orders', 'P-201').status, 'issued');
  }
  advanceTo(games[0], 29);
  for (let tick = 5; tick < 29; tick += 1) play(games[1], 'advance', null, 1);
  assert.deepEqual(games[0].getSnapshot(), games[1].getSnapshot());
  advanceTo(games[0], 30);
  assert.equal(view(games[0], 'orders', 'P-201').status, 'missed');
  assert.equal(view(games[0], 'orders', 'P-201').issuedAt, 0);
  assert.equal(view(games[0], 'orders', 'P-201').unitId, 'RBC-010');
  assert.equal(view(games[0], 'units', 'RBC-010').status, 'discarded');
  assert.equal(act(games[0], 'start', 'P-201').ok, false);
});

test('advanced shift models CRP, replenishment, equipment failure and a selectable adverse reaction', () => {
  const game = new GameEngineFacade('emergency');
  play(game, 'screen', 'D-101', '450');
  play(game, 'process', 'WB-101');
  play(game, 'replenish');
  advanceTo(game, 20);
  assert.equal(view(game, 'units', 'RBC-900').status, 'available');
  advanceTo(game, 75);
  assert.equal(game.getSnapshot().zones.PLT.agitating, false);
  play(game, 'pbm', 'P-205');
  advanceTo(game, 95);
  play(game, 'reserve', 'P-206', 'RBC-013');
  advanceTo(game, 121);
  assert.equal(view(game, 'units', 'PLT-101').status, 'discarded');
  play(game, 'repair');
  advanceTo(game, 125);
  assert.equal(act(game, 'reserve', 'P-207', 'RBC-011').ok, false);
  play(game, 'reserve-training', 'P-207', 'RBC-011');
  advanceTo(game, 140);
  assert.equal(view(game, 'orders', 'P-206').status, 'ready');
  advanceTo(game, 160);
  assert.equal(view(game, 'orders', 'P-206').status, 'waiting');
  assert.equal(view(game, 'units', 'RBC-013').status, 'available');
  play(game, 'type-screen', 'P-206');
  assert.equal(game.getSnapshot().kpi.saved, 80);
  advanceTo(game, 170);
  play(game, 'issue', 'P-207');
  play(game, 'start', 'P-207');
  assert.equal(view(game, 'orders', 'P-207').simulatedReaction, 'Hyperkalemia');
  assert.equal(view(game, 'orders', 'P-207').status, 'alert');
  for (const step of ['stop', 'support', 'notify']) play(game, 'alert', 'P-207', step);
  assert.equal(view(game, 'orders', 'P-207').status, 'escalated');
});

test('screening boundaries, shelf lives, and inverse plasma matching', () => {
  const evaluate = (change) => new ScreeningService().evaluate({
    age: 60, firstTime: true, consent: true, sex: 'F', weight: 50,
    systolic: 160, diastolic: 100, pulse: 100, temperature: 37.5, hb: 12.5,
    sleep: 5, alcoholHours: 24, smokingHours: 1, antibioticDays: 7, nsaidDays: 2, ...change,
  }).choice;
  assert.equal(evaluate({}), '450');
  assert.equal(evaluate({ weight: 49.9 }), '350');
  assert.equal(evaluate({ age: 17, consent: false }), 'defer');
  assert.equal(evaluate({ age: 61 }), 'defer');
  assert.equal(evaluate({ hb: 12.49 }), 'defer');
  assert.equal(evaluate({ systolic: 161 }), 'recheck');
  assert.equal(evaluate({ systolic: 180 }), 'defer');
  assert.equal(evaluate({ nsaidDays: 1 }), 'exclude');
  assert.equal(evaluate({ cancer: true }), 'permanent');
  assert.equal(evaluate({ procedure: 'tattoo', procedureDays: 119 }), 'defer');

  assert.equal(BloodType.compatible({ kind: 'FFP', group: 'AB', rh: '+' }, { kind: 'FFP', group: 'O', rh: '−' }), true);
  assert.equal(BloodType.compatible({ kind: 'FFP', group: 'O' }, { kind: 'FFP', group: 'A' }), false);
  assert.equal(BloodType.compatible({ kind: 'RBC', group: 'O', rh: '−' }, { kind: 'RBC', group: 'A', rh: '+' }), true);
  assert.equal(shelfLife({ kind: 'RBC', additive: 'CPDA-1' }), 35 * day);
  assert.equal(shelfLife({ kind: 'RBC', additive: 'SAGM' }), 42 * day);
  assert.equal(shelfLife({ kind: 'PLT', pooled: true }), 240);
  assert.equal(specialMatch({ kind: 'RBC', collectedAt: 0, irradiated: true }, { profile: 'neonatal' }, 5 * day), true);
  assert.equal(specialMatch({ kind: 'RBC', collectedAt: 0, leukodepleted: true, antigens: ['E'] }, { profile: 'tdt', antibody: 'E' }, 1), false);
});

test('donor profiles and RNG survive replay, and special processing yields the expected products', () => {
  const game = new GameEngineFacade('emergency');
  play(game, 'screen', 'D-109', '450');
  assert.equal(act(game, 'process', 'WB-109', 'ldprc').ok, false);
  advanceTo(game, 46);
  play(game, 'screen', 'D-105', 'exclude');
  play(game, 'process', 'WB-105');
  assert.equal(view(game, 'units', 'PLT-105'), undefined);
  advanceTo(game, 58);
  play(game, 'screen', 'D-106', '450');
  play(game, 'process', 'WB-106');
  advanceTo(game, 78);
  assert.equal(view(game, 'units', 'FFP-106').status, 'discarded');
  assert.ok(game.getSnapshot().activity.some((entry) => /FFP-106.*พลาสมาขุ่น/.test(entry.message)));
  advanceTo(game, 240);
  play(game, 'process', 'WB-109', 'ldprc');
  advanceTo(game, 265);
  assert.equal(view(game, 'units', 'RBC-109').leukodepleted, true);
  play(game, 'reserve', 'P-208', 'RBC-109');
  advanceTo(game, 310);
  play(game, 'issue', 'P-208');
  play(game, 'start', 'P-208');
  advanceTo(game, 315);
  assert.equal(view(game, 'orders', 'P-208').status, 'complete');
  assert.deepEqual(GameEngineFacade.fromSave(game.exportSave()).getSnapshot(), game.getSnapshot());
});
