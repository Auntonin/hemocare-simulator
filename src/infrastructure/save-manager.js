'use strict';

/**
 * HemoCare Save Slots & Settings Persistence (following save-systems & visual-novel skills)
 * - Versioned plain-data JSON snapshots in localStorage
 * - 3 manual save slots + 1 autosave slot
 * - Persistent user preferences (audio + text speed)
 */
window.SaveManager = (function () {
  const SAVE_VERSION = 1;
  const SLOT_PREFIX = 'hemocare_save_v1_';
  const SETTINGS_KEY = 'hemocare_settings_v1';
  const SLOTS = ['autosave', 'slot-1', 'slot-2', 'slot-3'];

  const DEFAULT_SETTINGS = {
    bgmVolume: 0.45,
    sfxVolume: 0.70,
    muted: false,
    clockSpeed: 1,
    textSpeed: 24, // ms per char (0 = instant, 14 = fast, 24 = normal, 42 = slow)
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, ...settings }));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  function saveSlot(slotId, { engineSave, currentRoom, roomTitle, minuteLabel, doneCount, clockSpeed }) {
    if (!SLOTS.includes(slotId)) return false;
    const payload = {
      version: SAVE_VERSION,
      slotId,
      savedAt: new Date().toISOString(),
      currentRoom,
      roomTitle,
      minuteLabel,
      doneCount,
      clockSpeed,
      engineSave,
    };
    try {
      localStorage.setItem(SLOT_PREFIX + slotId, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  function readSlot(slotId) {
    if (!SLOTS.includes(slotId)) return null;
    try {
      const raw = localStorage.getItem(SLOT_PREFIX + slotId);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== SAVE_VERSION || typeof parsed.engineSave !== 'string' || !parsed.engineSave) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function deleteSlot(slotId) {
    if (!SLOTS.includes(slotId)) return false;
    try {
      localStorage.removeItem(SLOT_PREFIX + slotId);
      return true;
    } catch {
      return false;
    }
  }

  function listSlots() {
    return SLOTS.map((id) => ({
      id,
      label: id === 'autosave' ? 'บันทึกอัตโนมัติ (Autosave)' : `ช่องบันทึก ${id.split('-')[1]}`,
      data: readSlot(id),
    }));
  }

  function hasAnySave() {
    return SLOTS.some((id) => readSlot(id) !== null);
  }

  function getLatestSave() {
    const filled = listSlots()
      .map((s) => s.data)
      .filter(Boolean)
      .sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
    return filled[0] || null;
  }

  return {
    loadSettings,
    saveSettings,
    saveSlot,
    readSlot,
    deleteSlot,
    listSlots,
    hasAnySave,
    getLatestSave,
  };
})();
