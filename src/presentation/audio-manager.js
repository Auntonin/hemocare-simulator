'use strict';

/**
 * HemoCare Web Audio Engine (following awesome-gamedev-agent-skills/audio-design)
 * - Bus architecture: masterGain <- musicGain (with ducking) & sfxGain
 * - Squared slider-to-gain curve (gain * gain) with true mute at 0
 * - Cozy 16-bit pixel-RPG hospital BGM + typewriter blips & game-feel SFX
 */
window.AudioManager = (function () {
  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let isPlayingBgm = false;

  const state = {
    bgmVolume: 0.45,
    sfxVolume: 0.7,
    muted: false,
  };

  // Gentle cozy C-major pentatonic / warm hospital RPG progression
  const MELODY = [
    523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
    440.00, 0, 523.25, 659.25, 587.33, 0, 392.00, 0,
    523.25, 659.25, 783.99, 880.00, 783.99, 659.25, 587.33, 523.25,
    440.00, 523.25, 587.33, 392.00, 523.25, 0, 0, 0,
  ];
  const BASS = [
    130.81, 130.81, 196.00, 196.00, 146.83, 146.83, 196.00, 196.00,
    110.00, 110.00, 164.81, 164.81, 196.00, 196.00, 130.81, 130.81,
  ];

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();

    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    applyVolumes();
    return true;
  }

  function applyVolumes() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const masterVal = state.muted ? 0 : 1;
    const mVal = state.bgmVolume <= 0 ? 0 : state.bgmVolume * state.bgmVolume * 0.25;
    const sVal = state.sfxVolume <= 0 ? 0 : state.sfxVolume * state.sfxVolume * 0.45;
    masterGain.gain.setTargetAtTime(masterVal, now, 0.03);
    musicGain.gain.setTargetAtTime(mVal, now, 0.05);
    sfxGain.gain.setTargetAtTime(sVal, now, 0.03);
  }

  function configure({ bgmVolume, sfxVolume, muted }) {
    if (typeof bgmVolume === 'number') state.bgmVolume = Math.max(0, Math.min(1, bgmVolume));
    if (typeof sfxVolume === 'number') state.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    if (typeof muted === 'boolean') state.muted = muted;
    applyVolumes();
  }

  function getSettings() {
    return { ...state };
  }

  function playTone(freq, duration, type, bus, volume = 0.3, slideTo = null) {
    if (!ensureContext() || state.muted || !freq) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function startBgm() {
    if (!ensureContext() || isPlayingBgm) return;
    isPlayingBgm = true;
    bgmStep = 0;
    bgmTimer = setInterval(() => {
      if (state.muted || state.bgmVolume <= 0 || !ctx || ctx.state !== 'running') return;
      const mel = MELODY[bgmStep % MELODY.length];
      if (mel) playTone(mel, 0.26, 'triangle', musicGain, 0.24);
      if (bgmStep % 2 === 0) {
        const bass = BASS[Math.floor(bgmStep / 2) % BASS.length];
        if (bass) playTone(bass, 0.38, 'sine', musicGain, 0.22);
      }
      bgmStep += 1;
    }, 260);
  }

  function stopBgm() {
    isPlayingBgm = false;
    clearInterval(bgmTimer);
  }

  function duckMusic(active) {
    if (!ctx || !musicGain) return;
    const base = state.bgmVolume <= 0 ? 0 : state.bgmVolume * state.bgmVolume * 0.25;
    musicGain.gain.setTargetAtTime(active ? base * 0.55 : base, ctx.currentTime, 0.08);
  }

  function playSfx(kind, speakerId = 'nurse') {
    if (!ensureContext() || state.muted || state.sfxVolume <= 0) return;
    if (kind === 'blip') {
      const pitchMap = { nurse: 580, donor: 460, lab: 410, patient: 640 };
      const base = pitchMap[speakerId.split('-')[0]] || 520;
      playTone(base + (Math.random() * 40 - 20), 0.045, 'square', sfxGain, 0.08);
    } else if (kind === 'click') {
      playTone(720, 0.06, 'triangle', sfxGain, 0.2, 520);
    } else if (kind === 'room') {
      playTone(440, 0.08, 'triangle', sfxGain, 0.18);
      setTimeout(() => playTone(660, 0.12, 'triangle', sfxGain, 0.18), 55);
    } else if (kind === 'notice') {
      playTone(698.46, 0.10, 'sine', sfxGain, 0.26);
      setTimeout(() => playTone(1046.5, 0.22, 'triangle', sfxGain, 0.2), 95);
    } else if (kind === 'start' || kind === 'success') {
      playTone(523.25, 0.09, 'triangle', sfxGain, 0.24);
      setTimeout(() => playTone(659.25, 0.09, 'triangle', sfxGain, 0.24), 70);
      setTimeout(() => playTone(783.99, 0.16, 'triangle', sfxGain, 0.26), 140);
    } else if (kind === 'error') {
      playTone(220, 0.12, 'sawtooth', sfxGain, 0.18, 150);
      setTimeout(() => playTone(170, 0.15, 'sawtooth', sfxGain, 0.18, 130), 90);
    } else if (kind === 'alert') {
      playTone(880, 0.14, 'square', sfxGain, 0.22);
      setTimeout(() => playTone(660, 0.14, 'square', sfxGain, 0.22), 160);
      setTimeout(() => playTone(880, 0.18, 'square', sfxGain, 0.24), 320);
    }
  }

  return {
    ensureContext,
    configure,
    getSettings,
    startBgm,
    stopBgm,
    duckMusic,
    playSfx,
  };
})();
