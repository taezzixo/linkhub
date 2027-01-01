import type { ZoneId } from '../types';

export type Route =
  | { view: 'zone'; zone: ZoneId }
  | { view: 'arena'; highlightId: string | null }
  | { view: 'saved'; sharedKitParam: string | null }
  | { view: 'item'; id: string }
  | { view: 'recipe'; id: string };

export function parseRoute(pathname: string, search: string, defaultZone: ZoneId = 'life'): Route {
  const clean = pathname.replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/life') return { view: 'zone', zone: 'life' };
  if (clean === '/builder') return { view: 'zone', zone: 'builder' };
  if (clean === '/arena') return { view: 'arena', highlightId: params.get('highlight') };
  if (clean === '/saved') return { view: 'saved', sharedKitParam: params.get('kit') };

  const itemMatch = clean.match(/^\/r\/([a-z0-9-]+)$/i);
  if (itemMatch) return { view: 'item', id: itemMatch[1] };

  const recipeMatch = clean.match(/^\/recipe\/([a-z0-9-]+)$/i);
  if (recipeMatch) return { view: 'recipe', id: recipeMatch[1] };

  return { view: 'zone', zone: defaultZone };
}

export function routeToPath(route: Route): string {
  switch (route.view) {
    case 'zone':
      return route.zone === 'builder' ? '/builder' : '/life';
    case 'arena':
      return route.highlightId
        ? `/arena?highlight=${encodeURIComponent(route.highlightId)}`
        : '/arena';
    case 'saved':
      return route.sharedKitParam ? `/saved?kit=${encodeURIComponent(route.sharedKitParam)}` : '/saved';
    case 'item':
      return `/r/${encodeURIComponent(route.id)}`;
    case 'recipe':
      return `/recipe/${encodeURIComponent(route.id)}`;
  }
}
