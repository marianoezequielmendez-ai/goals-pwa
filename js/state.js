import { getPeriodKey, formatPeriodKeyLabel } from './dates.js';

const STORAGE_KEY = 'goals_panel_state_v1';
const THEME_KEY = 'goals_theme_v1';

export const POINTS_REWARD = {
  habit: 10,
  weekly: 25,
  quarterly: 100
};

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
    weeklyGoals: [],
    habits: []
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
    points: 0,
    history: [],
    complianceHistory: []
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

export function addPoints(state, delta) {
  const current = Number.isFinite(state.points) ? state.points : 0;
  state.points = Math.max(0, Math.round(current + delta));
}

export function getLevelInfo(points = 0) {
  const safePts = Math.max(0, Math.floor(Number(points) || 0));
  let level = 1;
  while (50 * (level + 1) * level <= safePts) {
    level++;
  }
  const currentLevelMin = 50 * level * (level - 1);
  const nextLevelAt = 50 * (level + 1) * level;
  const span = Math.max(1, nextLevelAt - currentLevelMin);
  const progressPct = Math.min(100, Math.round(((safePts - currentLevelMin) / span) * 100));
  return {
    level,
    points: safePts,
    currentLevelMin,
    nextLevelAt,
    progressPct,
    pointsToNext: Math.max(0, nextLevelAt - safePts)
  };
}

export function addComplianceEntry(state, { kind, status, areaName, title, detail, points = 0 }) {
  if (!Array.isArray(state.complianceHistory)) state.complianceHistory = [];
  state.complianceHistory.unshift({
    id: uid('comp'),
    timestamp: new Date().toISOString(),
    kind,
    status,
    areaName,
    title,
    detail,
    points
  });
  if (state.complianceHistory.length > 400) {
    state.complianceHistory.length = 400;
  }
}

/**
 * Revisa todos los hábitos y reinicia los que cambiaron de período,
 * registrando en complianceHistory si el período anterior se cumplió o no.
 */
export function rolloverHabits(state, now = new Date()) {
  let changed = false;
  for (const area of state.areas) {
    if (!Array.isArray(area.habits)) {
      area.habits = [];
      continue;
    }
    for (const habit of area.habits) {
      const currentKey = getPeriodKey(habit.period, now);
      if (!habit.periodKey) {
        habit.periodKey = currentKey;
        changed = true;
        continue;
      }
      if (habit.periodKey !== currentKey) {
        const count = Number(habit.count) || 0;
        const target = Math.max(1, Number(habit.target) || 1);
        const status = count >= target ? 'completed' : count > 0 ? 'partial' : 'missed';
        const periodLabel = formatPeriodKeyLabel(habit.period, habit.periodKey);
        addComplianceEntry(state, {
          kind: 'habit',
          status,
          areaName: area.name,
          title: habit.text,
          detail: `${count}/${target} · ${periodLabel}`,
          points: 0
        });
        habit.count = 0;
        habit.periodKey = currentKey;
        changed = true;
      }
    }
  }
  return changed;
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
    let habits = [];
    try {
      quarterlyGoals = validateGoals(a.quarterlyGoals, 'trimestral');
      weeklyGoals = validateGoals(a.weeklyGoals, 'semanal');
      if (a.habits !== undefined) {
        if (!Array.isArray(a.habits)) {
          throw new Error(`La lista de hábitos de "${a.name}" es inválida.`);
        }
        habits = a.habits
          .map((h) => {
            if (!h || typeof h !== 'object' || typeof h.text !== 'string') return null;
            const text = h.text.trim();
            if (!text) return null;
            const period = h.period === 'week' || h.period === 'month' ? h.period : 'day';
            const target = Math.min(31, Math.max(1, Math.round(Number(h.target) || 1)));
            const count = Math.min(target, Math.max(0, Math.round(Number(h.count) || 0)));
            return {
              id: typeof h.id === 'string' && h.id.trim() ? h.id : uid('hab'),
              text,
              period,
              target,
              count,
              periodKey: typeof h.periodKey === 'string' ? h.periodKey : ''
            };
          })
          .filter(Boolean);
      }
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
      weeklyGoals,
      habits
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

  const points = Number.isFinite(Number(data.points)) ? Math.max(0, Math.round(Number(data.points))) : 0;

  let complianceHistory = [];
  if (data.complianceHistory !== undefined) {
    if (!Array.isArray(data.complianceHistory)) {
      return { ok: false, error: 'El historial de cumplimiento debe ser una lista.' };
    }
    complianceHistory = data.complianceHistory
      .filter((c) => c && typeof c === 'object' && typeof c.timestamp === 'string' && typeof c.title === 'string')
      .map((c) => ({
        id: typeof c.id === 'string' ? c.id : uid('comp'),
        timestamp: c.timestamp,
        kind: typeof c.kind === 'string' ? c.kind : 'habit',
        status: c.status === 'missed' || c.status === 'partial' ? c.status : 'completed',
        areaName: typeof c.areaName === 'string' ? c.areaName : '',
        title: c.title,
        detail: typeof c.detail === 'string' ? c.detail : '',
        points: Number.isFinite(Number(c.points)) ? Number(c.points) : 0
      }));
  }

  return {
    ok: true,
    state: {
      version: 1,
      theme,
      activeTab,
      customQuarterEnd,
      dailyQuote,
      areas: normalizedAreas,
      points,
      history,
      complianceHistory
    }
  };
}
