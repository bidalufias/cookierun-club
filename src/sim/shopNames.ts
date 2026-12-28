import type { RouteId } from './route';

// The public name can change without changing route IDs, saves or replays.
export const SHOP_NAMES = {
  '3': 'Butterdash',
  '5': 'Tart Theory',
} as const satisfies Record<RouteId, string>;
