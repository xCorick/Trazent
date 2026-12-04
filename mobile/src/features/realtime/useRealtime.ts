import * as signalR from '@microsoft/signalr';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { env } from '@/config/env';
import { useOffline } from '@/offline';
import { session } from '@/services/session';
import { keysFor } from './keysFor';
import type { RealtimeEvent } from './keysFor';

/**
 * SignalR escribe sus fallas con console.error, que en desarrollo abre la pantalla roja de React
 * Native. No poder conectar no es un error de la app (sin red, o la API aún sin hub): se reporta
 * una sola vez con console.warn desde start() y el resto de sus mensajes se descartan.
 */
const quietLogger: signalR.ILogger = {
  log: () => undefined,
};

/**
 * Tiempo real con SignalR: mientras la app está abierta, se actualiza sola cuando el administrador
 * o el supervisor cambian sitios, asignaciones, tareas o revisan evidencias y asistencias.
 * Con la app en segundo plano o cerrada, eso lo cubren las notificaciones push.
 *
 * Solo conecta con sesión (sin contraseña temporal), con red y con la app en primer plano.
 * Debe usarse dentro de <OfflineProvider>, que dice si hay red.
 */
export function useRealtime(enabled: boolean) {
  const queryClient = useQueryClient();
  const { online } = useOffline();
  const [appState, setAppState] = useState<AppStateStatus>(
    () => (AppState.currentState as AppStateStatus | null) ?? 'active',
  );

  // En segundo plano se corta la conexión: Android corta los sockets de todos modos y así no gasta batería.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  const active = enabled && online && appState === 'active';

  useEffect(() => {
    if (!active) return;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${env.apiUrl}/hubs/events`, {
        // El mismo access token, renovado si está por vencer. La empresa sale del token: no hace falta X-Company-Code.
        accessTokenFactory: async () => (await session.validAccessToken().catch(() => null)) ?? '',
        transport: signalR.HttpTransportType.WebSockets,
        skipNegotiation: true,
      })
      // Si el token vence con la conexión abierta, la API cierra el WebSocket y al reconectar se pide uno nuevo.
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(quietLogger)
      .build();

    connection.on('changed', (event: RealtimeEvent) => {
      for (const key of keysFor(event)) void queryClient.invalidateQueries({ queryKey: key });
    });
    // Al reconectarse pudo perder eventos: refresca todo lo visible.
    connection.onreconnected(() => void queryClient.invalidateQueries());

    // Sin red o sin hub en la API: la app sigue funcionando igual (consultas normales y cola sin conexión).
    void connection.start().catch((error: unknown) => {
      console.warn(
        '[tiempo real] No se pudo conectar con /hubs/events; la app sigue sin actualización automática.',
        error,
      );
    });
    return () => {
      void connection.stop();
    };
  }, [active, queryClient]);
}

/** Monta useRealtime dentro de <OfflineProvider>. No dibuja nada. */
export function RealtimeConnection({ enabled }: { enabled: boolean }) {
  useRealtime(enabled);
  return null;
}
