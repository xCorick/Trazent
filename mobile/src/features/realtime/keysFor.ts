import type { QueryKey } from '@tanstack/react-query';
import { queryKeys } from '@/services/queryKeys';

/**
 * Evento `changed` del hub de tiempo real. No trae datos, solo identificadores: la app vuelve a
 * pedir lo que le toca con las consultas que ya tiene.
 */
export interface RealtimeEvent {
  entity: 'site' | 'siteAssignment' | 'task' | 'evidence' | 'attendance' | 'user';
  action: 'created' | 'updated' | 'statusChanged' | 'reviewed' | 'assigned' | 'unassigned';
  id: string;
  siteId?: string | null;
  taskId?: string | null;
  userId?: string | null;
  at: string;
}

/** Llaves de TanStack Query que hay que invalidar con cada evento. Solo se invalida, nunca se guarda el evento. */
export function keysFor(event: RealtimeEvent): QueryKey[] {
  switch (event.entity) {
    case 'site':
      return [queryKeys.sites];
    case 'siteAssignment':
      return event.action === 'assigned' || event.action === 'unassigned' ? [queryKeys.sites] : [];
    case 'task':
      return event.action === 'created' || event.action === 'statusChanged'
        ? [queryKeys.myTasks, queryKeys.task(event.id)]
        : [];
    case 'evidence':
      if (event.action !== 'reviewed' || !event.taskId) return [];
      return [queryKeys.taskEvidences(event.taskId), queryKeys.task(event.taskId), queryKeys.myTasks];
    case 'attendance':
      return event.action === 'reviewed' ? [queryKeys.myAttendances] : [];
    default:
      return [];
  }
}
