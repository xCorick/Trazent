import * as Notifications from 'expo-notifications';
import type { NotificationResponse } from 'expo-notifications';
import { useEffect } from 'react';
import { pendingNavigation } from './pendingNavigation';
import { readPushData, routeForPush } from './pushData';

function remember(response: NotificationResponse | null) {
  if (!response) return;
  const target = routeForPush(readPushData(response.notification.request.content.data));
  if (target) pendingNavigation.set(target);
  // Se limpia para que, al recargar la app, la misma notificación no vuelva a navegar.
  void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
}

/**
 * Escucha los toques en notificaciones, con o sin sesión. Va en el layout raíz, que siempre está
 * montado. Solo guarda a dónde ir: useNotificationHandling navega cuando ya hay sesión.
 */
export function useNotificationTaps() {
  useEffect(() => {
    // Notificación que abrió la app estando cerrada.
    void Notifications.getLastNotificationResponseAsync()
      .then(remember)
      .catch(() => undefined);
    const subscription = Notifications.addNotificationResponseReceivedListener(remember);
    return () => subscription.remove();
  }, []);
}
