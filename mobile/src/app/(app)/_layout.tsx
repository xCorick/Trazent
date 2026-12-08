import { Stack } from 'expo-router';
import { useSession } from '@/features/auth';
import { useNotificationHandling, usePushRegistration } from '@/features/notifications';
import { RealtimeConnection } from '@/features/realtime';
import { useTaskReminders } from '@/features/tasks';
import { OfflineProvider } from '@/offline';
import { colors } from '@/theme/tokens';

/**
 * Pantallas con sesión. La cola sin conexión, el registro de notificaciones y el tiempo real viven
 * aquí: solo funcionan cuando hay un contratista con sesión iniciada.
 */
export default function AppLayout() {
  const { user, mustChangePassword } = useSession();
  usePushRegistration(user?.id);
  useNotificationHandling();
  // Recordatorios locales de tareas por vencer: 24 y 2 horas antes.
  useTaskReminders();

  return (
    <OfflineProvider>
      {/* Dentro de OfflineProvider porque solo conecta con red. */}
      <RealtimeConnection enabled={user !== null && !mustChangePassword} />
      <Stack
        screenOptions={{
          headerTintColor: colors.blue700,
          headerTitleStyle: { color: colors.text },
          headerBackTitle: 'Atrás',
          contentStyle: { backgroundColor: colors.surface },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="tarea/[taskId]" options={{ title: 'Detalle de la tarea' }} />
      </Stack>
    </OfflineProvider>
  );
}
