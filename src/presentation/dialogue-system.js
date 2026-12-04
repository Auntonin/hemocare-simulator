'use strict';

/**
 * Visual Novel / RPG Dialogue System
 * - Typewriter text reveal with configurable speed (instant / fast / normal / slow)
 * - Full portrait poses and nonverbal dialogue sounds
 * - Backlog history (up to 60 lines)
 */
window.DialogueSystem = class DialogueSystem {
  constructor({ boxEl, nameEl, roleEl, textEl, nextHintEl, spriteController, workDialogue, workSpeaker, workText }) {
    this.boxEl = boxEl;
    this.nameEl = nameEl;
    this.roleEl = roleEl;
    this.textEl = textEl;
    this.nextHintEl = nextHintEl;
    this.sprite = spriteController;
    this.workDialogue = workDialogue;
    this.workSpeaker = workSpeaker;
    this.workText = workText;
    this.speechTimer = null;
    this.typeTimer = null;
    this.fullText = '';
    this.charIndex = 0;
    this.isTyping = false;
    this.textSpeed = 24;
    this.history = [];

    this.boxEl.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      if (this.isTyping) {
        this.stop();
      }
    });
  }

  setSpeed(msPerChar) {
    this.textSpeed = Number(msPerChar);
  }

  getHistory() {
    return this.history.slice();
  }

  say(speakerId, text, customName = null, customRole = null) {
    const manifest = window.HemoManifest;
    const charMeta = manifest.characters[speakerId] || manifest.characters.nurse;
    const speakerName = customName || charMeta.name;

    this.history.push({ speaker: speakerName, text, at: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) });
    if (this.history.length > 60) this.history.shift();

    this.stopSpeech();
    this.sprite.mount(speakerId);
    this.speakerId = speakerId;

    this.nameEl.textContent = speakerName;
    this.roleEl.textContent = customRole || charMeta.role;
    this.workDialogue.hidden = !this.workDialogue.closest('dialog').open;
    this.workSpeaker.textContent = speakerName;
    this.fullText = text;
    this.charIndex = 0;
    this.boxEl.classList.add('visible');

    clearInterval(this.typeTimer);
    this.playSpeech();
    if (this.textSpeed <= 0) {
      this.finishTyping();
      return;
    }

    this.showText('');
    this.isTyping = true;
    this.nextHintEl.textContent = 'คลิกกล่องข้อความเพื่อแสดงทั้งหมด';
    this.typeTimer = setInterval(() => {
      this.charIndex += 1;
      this.showText(this.fullText.slice(0, this.charIndex));
      if (this.charIndex >= this.fullText.length) {
        this.finishTyping();
      }
    }, this.textSpeed);
  }

  finishTyping() {
    clearInterval(this.typeTimer);
    this.showText(this.fullText);
    this.isTyping = false;
    this.nextHintEl.textContent = 'คลิกที่ตัวละครหรือจุดในฉากเพื่อโต้ตอบ';
  }

  showText(text) {
    this.textEl.textContent = text;
    this.workText.textContent = text;
  }

  playSpeech() {
    if (!this.fullText) return;
    const audio = window.AudioManager;
    const duration = Math.max(420, Math.min(5000, this.fullText.length * (this.textSpeed || 22)));
    const cadence = 105;
    let beats = 0;
    this.sprite.setTalking(true);
    audio?.duckMusic(true);
    audio?.playSfx('blip', this.speakerId);
    this.speechTimer = setInterval(() => {
      beats += 1;
      if (beats * cadence >= duration) this.stopSpeech();
      else if (beats % 5 !== 3) audio?.playSfx('blip', this.speakerId);
    }, cadence);
  }

  stopSpeech() {
    clearInterval(this.speechTimer);
    this.speechTimer = null;
    this.sprite.setTalking(false);
    window.AudioManager?.duckMusic(false);
  }

  stop() {
    this.stopSpeech();
    this.finishTyping();
  }

  replay() {
    this.stop();
    this.playSpeech();
  }
};
