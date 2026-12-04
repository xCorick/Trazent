import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { persistPhoto } from '@/device/files';
import { outbox, useOffline } from '@/offline';
import { attendanceService, catalogService } from '@/services';
import { isRetryable } from '@/services/apiError';
import { queryKeys } from '@/services/queryKeys';
import { AttendanceType } from '@/types';
import type { Attendance, CheckInRequest } from '@/types';

export const useSites = () => useQuery({ queryKey: queryKeys.sites, queryFn: catalogService.sites });

export const useMyAttendances = () => useQuery({ queryKey: queryKeys.myAttendances, queryFn: attendanceService.mine });

export type CheckInDraft = Omit<CheckInRequest, 'capturedOffline'>;

export type CheckInResult = { queued: false; attendance: Attendance } | { queued: true };

/**
 * Registra entrada o salida. Con señal la envía a la API; sin señal (o si el envío
 * falla por la red) la guarda en la cola local y se envía al sincronizar.
 */
export function useCheckIn() {
  const queryClient = useQueryClient();
  const { online, refreshPending } = useOffline();

  const enqueue = async (draft: CheckInDraft): Promise<CheckInResult> => {
    const photoUri = await persistPhoto(draft.photoUri, draft.clientId);
    await outbox.enqueue({
      id: draft.clientId,
      kind: 'check-in',
      payload: { ...draft, photoUri, capturedOffline: true },
    });
    await refreshPending();
    return { queued: true };
  };

  return useMutation({
    mutationFn: async (draft: CheckInDraft): Promise<CheckInResult> => {
      if (!online) return enqueue(draft);
      try {
        const attendance = await attendanceService.checkIn({ ...draft, capturedOffline: false });
        return { queued: false, attendance };
      } catch (error) {
        // Se ve en la terminal de Metro: explica por qué el registro quedó en cola.
        console.warn('[asistencia] No se pudo enviar el registro:', error);
        if (isRetryable(error)) return enqueue(draft);
        throw error;
      }
    },
    onSuccess: (result) => {
      if (!result.queued) void queryClient.invalidateQueries({ queryKey: queryKeys.myAttendances });
    },
  });
}

/** Un registro de entrada o salida, ya enviado o todavía en la cola sin conexión. */
export interface Movement {
  type: AttendanceType;
  siteId: string;
  /** Hora de captura en el teléfono (ISO 8601). */
  at: string;
  /** Registro de la API; undefined si sigue en la cola sin conexión. */
  attendance?: Attendance;
}

/**
 * Todos los movimientos del contratista, del más reciente al más antiguo, contando la cola sin
 * conexión. Se ordenan por hora de captura: un registro sin conexión llega tarde al servidor
 * (receivedAtServer), pero se tomó antes.
 */
function useMovements() {
  const attendances = useMyAttendances();
  const { pending } = useOffline();

  const movements = useMemo(() => {
    const sent: Movement[] = (attendances.data ?? []).map((attendance) => ({
      type: attendance.type,
      siteId: attendance.siteId,
      at: attendance.capturedAtDevice,
      attendance,
    }));
    const queued: Movement[] = pending.flatMap((item) =>
      item.kind === 'check-in'
        ? [{ type: item.payload.type, siteId: item.payload.siteId, at: item.payload.capturedAtDevice }]
        : [],
    );
    // Date.parse y no comparar texto: la API y el teléfono pueden escribir la fecha distinto (con o sin milisegundos).
    return [...sent, ...queued].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }, [attendances.data, pending]);

  return { movements, isLoading: attendances.isLoading };
}

const nextTypeAfter = (last: Movement | undefined) =>
  last?.type === AttendanceType.CheckIn ? AttendanceType.CheckOut : AttendanceType.CheckIn;

/** true si el último movimiento en el sitio es una entrada sin su salida. */
export const isInside = (last: Movement | undefined) => last?.type === AttendanceType.CheckIn;

/**
 * Último movimiento general del contratista, de cualquier sitio. Solo para el resumen del inicio:
 * para decidir entre entrada y salida se usa useSiteMovement, que mira el sitio elegido.
 */
export function useLastMovement() {
  const { movements, isLoading } = useMovements();
  return { isLoading, last: movements[0] };
}

/** Último movimiento en cada sitio (por id de sitio). Lo usan las tarjetas de sitio de Asistencia. */
export function useSiteMovements() {
  const { movements, isLoading } = useMovements();
  const bySite = useMemo(() => {
    const map = new Map<string, Movement>();
    // La lista va del más reciente al más antiguo: el primero de cada sitio es su último movimiento.
    for (const movement of movements) if (!map.has(movement.siteId)) map.set(movement.siteId, movement);
    return map;
  }, [movements]);
  return { isLoading, bySite };
}

/** Último movimiento del contratista EN ESE SITIO, contando la cola sin conexión, y lo que sigue. */
export function useSiteMovement(siteId: string | undefined) {
  const { bySite, isLoading } = useSiteMovements();
  return useMemo(() => {
    const last = siteId ? bySite.get(siteId) : undefined;
    return { isLoading, last, nextType: nextTypeAfter(last) };
  }, [siteId, bySite, isLoading]);
}
