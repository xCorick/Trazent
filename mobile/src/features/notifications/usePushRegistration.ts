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
    void (async () => {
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
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);
}
