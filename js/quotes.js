import { getLocalDateKey } from './dates.js';

export const QUOTES = [
  { text: 'La claridad precede a la maestría: define lo esencial antes de acelerar.', author: 'Enfoque diario' },
  { text: 'No se trata de hacer más cosas, sino de hacer que lo importante cuente.', author: 'Principio de foco' },
  { text: 'Pequeñas victorias semanales construyen resultados trimestrales extraordinarios.', author: 'Progreso continuo' },
  { text: 'Lo que se mide con honestidad se puede mejorar con intención.', author: 'Rueda de la Vida' },
  { text: 'La disciplina es recordar lo que realmente quieres por encima de lo que quieres ahora.', author: 'Constancia' },
  { text: 'Un sistema simple ejecutado cada semana vence a un plan perfecto guardado en un cajón.', author: 'Ejecución' },
  { text: 'Protege tu atención como tu recurso más valioso.', author: 'Trabajo profundo' },
  { text: 'El equilibrio no es hacer todo al mismo tiempo, sino darle su lugar a cada área.', author: 'Bienestar' },
  { text: 'Hoy es un buen día para avanzar un paso concreto hacia tu Norte.', author: 'Dirección' },
  { text: 'La energía sigue a la intención: simplifica tus prioridades de esta semana.', author: 'Claridad' },
  { text: 'Cada ajuste pequeño en tu rumbo cambia por completo tu destino a largo plazo.', author: 'Visión' },
  { text: 'Haz menos, pero con presencia total.', author: 'Mindfulness práctico' },
  { text: 'Tu semana refleja tus prioridades reales, no solo tus intenciones.', author: 'Coherencia' },
  { text: 'La constancia silenciosa supera siempre al entusiasmo pasajero.', author: 'Hábitos' },
  { text: 'Descansar también forma parte del progreso sostenible.', author: 'Energía' }
];

/**
 * Devuelve la frase persistida para el día calendario actual o genera una nueva.
 */
export function getDailyQuote(state, forceNew = false) {
  const todayKey = getLocalDateKey();
  const saved = state.dailyQuote;

  if (!forceNew && saved && saved.date === todayKey && typeof saved.index === 'number' && QUOTES[saved.index]) {
    return { quote: QUOTES[saved.index], changed: false, record: saved };
  }

  let nextIndex = Math.floor(Math.random() * QUOTES.length);
  if (forceNew && saved && QUOTES.length > 1 && nextIndex === saved.index) {
    nextIndex = (nextIndex + 1) % QUOTES.length;
  }

  const record = { date: todayKey, index: nextIndex };
  return { quote: QUOTES[nextIndex], changed: true, record };
}
