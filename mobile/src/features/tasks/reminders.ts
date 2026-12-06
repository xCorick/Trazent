import { TaskStatus } from '@/types';
import type { Task } from '@/types';

/**
 * Recordatorios locales de tareas por vencer: uno al faltar 24 horas y otro al faltar 2 horas.
 * Este archivo solo calcula cuándo avisar (lógica pura, con pruebas); programarlos en el teléfono
 * lo hace device/reminders.ts.
 */
export const TASK_REMINDERS = [
  { key: '24h', beforeMs: 24 * 60 * 60 * 1000, title: 'Tu tarea vence en 24 horas' },
  { key: '2h', beforeMs: 2 * 60 * 60 * 1000, title: 'Tu tarea vence en 2 horas' },
] as const;

export interface PlannedReminder {
  /** Único por tarea y aviso: así cada aviso se programa una sola vez. */
  id: string;
  /** Cuándo mostrarlo (milisegundos desde 1970). */
  date: number;
  title: string;
  body: string;
  /** Mismo formato que las notificaciones de la API: al tocarlo, lleva al detalle de la tarea. */
  data: { type: 'task_due_soon'; taskId: string; dueAt: string };
}

const isOpen = (task: Task) => task.status === TaskStatus.Pending || task.status === TaskStatus.InProgress;

/**
 * Recordatorios que deben estar programados ahora. Solo tareas abiertas con fecha límite, y solo
 * avisos cuyo momento todavía no pasa: un aviso que ya pasó no se repite.
 */
export function planTaskReminders(tasks: Task[], now: number = Date.now()): PlannedReminder[] {
  return tasks.flatMap((task) => {
    if (!isOpen(task) || !task.dueAt) return [];
    const due = Date.parse(task.dueAt);
    if (Number.isNaN(due)) return [];
    return TASK_REMINDERS.flatMap((reminder) => {
      const date = due - reminder.beforeMs;
      if (date <= now) return [];
      return [
        {
          id: `task:${task.id}:${reminder.key}`,
          date,
          title: reminder.title,
          body: `${task.title} · ${task.siteName}`,
          data: { type: 'task_due_soon' as const, taskId: task.id, dueAt: task.dueAt as string },
        },
      ];
    });
  });
}
