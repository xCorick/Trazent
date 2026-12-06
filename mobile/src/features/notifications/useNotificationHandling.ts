import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { pendingNavigation } from './pendingNavigation';
import { keysForPush, readPushData } from './pushData';

/**
 * Notificaciones con sesión iniciada. Va en el layout de las pantallas con sesión:
 * - con la app abierta, refresca los datos según `data.type` (setNotificationHandler ya la muestra);
 * - navega a la pantalla de la notificación tocada, también si se tocó antes del login.
 */
export function useNotificationHandling() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      for (const key of keysForPush(readPushData(notification.request.content.data))) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    });
    return () => subscription.remove();
  }, [queryClient]);

  useEffect(() => {
    const go = () => {
      const target = pendingNavigation.take();
      if (target) router.push(target);
    };
    go(); // La que se tocó sin sesión o con la app cerrada.
    return pendingNavigation.subscribe(go);
  }, []);
}
