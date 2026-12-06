import { AttendanceType } from '@/types';
import type { Attendance } from '@/types';

/**
 * D-33: horas que una entrada sigue abierta. Mientras está abierta, el contratista no registra otra
 * entrada y su salida va en ese mismo sitio; pasado este tiempo ya no cuenta (salida olvidada) y
 * puede registrar una entrada nueva. Es una ventana y no "el mismo día" para que un turno nocturno
 * (entrada 22:00, salida 02:00) pueda cerrar. Debe coincidir con Attendance:OpenCheckInHours de la API.
 */
export const OPEN_ENTRY_MAX_HOURS = 16;
const OPEN_ENTRY_MAX_MS = OPEN_ENTRY_MAX_HOURS * 60 * 60 * 1000;

/** Un registro de entrada o salida, ya enviado o todavía en la cola sin conexión. */
export interface Movement {
  type: AttendanceType;
  siteId: string;
  /** Hora de captura en el teléfono (ISO 8601). */
  at: string;
  /** Registro de la API; undefined si sigue en la cola sin conexión. */
  attendance?: Attendance;
}

/** true si el movimiento es una entrada sin su salida y sigue dentro de la ventana de OPEN_ENTRY_MAX_HOURS. */
export const isInside = (last: Movement | undefined, now: number = Date.now()): last is Movement =>
  last?.type === AttendanceType.CheckIn && now - Date.parse(last.at) < OPEN_ENTRY_MAX_MS;

/** Lo que toca registrar después del último movimiento: salida solo si hay una entrada abierta. */
export const nextTypeAfter = (last: Movement | undefined, now: number = Date.now()) =>
  isInside(last, now) ? AttendanceType.CheckOut : AttendanceType.CheckIn;

/**
 * Regla de registro: una sola entrada abierta a la vez, y su salida en el mismo sitio (la misma
 * geocerca). Devuelve el motivo si el movimiento no se permite, o null si sí.
 */
export function movementProblem(
  openEntry: Movement | undefined,
  type: AttendanceType,
  siteId: string,
  openSiteName = 'otro sitio',
): string | null {
  if (type === AttendanceType.CheckIn && openEntry) {
    return `Tienes una entrada abierta en ${openSiteName}. Registra tu salida antes de una nueva entrada.`;
  }
  if (type === AttendanceType.CheckOut && !openEntry) {
    return 'No tienes una entrada abierta. Registra primero tu entrada.';
  }
  if (type === AttendanceType.CheckOut && openEntry && openEntry.siteId !== siteId) {
    return `Tu entrada abierta es en ${openSiteName}. La salida debe registrarse en ese mismo sitio.`;
  }
  return null;
}
