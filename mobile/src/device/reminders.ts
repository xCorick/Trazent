import * as Notifications from 'expo-notifications';
import { ensureNotificationChannel } from './notifications';

/**
 * Notificaciones locales programadas por la app (no vienen de la API). Todas llevan este prefijo
 * para distinguirlas y poder borrarlas al cerrar sesión.
 */
const PREFIX = 'trazent-reminder:';

export interface Reminder {
  id: string;
  /** Cuándo mostrarla (milisegundos desde 1970). */
  date: number;
  title: string;
  body: string;
  data: Record<string, string>;
}

async function scheduledReminders() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all.filter((request) => request.identifier.startsWith(PREFIX));
}

/**
 * Deja programados exactamente estos recordatorios: agrega los nuevos, cambia los que movieron su
 * fecha o su texto y quita los que ya no tocan (tarea completada, cancelada o reasignada).
 * Los que no cambiaron se dejan como están. Sin permiso de notificaciones no hace nada.
 */
export async function syncReminders(reminders: Reminder[]): Promise<void> {
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;
  await ensureNotificationChannel();

  const wanted = new Map(reminders.map((reminder) => [PREFIX + reminder.id, reminder]));
  for (const request of await scheduledReminders()) {
    const reminder = wanted.get(request.identifier);
    const unchanged =
      reminder !== undefined &&
      request.content.data?.fireAt === String(reminder.date) &&
      request.content.title === reminder.title &&
      request.content.body === reminder.body;
    if (unchanged) wanted.delete(request.identifier);
    else await Notifications.cancelScheduledNotificationAsync(request.identifier);
  }

  for (const [identifier, reminder] of wanted) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: reminder.title,
        body: reminder.body,
        // fireAt permite saber después si el recordatorio programado sigue vigente.
        data: { ...reminder.data, fireAt: String(reminder.date) },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.date, channelId: 'default' },
    });
  }
}

/** Quita todos los recordatorios de la app: al cerrar sesión no deben llegarle al siguiente usuario. */
export async function cancelAllReminders(): Promise<void> {
  for (const request of await scheduledReminders()) {
    await Notifications.cancelScheduledNotificationAsync(request.identifier);
  }
}
