import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/services/apiError';
import type { CreateTaskRequest } from '@/types';
import { createTaskOutbox } from '../outbox';
import type { OutboxStorage } from '../outbox';
import { isRetryable, syncQueuedTasks } from '../sync';

function memoryStorage(): OutboxStorage {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

const owner = { companyCode: 'demo', userId: 'u-1' };

const request = (title: string): CreateTaskRequest => ({ siteId: 's-1', assignedToId: 'u-c1', title });

function queue(outbox: ReturnType<typeof createTaskOutbox>, id: string, minute: number, who = owner) {
  outbox.add({
    id,
    ...who,
    request: request(`TAREA ${id}`),
    summary: {},
    createdAt: `2026-12-02T10:${String(minute).padStart(2, '0')}:00.000Z`,
  });
}

const networkError = () => new ApiError('NETWORK', 0, 'NETWORK');

describe('createTaskOutbox', () => {
  it('guarda y lista las tareas de la sesión en el orden en que se crearon', () => {
    const outbox = createTaskOutbox(memoryStorage());
    queue(outbox, 'b', 5);
    queue(outbox, 'a', 1);
    expect(outbox.list(owner).map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('no mezcla tareas de otro usuario ni de otra empresa', () => {
    const outbox = createTaskOutbox(memoryStorage());
    queue(outbox, 'mia', 1);
    queue(outbox, 'otro-usuario', 2, { companyCode: 'demo', userId: 'u-2' });
    queue(outbox, 'otra-empresa', 3, { companyCode: 'acme', userId: 'u-1' });
    expect(outbox.list(owner).map((item) => item.id)).toEqual(['mia']);
  });

  it('marca como rechazada, permite reintentar y quitar', () => {
    const outbox = createTaskOutbox(memoryStorage());
    queue(outbox, 'a', 1);
    outbox.markFailed('a', 'Sitio no válido');
    expect(outbox.list(owner)[0]).toMatchObject({ attempts: 1, lastError: 'Sitio no válido' });
    outbox.retry('a');
    expect(outbox.list(owner)[0].lastError).toBeUndefined();
    outbox.remove('a');
    expect(outbox.list(owner)).toEqual([]);
  });

  it('avisa a los suscriptores cuando cambia', () => {
    const outbox = createTaskOutbox(memoryStorage());
    const listener = vi.fn();
    const unsubscribe = outbox.subscribe(listener);
    queue(outbox, 'a', 1);
    unsubscribe();
    outbox.remove('a');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('tolera un almacenamiento con datos corruptos o sin almacenamiento', () => {
    const storage = memoryStorage();
    storage.setItem('trazent.outbox.tasks', '{no es json');
    expect(createTaskOutbox(storage).list(owner)).toEqual([]);
    expect(createTaskOutbox(null).list(owner)).toEqual([]);
  });
});

describe('isRetryable', () => {
  it('solo reintenta errores de red', () => {
    expect(isRetryable(networkError())).toBe(true);
    expect(isRetryable(new TypeError('Failed to fetch'))).toBe(true);
    expect(isRetryable(new ApiError('Revisa los datos', 422, 'BAD_USER_INPUT'))).toBe(false);
    // Un 500 no: la tarea pudo crearse antes del error y reintentarla la duplicaría.
    expect(isRetryable(new ApiError('Error', 500, 'INTERNAL_SERVER_ERROR'))).toBe(false);
  });
});

describe('syncQueuedTasks', () => {
  it('envía en orden y vacía la cola', async () => {
    const outbox = createTaskOutbox(memoryStorage());
    queue(outbox, 'a', 1);
    queue(outbox, 'b', 2);
    const sent: string[] = [];
    const result = await syncQueuedTasks(outbox, owner, async (req) => void sent.push(req.title));
    expect(sent).toEqual(['TAREA a', 'TAREA b']);
    expect(result).toEqual({ sent: 2, rejected: 0, remaining: 0 });
    expect(outbox.list(owner)).toEqual([]);
  });

  it('se detiene al perder la red y conserva lo que falta', async () => {
    const outbox = createTaskOutbox(memoryStorage());
    queue(outbox, 'a', 1);
    queue(outbox, 'b', 2);
    queue(outbox, 'c', 3);
    const send = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(networkError());
    const result = await syncQueuedTasks(outbox, owner, send);
    expect(result).toEqual({ sent: 1, rejected: 0, remaining: 2 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(outbox.list(owner).map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('marca la rechazada por la API y sigue con las demás', async () => {
    const outbox = createTaskOutbox(memoryStorage());
    queue(outbox, 'a', 1);
    queue(outbox, 'b', 2);
    const send = vi
      .fn()
      .mockRejectedValueOnce(new ApiError('El contratista no está activo.', 422, 'BAD_USER_INPUT'))
      .mockResolvedValueOnce(undefined);
    const result = await syncQueuedTasks(outbox, owner, send);
    expect(result).toEqual({ sent: 1, rejected: 1, remaining: 0 });
    expect(outbox.list(owner)).toEqual([
      expect.objectContaining({ id: 'a', lastError: 'El contratista no está activo.' }),
    ]);
  });

  it('no vuelve a enviar las rechazadas hasta que se reintenten', async () => {
    const outbox = createTaskOutbox(memoryStorage());
    queue(outbox, 'a', 1);
    outbox.markFailed('a', 'Rechazada');
    const send = vi.fn();
    const result = await syncQueuedTasks(outbox, owner, send);
    expect(send).not.toHaveBeenCalled();
    expect(result.rejected).toBe(1);
  });

  it('solo envía las tareas de la sesión actual', async () => {
    const outbox = createTaskOutbox(memoryStorage());
    queue(outbox, 'mia', 1);
    queue(outbox, 'ajena', 2, { companyCode: 'demo', userId: 'u-2' });
    const send = vi.fn().mockResolvedValue(undefined);
    await syncQueuedTasks(outbox, owner, send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(outbox.list({ companyCode: 'demo', userId: 'u-2' })).toHaveLength(1);
  });
});
