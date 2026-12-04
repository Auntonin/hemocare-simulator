'use strict';

const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const { GameEngineFacade } = require('../src/application/engine.js');

test('instant dialogue holds the full speaking pose while blips play', () => {
  const blips = [];
  const timers = new Map();
  let nextTimer = 0;
  const window = {
    HemoManifest: { characters: { lab: { name: 'ต้น', role: 'แล็บ' } } },
    AudioManager: { playSfx: (...args) => blips.push(args), duckMusic() {} },
  };
  const sandbox = vm.createContext({
    window, setInterval: (tick) => { timers.set(++nextTimer, tick); return nextTimer; },
    clearInterval: (timer) => timers.delete(timer),
  });
  for (const file of ['character-sprites.js', 'dialogue-system.js']) {
    vm.runInContext(readFileSync(path.join(__dirname, '..', 'src', 'presentation', file), 'utf8'), sandbox);
  }
  const portrait = { dataset: {}, classList: { add() {}, remove() {}, toggle() {} } };
  const sprite = new window.CharacterSprite(portrait);
  const text = {};
  const dialogue = new window.DialogueSystem({
    boxEl: { addEventListener() {}, classList: { add() {} } }, nameEl: {}, roleEl: {}, textEl: text,
    nextHintEl: {}, spriteController: sprite, workDialogue: { closest: () => ({ open: true }) },
    workSpeaker: {}, workText: {},
  });
  dialogue.setSpeed(0);
  dialogue.say('lab', 'ห้องแล็บพร้อมแล้วครับ');
  assert.equal(text.textContent, 'ห้องแล็บพร้อมแล้วครับ');
  assert.equal(sprite.isTalking, true);
  assert.deepEqual(blips[0], ['blip', 'lab']);
  for (let i = 0; i < 3; i += 1) {
    for (const tick of timers.values()) tick();
    assert.equal(portrait.dataset.pose, 'speaking');
  }
  for (let i = 0; i < 10 && timers.size; i += 1) [...timers.values()][0]();
  assert.equal(sprite.isTalking, false);
  assert.equal(portrait.dataset.pose, 'listening');
  assert.equal(timers.size, 0);
  dialogue.replay();
  assert.equal(sprite.isTalking, true);
  dialogue.stop();
  assert.equal(timers.size, 0);
});

test('the shift clock survives menus, announces arrivals, and ends at 10:00', () => {
  const nodes = new Map();
  const timers = new Map();
  let nextTimer = 0;
  const listeners = {};
  const audio = [];
  const node = (id) => {
    if (!nodes.has(id)) {
      const classes = new Set();
      nodes.set(id, {
        dataset: {},
        classList: {
          toggle() {}, add: (value) => classes.add(value),
          remove: (value) => classes.delete(value), contains: (value) => classes.has(value),
        },
        contains: () => false,
        addEventListener: (name, handler) => { listeners[id + name] = handler; },
        showModal() { this.open = true; },
        close() { this.open = false; },
        setAttribute() {},
        focus() {},
      });
    }
    return nodes.get(id);
  };
  const window = {
    addEventListener() {},
    AudioManager: {
      configure() {}, getSettings: () => ({}), ensureContext() {}, startBgm() {},
      playSfx: (kind) => audio.push(kind),
    },
    SaveManager: { loadSettings: () => ({}), getLatestSave: () => null, saveSlot() {} },
    CharacterSprite: class { mount() {} },
    DialogueSystem: class { say() {} setSpeed() {} },
    SceneRenderer: class { renderRoom() {} },
  };
  const sandbox = {
    window, GameEngineFacade,
    document: {
      getElementById: node, querySelectorAll: () => [],
      querySelector: () => node('debrief').open ? node('debrief') : null,
      addEventListener: (name, handler) => { listeners[name] = handler; },
    },
    setInterval: (tick, delay) => timers.set(++nextTimer, { tick, delay }) && nextTimer,
    clearInterval: (id) => timers.delete(id),
    setTimeout: () => 0,
    clearTimeout() {},
  };
  for (const file of ['assets-manifest.js', 'ui-components.js', 'game-controller.js']) {
    vm.runInNewContext(readFileSync(path.join(__dirname, '..', 'src', 'presentation', file), 'utf8'), sandbox);
  }
  const clock = () => node('clock').textContent;
  const timer = () => [...timers.values()][0];
  assert.equal(clock(), '08:00');
  assert.equal(timers.size, 0);
  listeners['title-newclick']();
  assert.equal(timer().delay, 4000);
  assert.ok(audio.includes('start'));
  timer().tick();
  assert.equal(clock(), '08:01');
  listeners['btn-tasksclick']();
  timer().tick();
  assert.equal(clock(), '08:02');
  listeners['btn-title-menuclick']();
  for (let minute = 2; minute < 10; minute += 1) timer().tick();
  assert.equal(clock(), '08:10');
  assert.match(node('arrival-stack').innerHTML, /D-102/);
  timer().tick();
  timer().tick();
  assert.match(node('arrival-stack').innerHTML, /P-202[\s\S]*D-102/);
  assert.ok(audio.includes('notice'));
  listeners['title-continueclick']();
  assert.equal(timers.size, 1);
  for (let minute = 12; minute < 120; minute += 1) timer().tick();
  assert.equal(clock(), '10:00');
  assert.equal(timers.size, 0);
  assert.equal(node('debrief').open, true);
  listeners['title-continueclick']();
  assert.equal(timers.size, 0);
});
