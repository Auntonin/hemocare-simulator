'use strict';

/**
 * Layered Room Scene Renderer
 * Renders Background Layer -> Interactive Hotspot Layer -> Character Layer
 */
window.SceneRenderer = class SceneRenderer {
  constructor({ bgEl, hotspotLayerEl, characterSlotEl, titleEl, subtitleEl, onHotspotClick, onCharacterClick }) {
    this.bgEl = bgEl;
    this.hotspotLayerEl = hotspotLayerEl;
    this.characterSlotEl = characterSlotEl;
    this.titleEl = titleEl;
    this.subtitleEl = subtitleEl;
    this.onHotspotClick = onHotspotClick;
    this.onCharacterClick = onCharacterClick;

    this.characterSlotEl.addEventListener('click', () => {
      if (this.onCharacterClick) this.onCharacterClick();
    });
  }

  renderRoom(roomConfig, roomCounts = {}) {
    if (this.roomId === roomConfig.id) {
      for (const button of this.hotspotLayerEl.children) {
        if (button.dataset.targetRoom) {
          const count = roomCounts[button.dataset.targetRoom] || 0;
          const badge = button.querySelector('.hotspot-badge');
          if (!badge) continue;
          badge.hidden = count === 0;
          if (badge.textContent !== String(count)) badge.textContent = count;
        }
      }
      return;
    }
    this.roomId = roomConfig.id;
    this.titleEl.textContent = roomConfig.title;
    this.subtitleEl.textContent = roomConfig.subtitle;
    this.bgEl.style.backgroundImage = `url("${roomConfig.bg}")`;
    this.hotspotLayerEl.style.setProperty('--room-art', this.bgEl.style.backgroundImage);
    this.bgEl.parentElement.dataset.room = roomConfig.id;

    this.hotspotLayerEl.innerHTML = '';
    (roomConfig.hotspots || []).forEach((spot) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scene-hotspot' + (spot.targetRoom ? ' is-portal' : '');
      btn.style.left = `${spot.x}%`;
      btn.style.top = `${spot.y}%`;
      btn.dataset.hotspotId = spot.id;

      const count = spot.targetRoom ? (roomCounts[spot.targetRoom] || 0) : 0;
      if (spot.targetRoom) {
        btn.dataset.targetRoom = spot.targetRoom;
        btn.setAttribute('aria-label', spot.label);
        btn.title = spot.label;
      } else {
        btn.setAttribute('aria-pressed', 'false');
      }
      const badgeHtml = spot.targetRoom && !spot.zone ? `<em class="hotspot-badge" ${count ? '' : 'hidden'}>${count}</em>` : '';
      const label = `<span class="hotspot-dot"></span><span class="hotspot-tag">${spot.tag}</span><strong>${spot.label}</strong>${badgeHtml}`;
      btn.innerHTML = spot.targetRoom ? `<span class="portal-label">${label}</span>` : label;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.onHotspotClick) this.onHotspotClick(spot, btn);
      });
      this.hotspotLayerEl.appendChild(btn);
      if (spot.highlight) {
        const highlight = document.createElement('span');
        highlight.className = 'portal-highlight';
        highlight.style.clipPath = spot.highlight;
        highlight.setAttribute('aria-hidden', 'true');
        this.hotspotLayerEl.appendChild(highlight);
      }
    });
  }
};
