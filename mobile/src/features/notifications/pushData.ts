import type { QueryKey } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { queryKeys } from '@/services/queryKeys';

/** Campo `data` de las notificaciones que manda la API (sección 2 del plan de notificaciones). */
export interface PushData {
  /** `task_due_soon` = recordatorio local de tarea por vencer (features/tasks/reminders.ts). */
  type?: 'site_assigned' | 'evidence_reviewed' | 'task_completed' | 'task_assigned' | 'task_due_soon' | string;
  siteId?: string;
  taskId?: string;
  evidenceId?: string;
  status?: string;
}

const text = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : undefined);

/** Lee `data` de una notificación sin confiar en su forma: viene de fuera de la app. */
export function readPushData(data: unknown): PushData {
  if (!data || typeof data !== 'object') return {};
  const raw = data as Record<string, unknown>;
  return {
    type: text(raw.type),
    siteId: text(raw.siteId),
    taskId: text(raw.taskId),
    evidenceId: text(raw.evidenceId),
    status: text(raw.status),
  };
}

/** Qué datos refrescar cuando llega una notificación con la app abierta. */
export function keysForPush({ type, taskId }: PushData): QueryKey[] {
  switch (type) {
    case 'site_assigned':
      return [queryKeys.sites];
    case 'evidence_reviewed':
      return taskId
        ? [queryKeys.taskEvidences(taskId), queryKeys.task(taskId), queryKeys.myTasks]
        : [queryKeys.myTasks];
    case 'task_completed':
    case 'task_due_soon':
      return taskId ? [queryKeys.task(taskId), queryKeys.myTasks] : [queryKeys.myTasks];
    case 'task_assigned':
      return [queryKeys.myTasks];
    default:
      return [];
  }
}

/** A qué pantalla llevar al tocar la notificación. */
export function routeForPush({ type, taskId }: PushData): Href | null {
  switch (type) {
    case 'site_assigned':
      return '/asistencia';
    case 'evidence_reviewed':
    case 'task_completed':
    case 'task_assigned':
    case 'task_due_soon':
      return taskId ? { pathname: '/tarea/[taskId]', params: { taskId } } : null;
    default:
      return null;
  }
}
