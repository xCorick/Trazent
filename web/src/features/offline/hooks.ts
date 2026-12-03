import { useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useAuth } from '@/context/AuthContext';
import { taskService } from '@/features/tasks/api';
import { queryKeys } from '@/services/queryKeys';
import { OUTBOX_KEY, taskOutbox } from './outbox';
import type { QueuedTask } from './outbox';
import { syncQueuedTasks } from './sync';

const subscribeOnline = (callback: () => void) => {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
};

/** true si el navegador cree tener red. Puede decir «en línea» sin internet real: los envíos lo confirman. */
export const useOnlineStatus = () =>
  useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

// Otra pestaña del panel cambió la cola: se vuelve a leer.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === OUTBOX_KEY) taskOutbox.notify();
  });
}

/** Tareas en cola de la sesión actual (empresa y usuario). */
export function useQueuedTasks(): QueuedTask[] {
  const { user, companyCode } = useAuth();
  const cache = useRef<{ raw: string; items: QueuedTask[] }>({ raw: '', items: [] });

  const snapshot = useCallback(() => {
    const items = user && companyCode ? taskOutbox.list({ companyCode, userId: user.id }) : [];
    const raw = JSON.stringify(items);
    // useSyncExternalStore exige devolver el mismo objeto mientras no cambie.
    if (raw !== cache.current.raw) cache.current = { raw, items };
    return cache.current.items;
  }, [user, companyCode]);

  return useSyncExternalStore(taskOutbox.subscribe, snapshot, snapshot);
}

const SYNC_INTERVAL_MS = 60_000;

/** Una sola sincronización a la vez en toda la página, aunque el hook esté montado en varios lugares. */
let syncing = false;

/**
 * Envía la cola al volver la conexión, al abrir el panel y cada minuto mientras haya pendientes.
 * Vive en el layout del panel; las pantallas que necesiten «sincronizar ahora» también pueden usarlo.
 */
export function useOfflineSync() {
  const { user, companyCode } = useAuth();
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const online = useOnlineStatus();
  const queued = useQueuedTasks();
  const hasPending = queued.some((item) => !item.lastError);

  const sync = useCallback(async () => {
    if (syncing || !user || !companyCode || !navigator.onLine) return;
    syncing = true;
    try {
      const result = await syncQueuedTasks(taskOutbox, { companyCode, userId: user.id }, taskService.create);
      if (result.sent > 0) {
        void queryClient.invalidateQueries({ queryKey: ['tasks'] });
        void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
        message.success(
          result.sent === 1
            ? 'Se envió la tarea guardada sin conexión.'
            : `Se enviaron ${result.sent} tareas guardadas sin conexión.`,
        );
      }
      if (result.rejected > 0) message.warning('Hay tareas que la API rechazó. Revísalas en Tareas.');
    } finally {
      syncing = false;
    }
  }, [user, companyCode, queryClient, message]);

  useEffect(() => {
    if (online && hasPending) void sync();
  }, [online, hasPending, sync]);

  useEffect(() => {
    if (!hasPending) return;
    const timer = window.setInterval(() => void sync(), SYNC_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [hasPending, sync]);

  return { sync };
}
