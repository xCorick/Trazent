import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { getExpoPushToken } from '@/device/notifications';
import { deviceService } from '@/services';

/**
 * Registra el token de notificaciones del teléfono en la API para el usuario con sesión.
 * Sin permiso o sin red no pasa nada: se vuelve a intentar al abrir la app.
 * Mientras la API no tenga `devices.registerToken`, responde con error: se registra en consola y la
 * app sigue igual. Cuando la API implemente la operación, este flujo funciona sin más cambios.
 */
export function usePushRegistration(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    const register = async () => {
      try {
        const token = await getExpoPushToken();
        if (!token || cancelled) return;
        await deviceService.registerToken({
          token,
          platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
        });
      } catch (error) {
        console.warn('No se pudo registrar el token de notificaciones.', error);
      }
    };

    void register();

    // Si Firebase cambia el token del teléfono, se registra el nuevo. En Android, pedir el token
    // también dispara este evento con el mismo token: sin comparar, se volvería a registrar sin fin.
    let deviceToken: string | null = null;
    const subscription = Notifications.addPushTokenListener(({ data }) => {
      const token = String(data);
      const changed = deviceToken !== null && deviceToken !== token;
      deviceToken = token;
      if (changed) void register();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [userId]);
}
