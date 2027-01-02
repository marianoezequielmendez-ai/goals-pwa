import { loadState, saveState, rolloverHabits } from './state.js';
import { createUI } from './ui.js';

let state = loadState();
if (rolloverHabits(state)) {
  saveState(state);
}

function applyTheme(theme) {
  const normalized = theme === 'light' ? 'light' : 'dark';
  state.theme = normalized;
  document.documentElement.setAttribute('data-theme', normalized);
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', normalized === 'light' ? '#F4F5F7' : '#0A0A0B');
  }
}

const ui = createUI({
  getState: () => state,
  commitState: () => saveState(state),
  applyTheme
});

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  saveState(state);
}

function bindGlobalEvents() {
  document.getElementById('logo-btn')?.addEventListener('click', () => {
    ui.setActiveTab('general');
  });

  document.getElementById('topbar-level-btn')?.addEventListener('click', () => {
    ui.setActiveTab('general');
  });

  document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme);
  document.getElementById('settings-theme-btn')?.addEventListener('click', toggleTheme);

  document.getElementById('history-btn')?.addEventListener('click', () => {
    ui.openModal('history-modal');
  });

  document.getElementById('settings-btn')?.addEventListener('click', () => {
    ui.openModal('settings-modal');
  });

  document.getElementById('clear-history-btn')?.addEventListener('click', () => {
    ui.handleClearHistory();
  });

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    ui.exportJSON();
  });

  const importInput = document.getElementById('import-json-input');
  importInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    ui.importJSON(file, (newState) => {
      state = newState;
    });
    importInput.value = '';
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.closeModal(btn.dataset.closeModal);
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        ui.closeModal(backdrop.id);
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ui.closeModal('history-modal');
      ui.closeModal('settings-modal');
    }
  });

  document.querySelectorAll('.segment-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.setMobilePane(btn.dataset.mobilePane);
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && rolloverHabits(state)) {
      saveState(state);
      ui.renderAll();
    }
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // El registro puede omitirse en contextos no HTTPS (excepto localhost)
      });
    });
  }
}

applyTheme(state.theme);
bindGlobalEvents();
ui.renderAll();
registerServiceWorker();
