import { describe, expect, it } from 'vitest';
import { AttendanceType } from '@/types';
import { isInside, movementProblem, nextTypeAfter, OPEN_ENTRY_MAX_HOURS } from '../openEntry';
import type { Movement } from '../openEntry';

const HOUR = 60 * 60 * 1000;
const now = Date.parse('2026-12-04T10:00:00Z');
const checkIn = (hoursAgo: number, siteId = 's1'): Movement => ({
  type: AttendanceType.CheckIn,
  siteId,
  at: new Date(now - hoursAgo * HOUR).toISOString(),
});

describe('isInside (ventana de entrada abierta, D-33)', () => {
  it('una entrada reciente está abierta', () => {
    expect(isInside(checkIn(1), now)).toBe(true);
  });

  it('un turno nocturno que cruza la medianoche sigue abierto', () => {
    // Entrada a las 22:00 del día anterior, consulta a las 02:00.
    const nowNight = Date.parse('2026-12-04T02:00:00Z');
    const entry: Movement = { type: AttendanceType.CheckIn, siteId: 's1', at: '2026-12-03T22:00:00Z' };
    expect(isInside(entry, nowNight)).toBe(true);
  });

  it(`pasadas ${OPEN_ENTRY_MAX_HOURS} horas la entrada ya no cuenta`, () => {
    expect(isInside(checkIn(OPEN_ENTRY_MAX_HOURS), now)).toBe(false);
    expect(isInside(checkIn(30), now)).toBe(false);
  });

  it('una salida o la falta de movimientos no es entrada abierta', () => {
    expect(isInside({ ...checkIn(1), type: AttendanceType.CheckOut }, now)).toBe(false);
    expect(isInside(undefined, now)).toBe(false);
  });
});

describe('nextTypeAfter', () => {
  it('después de una entrada abierta toca salida', () => {
    expect(nextTypeAfter(checkIn(2), now)).toBe(AttendanceType.CheckOut);
  });

  it('después de una entrada vencida toca entrada', () => {
    expect(nextTypeAfter(checkIn(20), now)).toBe(AttendanceType.CheckIn);
  });
});

describe('movementProblem', () => {
  it('no deja registrar entrada con otra abierta', () => {
    expect(movementProblem(checkIn(1), AttendanceType.CheckIn, 's2', 'Planta')).toMatch(/Planta/);
  });

  it('la salida debe ir en el sitio de la entrada abierta', () => {
    expect(movementProblem(checkIn(1), AttendanceType.CheckOut, 's1')).toBeNull();
    expect(movementProblem(checkIn(1), AttendanceType.CheckOut, 's2')).not.toBeNull();
  });

  it('sin entrada abierta no hay salida', () => {
    expect(movementProblem(undefined, AttendanceType.CheckOut, 's1')).not.toBeNull();
    expect(movementProblem(undefined, AttendanceType.CheckIn, 's1')).toBeNull();
  });
});
