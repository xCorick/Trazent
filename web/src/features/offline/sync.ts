import { ApiError, errorMessage } from '@/services/apiError';
import type { CreateTaskRequest } from '@/types';
import type { SessionOwner, TaskOutbox } from './outbox';

export interface SyncResult {
  sent: number;
  /** Rechazadas por la API: esperan a que el usuario las reintente o las descarte. */
  rejected: number;
  /** Siguen en cola porque se cortó la red o falló el servidor. */
  remaining: number;
}

/**
 * Solo un error de red se reintenta solo: la petición no llegó a la API. Un error del servidor (5xx)
 * no, porque la tarea pudo crearse antes de fallar y reintentarla la duplicaría (crear tarea no
 * tiene clientId); queda como rechazada para que el usuario decida.
 */
export function isRetryable(error: unknown): boolean {
  if (error instanceof ApiError) return error.code === 'NETWORK' || error.status === 0;
  return error instanceof TypeError; // fetch sin red fuera del cliente GraphQL.
}

/**
 * Envía en orden las tareas en cola de esa sesión. Se detiene en el primer error de red (lo demás
 * esperaría a lo mismo) y marca como rechazadas las que la API no acepta, sin bloquear las siguientes.
 */
export async function syncQueuedTasks(
  outbox: TaskOutbox,
  owner: SessionOwner,
  send: (request: CreateTaskRequest) => Promise<unknown>,
): Promise<SyncResult> {
  const items = outbox.list(owner);
  const result: SyncResult = { sent: 0, rejected: 0, remaining: 0 };

  for (const [index, item] of items.entries()) {
    if (item.lastError) {
      result.rejected += 1;
      continue;
    }
    try {
      await send(item.request);
      outbox.remove(item.id);
      result.sent += 1;
    } catch (error) {
      if (isRetryable(error)) {
        result.remaining = items.slice(index).filter((rest) => !rest.lastError).length;
        break;
      }
      outbox.markFailed(item.id, errorMessage(error));
      result.rejected += 1;
    }
  }
  return result;
}
