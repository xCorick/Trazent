import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { taskOutbox } from '@/features/offline/outbox';
import type { QueuedTask } from '@/features/offline/outbox';
import { isRetryable } from '@/features/offline/sync';
import { queryKeys } from '@/services/queryKeys';
import { tokenStorage } from '@/services/tokenStorage';
import type { ChangeTaskStatusRequest, CreateTaskRequest, Task, TaskQuery } from '@/types';
import { taskService } from './api';

export const useTasks = (query: TaskQuery = {}) =>
  useQuery({ queryKey: queryKeys.tasks(query), queryFn: () => taskService.list(query) });

export const useTask = (id: string | undefined) =>
  useQuery({
    queryKey: queryKeys.task(id ?? ''),
    queryFn: () => taskService.get(id as string),
    enabled: Boolean(id),
  });

export interface CreateTaskInput {
  request: CreateTaskRequest;
  /** Nombres para mostrar la tarea mientras espera en la cola sin conexión. */
  summary?: QueuedTask['summary'];
}

export type CreateTaskResult = { queued: false; task: Task } | { queued: true };

/**
 * Crea una tarea. Sin conexión (o si el envío falla por la red) la guarda en la cola del navegador
 * y se envía sola al volver la conexión (features/offline).
 */
export function useCreateTask() {
  const queryClient = useQueryClient();

  const enqueue = ({ request, summary = {} }: CreateTaskInput): CreateTaskResult => {
    const stored = tokenStorage.read();
    if (!stored) throw new Error('Inicia sesión de nuevo para guardar la tarea.');
    taskOutbox.add({
      id: crypto.randomUUID(),
      companyCode: stored.companyCode,
      userId: stored.user.id,
      request,
      summary,
      createdAt: new Date().toISOString(),
    });
    return { queued: true };
  };

  return useMutation({
    // Con «always», la mutación corre aunque el navegador diga que no hay red: aquí se decide si va a la cola.
    networkMode: 'always',
    mutationFn: async (input: CreateTaskInput): Promise<CreateTaskResult> => {
      if (!navigator.onLine) return enqueue(input);
      try {
        return { queued: false, task: await taskService.create(input.request) };
      } catch (error) {
        if (isRetryable(error)) return enqueue(input);
        throw error;
      }
    },
    onSuccess: (result) => {
      if (result.queued) return;
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}

/** Completar, cancelar o reabrir una tarea. Refresca las listas y los indicadores del inicio. */
export function useChangeTaskStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: ChangeTaskStatusRequest) => taskService.changeStatus(request),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    },
  });
}
