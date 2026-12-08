import { dehydrate, hydrate } from '@tanstack/react-query';
import type { DehydratedState, Query, QueryClient } from '@tanstack/react-query';

/**
 * Copia de las consultas en el navegador para usar el panel sin conexión (PWA).
 *
 * El service worker guarda la interfaz, pero no los datos: la API es POST /graphql y esas respuestas no se
 * guardan en caché. Por eso la caché de TanStack Query (tareas, inicio, sitios, evidencias, usuarios…) se
 * copia a `localStorage` cada vez que cambia y se restaura al abrir el panel. Con red, cada pantalla vuelve a
 * pedir sus datos y la copia se actualiza; sin red, TanStack Query pausa las peticiones y se ve la copia.
 *
 * La copia pertenece a una empresa y un usuario: otro usuario en el mismo navegador nunca la ve, y se borra al
 * cerrar sesión.
 */

/** Lo mínimo de `localStorage` que se usa; en las pruebas se usa uno en memoria. */
export interface CacheStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

export const QUERY_CACHE_PREFIX = 'trazent.querycache.';
/** Sube este número si cambia la forma de los datos guardados: las copias anteriores se descartan. */
export const QUERY_CACHE_VERSION = 1;
/** Una copia más vieja que esto no se restaura. */
export const QUERY_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** `localStorage` guarda unos 5 MB por sitio; la copia se limita para dejar lugar a la sesión y la cola. */
export const QUERY_CACHE_MAX_CHARS = 2_000_000;
const SAVE_DELAY_MS = 1_000;

interface PersistedCache {
  version: number;
  savedAt: number;
  state: DehydratedState;
}

const storageKey = (owner: string) => `${QUERY_CACHE_PREFIX}${owner}`;

/** Solo consultas con datos. Los reportes pueden ser grandes y la búsqueda de direcciones es de un servicio externo. */
export function shouldPersistQuery(query: Query): boolean {
  if (query.state.status !== 'success') return false;
  const [scope, kind] = query.queryKey as unknown[];
  if (scope === 'attendances' && kind === 'report') return false;
  if (scope === 'geocoding') return false;
  return true;
}

export function restoreQueryCache(
  client: QueryClient,
  storage: CacheStorage | null,
  owner: string | null,
  now = Date.now(),
) {
  if (!storage || !owner) return false;
  try {
    const raw = storage.getItem(storageKey(owner));
    if (!raw) return false;
    const saved = JSON.parse(raw) as PersistedCache;
    if (saved.version !== QUERY_CACHE_VERSION || now - saved.savedAt > QUERY_CACHE_MAX_AGE_MS) {
      storage.removeItem(storageKey(owner));
      return false;
    }
    hydrate(client, saved.state);
    return true;
  } catch {
    return false;
  }
}

export function saveQueryCache(
  client: QueryClient,
  storage: CacheStorage | null,
  owner: string | null,
  now = Date.now(),
) {
  if (!storage || !owner) return false;
  const state = dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery });
  const json = JSON.stringify({ version: QUERY_CACHE_VERSION, savedAt: now, state } satisfies PersistedCache);
  if (json.length > QUERY_CACHE_MAX_CHARS) return false;
  try {
    storage.setItem(storageKey(owner), json);
    return true;
  } catch {
    // Almacenamiento lleno o bloqueado: el panel sigue funcionando, solo sin copia sin conexión.
    return false;
  }
}

/** Borra las copias de todos los usuarios (al cerrar sesión). */
export function clearQueryCache(storage: CacheStorage | null) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(QUERY_CACHE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch {
    // Nada que borrar.
  }
}

/**
 * Restaura la copia de `owner()` y la mantiene al día: guarda (con un segundo de espera para agrupar cambios)
 * cada vez que la caché cambia, y al ocultar o cerrar la pestaña. Devuelve la función que detiene el guardado.
 */
export function persistQueryCache(client: QueryClient, storage: CacheStorage | null, owner: () => string | null) {
  restoreQueryCache(client, storage, owner());

  let timer: ReturnType<typeof setTimeout> | undefined;
  const saveNow = () => {
    clearTimeout(timer);
    timer = undefined;
    saveQueryCache(client, storage, owner());
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(saveNow, SAVE_DELAY_MS);
  };

  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type === 'added' || event.type === 'removed' || event.type === 'updated') schedule();
  });
  const onHide = () => {
    if (typeof document === 'undefined' || document.visibilityState === 'hidden') saveNow();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', onHide);
  }

  return () => {
    unsubscribe();
    clearTimeout(timer);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', saveNow);
      document.removeEventListener('visibilitychange', onHide);
    }
  };
}
