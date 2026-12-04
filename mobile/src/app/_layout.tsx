import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SessionProvider, useSession } from '@/features/auth';
import { useNotificationTaps } from '@/features/notifications';

void SplashScreen.preventAutoHideAsync();

/**
 * Sin sesión solo existe el login. Con contraseña temporal, solo la pantalla para cambiarla
 * (la API rechaza todo lo demás con FORBIDDEN). Con sesión normal, las pantallas de la app.
 */
function RootNavigator() {
  const { user, restoring, mustChangePassword } = useSession();
  // Escucha los toques en notificaciones aunque no haya sesión; se navega después del login.
  useNotificationTaps();

  useEffect(() => {
    if (!restoring) void SplashScreen.hideAsync();
  }, [restoring]);

  if (restoring) return null; // La pantalla de bienvenida sigue visible.

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={user !== null && !mustChangePassword}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={user !== null && mustChangePassword}>
        <Stack.Screen name="cambiar-contrasena" />
      </Stack.Protected>
      <Stack.Protected guard={user === null}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </SessionProvider>
    </QueryClientProvider>
  );
}
