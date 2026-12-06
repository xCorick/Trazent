import { useEffect } from 'react';
import { syncReminders } from '@/device/reminders';
import { useMyTasks } from './hooks';
import { planTaskReminders } from './reminders';

/**
 * Mantiene programados los recordatorios de las tareas por vencer (24 y 2 horas antes). Cada vez
 * que llegan las tareas (al abrir la app, al recargar, por tiempo real o una notificación), se
 * vuelven a calcular: una tarea completada o con otra fecha ajusta sus avisos.
 */
export function useTaskReminders() {
  const { data } = useMyTasks();

  useEffect(() => {
    if (!data) return;
    syncReminders(planTaskReminders(data)).catch((error: unknown) => {
      console.warn('No se pudieron programar los recordatorios de tareas.', error);
    });
  }, [data]);
}
