// Pure rules (no DOM), tested by edition.test.mjs. Prepared rotating weekly copy editions, chosen deterministically from ?edition=YYYY-MM-DD (Monday).
export interface Edition {
  id: string; hookA: string; hookB: string; hookPill: string; dinerLead: string; cuisines: string[];
  dinerLine: string; ownerA: string; ownerB: string; lockA: string; lockB: string;
}
export const EDITIONS: Edition[] = [
  { id: 'A-hungry', hookA: 'Hungry', hookB: 'in Cardiff?', hookPill: 'Your week of eating out starts here', dinerLead: 'Tonight feels like', cuisines: ['Thai', 'Italian', 'Brunch', 'Curry', 'Sushi', 'Tapas'], dinerLine: 'Browse Cardiff restaurants by cuisine.', ownerA: 'You cook.', ownerB: 'We post.', lockA: 'Eat well,', lockB: 'Cardiff.' },
  { id: 'B-weekend', hookA: 'Weekend', hookB: 'plans?', hookPill: 'Start with where to eat in Cardiff', dinerLead: 'This weekend is', cuisines: ['Pizza', 'Ramen', 'Burgers', 'Mezze', 'Dim sum', 'Pho'], dinerLine: 'Explore Cardiff listings by cuisine.', ownerA: 'Busy kitchen?', ownerB: 'We post.', lockA: 'Table for two,', lockB: 'Cardiff?' },
  { id: 'C-craving', hookA: 'Craving', hookB: 'something new?', hookPill: 'Cardiff has more on the menu', dinerLead: 'Why not try', cuisines: ['Korean', 'Greek', 'Mexican', 'Lebanese', 'Indian', 'Spanish'], dinerLine: 'Find Cardiff restaurants by cuisine.', ownerA: 'Great food.', ownerB: 'Now seen.', lockA: 'Try somewhere', lockB: 'new.' },
  { id: 'D-midweek', hookA: 'Midweek', hookB: 'treat?', hookPill: 'No need to wait for Friday', dinerLead: 'Tonight it could be', cuisines: ['Noodles', 'Seafood', 'Tacos', 'Pasta', 'Biryani', 'Brunch'], dinerLine: 'Browse Cardiff listings by cuisine.', ownerA: 'Your menu,', ownerB: 'our posts.', lockA: 'Eat out,', lockB: 'Cardiff.' },
];
const ANCHOR = Date.UTC(2026, 10, 2); // Monday 2 Nov 2026
// Pilot applications close 1 Dec 2026 13:57 UK time (GMT in December).
export const PILOT_EXPIRY_MS = Date.UTC(2026, 11, 1, 13, 57);
const WEEK_MS = 7 * 864e5;
export function editionIndex(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const w = Math.floor((Date.UTC(y, m - 1, d) - ANCHOR) / WEEK_MS);
  return ((w % EDITIONS.length) + EDITIONS.length) % EDITIONS.length;
}
/** Pilot wording only if the whole 7-day upload window ends before expiry AND it is still before expiry now. */
export function showPilot(date: string, nowMs: number): boolean {
  const [y, m, d] = date.split('-').map(Number);
  const windowEnd = Date.UTC(y, m - 1, d) + WEEK_MS; // conservative: UTC midnight + 7 days covers UK Monday-to-Monday
  return windowEnd <= PILOT_EXPIRY_MS && nowMs < PILOT_EXPIRY_MS;
}
