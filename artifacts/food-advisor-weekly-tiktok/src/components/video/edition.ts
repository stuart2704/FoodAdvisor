import { EDITIONS, editionIndex, showPilot } from './editionRules';
export type { Edition } from './editionRules';
export { EDITIONS };
function editionDate(): string {
  if (typeof window !== 'undefined') {
    const p = new URLSearchParams(window.location.search).get('edition');
    if (p && /^\d{4}-\d{2}-\d{2}$/.test(p)) return p;
  }
  return new Date().toISOString().slice(0, 10);
}
export const EDITION_DATE = editionDate();
export const EDITION = EDITIONS[editionIndex(EDITION_DATE)];
export const SHOW_PILOT = showPilot(EDITION_DATE, Date.now());
export const IS_RENDER = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('render') === '1';
export const ASSETS = ['img/food.jpg', 'img/bg.png', 'img/wordmark.png'];
