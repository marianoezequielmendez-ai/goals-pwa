const STORAGE_KEY = 'goals_panel_state_v1';
const THEME_KEY = 'goals_theme_v1';

export function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const DEFAULT_AREA_NAMES = [
  'Finanzas personales',
  'Salud y energía',
  'Carrera/Proyectos',
  'Relaciones',
  'Crecimiento personal',
  'Ocio'
];

export function createArea(name, score = 6) {
  return {
    id: uid('area'),
    name: name.trim(),
    score: Math.min(10, Math.max(1, Math.round(score))),
    lastScoreChange: null,
    north: '',
    quarterlyGoals: [],
    weeklyGoals: []
  };
}

export function createDefaultState() {
  const savedTheme = readStoredTheme();
  return {
    version: 1,
    theme: savedTheme,
    activeTab: 'general',
    customQuarterEnd: null,
    dailyQuote: null,
    areas: [
      { ...createArea(DEFAULT_AREA_NAMES[0], 6), id: 'area_finanzas' },
      { ...createArea(DEFAULT_AREA_NAMES[1], 7), id: 'area_salud' },
      { ...createArea(DEFAULT_AREA_NAMES[2], 7), id: 'area_carrera' },
      { ...createArea(DEFAULT_AREA_NAMES[3], 7), id: 'area_relaciones' },
      { ...createArea(DEFAULT_AREA_NAMES[4], 6), id: 'area_crecimiento' },
      { ...createArea(DEFAULT_AREA_NAMES[5], 5), id: 'area_ocio' }
    ],
    history: []
  };
}

function readStoredTheme() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'light' || t === 'dark') return t;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
  } catch (_) {
    // ignore
  }
  return 'dark';
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const validated = validateState(parsed);
    if (!validated.ok) return createDefaultState();
    return validated.state;
  } catch (_) {
    return createDefaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    localStorage.setItem(THEME_KEY, state.theme === 'light' ? 'light' : 'dark');
    return true;
  } catch (_) {
    return false;
  }
}

export function addHistoryEntry(state, type, areaName, detail) {
  const entry = {
    id: uid('hist'),
    timestamp: new Date().toISOString(),
    type,
    areaName,
    detail
  };
  state.history.unshift(entry);
  if (state.history.length > 300) {
    state.history.length = 300;
  }
}

/**
 * Valida estrictamente la estructura de un archivo JSON importado o almacenado.
 */
export function validateState(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'El archivo no contiene un objeto JSON válido.' };
  }

  if (!Array.isArray(data.areas) || data.areas.length === 0) {
    return { ok: false, error: 'El respaldo debe incluir al menos un área de vida en "areas".' };
  }

  const normalizedAreas = [];
  const seenIds = new Set();

  for (let i = 0; i < data.areas.length; i++) {
    const a = data.areas[i];
    if (!a || typeof a !== 'object') {
      return { ok: false, error: `Área #${i + 1} tiene formato inválido.` };
    }
    if (typeof a.name !== 'string' || !a.name.trim()) {
      return { ok: false, error: `Área #${i + 1} debe tener un nombre válido.` };
    }
    const score = Number(a.score);
    if (!Number.isFinite(score) || score < 1 || score > 10) {
      return { ok: false, error: `El puntaje de "${a.name}" debe estar entre 1 y 10.` };
    }
    const id = typeof a.id === 'string' && a.id.trim() && !seenIds.has(a.id) ? a.id : uid('area');
    seenIds.add(id);

    const validateGoals = (list, label) => {
      if (list === undefined) return [];
      if (!Array.isArray(list)) {
        throw new Error(`La lista ${label} de "${a.name}" es inválida.`);
      }
      return list.map((g, idx) => {
        if (!g || typeof g !== 'object' || typeof g.text !== 'string') {
          throw new Error(`Objetivo #${idx + 1} en ${label} de "${a.name}" es inválido.`);
        }
        return {
          id: typeof g.id === 'string' && g.id.trim() ? g.id : uid('goal'),
          text: g.text.trim(),
          done: Boolean(g.done)
        };
      }).filter((g) => g.text.length > 0);
    };

    let quarterlyGoals = [];
    let weeklyGoals = [];
    try {
      quarterlyGoals = validateGoals(a.quarterlyGoals, 'trimestral');
      weeklyGoals = validateGoals(a.weeklyGoals, 'semanal');
    } catch (err) {
      return { ok: false, error: err.message };
    }

    normalizedAreas.push({
      id,
      name: a.name.trim(),
      score: Math.round(score),
      lastScoreChange: typeof a.lastScoreChange === 'string' ? a.lastScoreChange : null,
      north: typeof a.north === 'string' ? a.north : '',
      quarterlyGoals,
      weeklyGoals
    });
  }

  let customQuarterEnd = null;
  if (data.customQuarterEnd !== undefined && data.customQuarterEnd !== null) {
    if (typeof data.customQuarterEnd !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.customQuarterEnd)) {
      return { ok: false, error: 'La fecha personalizada de trimestre debe tener formato YYYY-MM-DD.' };
    }
    customQuarterEnd = data.customQuarterEnd;
  }

  let history = [];
  if (data.history !== undefined) {
    if (!Array.isArray(data.history)) {
      return { ok: false, error: 'El historial debe ser una lista.' };
    }
    history = data.history
      .filter((h) => h && typeof h === 'object' && typeof h.timestamp === 'string' && typeof h.areaName === 'string')
      .map((h) => ({
        id: typeof h.id === 'string' ? h.id : uid('hist'),
        timestamp: h.timestamp,
        type: typeof h.type === 'string' ? h.type : 'info',
        areaName: h.areaName,
        detail: typeof h.detail === 'string' ? h.detail : ''
      }));
  }

  const theme = data.theme === 'light' || data.theme === 'dark' ? data.theme : readStoredTheme();
  const activeTab =
    typeof data.activeTab === 'string' &&
    (data.activeTab === 'general' || normalizedAreas.some((a) => a.id === data.activeTab))
      ? data.activeTab
      : 'general';

  const dailyQuote =
    data.dailyQuote && typeof data.dailyQuote === 'object' && typeof data.dailyQuote.date === 'string'
      ? data.dailyQuote
      : null;

  return {
    ok: true,
    state: {
      version: 1,
      theme,
      activeTab,
      customQuarterEnd,
      dailyQuote,
      areas: normalizedAreas,
      history
    }
  };
}
