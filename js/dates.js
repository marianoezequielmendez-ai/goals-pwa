/**
 * Utilidades de fechas en español, semana ISO-8601 (lunes a domingo) y trimestre.
 */

export function formatSpanishDate(date = new Date()) {
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(date);
}

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Calcula el número de semana ISO-8601 empezando los lunes (como Google Calendar)
 * y los días restantes hasta el domingo.
 */
export function getISOWeekInfo(date = new Date()) {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7; // 1 = lunes, 7 = domingo
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  const daysUntilSunday = 7 - dayNum;
  return { weekNumber, isoYear: utc.getUTCFullYear(), daysUntilSunday };
}

export function getPeriodKey(period, date = new Date()) {
  if (period === 'week') {
    const { weekNumber, isoYear } = getISOWeekInfo(date);
    return `${isoYear}-W${String(weekNumber).padStart(2, '0')}`;
  }
  if (period === 'month') {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return getLocalDateKey(date);
}

export function getPeriodShortName(period) {
  if (period === 'week') return 'semana';
  if (period === 'month') return 'mes';
  return 'día';
}

export function formatPeriodKeyLabel(period, periodKey) {
  if (!periodKey) return '';
  if (period === 'week') {
    const [y, w] = periodKey.split('-W');
    return `Semana ${w} (${y})`;
  }
  if (period === 'month') {
    const [y, m] = periodKey.split('-').map(Number);
    const d = new Date(y, (m || 1) - 1, 1);
    return new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(d);
  }
  const [y, m, d] = periodKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
}

/**
 * Devuelve la fecha de cierre automático del trimestre calendario actual
 * (último día de marzo, junio, septiembre o diciembre) o la fecha personalizada.
 */
export function getQuarterInfo(customEndDateStr = null, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let endDate = null;
  let isCustom = false;

  if (customEndDateStr && /^\d{4}-\d{2}-\d{2}$/.test(customEndDateStr)) {
    const [y, m, d] = customEndDateStr.split('-').map(Number);
    const parsed = new Date(y, m - 1, d);
    if (!Number.isNaN(parsed.getTime())) {
      endDate = parsed;
      isCustom = true;
    }
  }

  if (!endDate) {
    const qMonth = Math.floor(today.getMonth() / 3) * 3 + 2; // 2 (Mar), 5 (Jun), 8 (Sep), 11 (Dic)
    endDate = new Date(today.getFullYear(), qMonth + 1, 0);
  }

  const diffDays = Math.round((endDate.getTime() - today.getTime()) / 86400000);
  const quarterNumber = Math.floor(today.getMonth() / 3) + 1;
  const formattedEnd = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(endDate);

  return {
    quarterNumber,
    endDateStr: getLocalDateKey(endDate),
    formattedEnd,
    daysRemaining: diffDays,
    isCustom
  };
}

/**
 * Formatea la última vez que cambió la puntuación: Hoy, Ayer o Hace Xd.
 */
export function formatRelativeScoreChange(isoString, now = new Date()) {
  if (!isoString) return 'Sin cambios';
  const changed = new Date(isoString);
  if (Number.isNaN(changed.getTime())) return 'Sin cambios';

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const changedDay = new Date(changed.getFullYear(), changed.getMonth(), changed.getDate());
  const diffDays = Math.round((today.getTime() - changedDay.getTime()) / 86400000);

  if (diffDays <= 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  return `Hace ${diffDays}d`;
}

export function formatDateTime(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}
