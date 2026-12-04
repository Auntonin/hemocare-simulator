'use strict';

/**
 * Pixel-Art Visual Novel Character Sprite Controller
 * Two full portrait poses share one transparent image.
 */
window.CharacterSprite = (function () {
  class Controller {
    constructor(containerEl) {
      this.container = containerEl;
      this.currentId = null;
      this.isTalking = false;
    }

    mount(charId) {
      if (this.currentId === charId) return;
      this.setTalking(false);
      this.currentId = charId;
      this.container.dataset.speaker = charId;
      const sheet = `assets/characters/vn-cast-${charId}.png`;
      this.container.innerHTML = `<span class="cast-frame">
        <img class="char-pixel-img" src="${sheet}" alt="" draggable="false">
      </span>`;
    }

    setTalking(active) {
      this.isTalking = active;
      this.container.dataset.pose = active ? 'speaking' : 'listening';
      this.container.classList.toggle('talking', active);
    }

    react() {
      this.container.classList.remove('react');
      void this.container.offsetWidth;
      this.container.classList.add('react');
    }
  }

  return Controller;
})();
