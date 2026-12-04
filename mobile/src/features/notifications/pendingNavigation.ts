import type { Href } from 'expo-router';

/**
 * Pantalla a la que hay que ir por una notificación tocada. Se guarda aquí porque puede tocarse
 * sin sesión (o con la app cerrada): se navega cuando ya hay sesión, después del login.
 */
let pending: Href | null = null;
const listeners = new Set<() => void>();

export const pendingNavigation = {
  set(target: Href) {
    pending = target;
    listeners.forEach((listener) => listener());
  },
  /** Devuelve la pantalla pendiente y la borra, para no navegar dos veces. */
  take(): Href | null {
    const target = pending;
    pending = null;
    return target;
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
