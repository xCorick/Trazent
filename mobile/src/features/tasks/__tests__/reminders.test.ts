import { describe, expect, it } from 'vitest';
import { TaskStatus } from '@/types';
import type { Task } from '@/types';
import { planTaskReminders } from '../reminders';

const HOUR = 60 * 60 * 1000;
const now = Date.parse('2026-12-05T10:00:00Z');
const task = (overrides: Partial<Task>): Task => ({
  id: 't1',
  siteId: 's1',
  siteName: 'OBRA CENTRO',
  assignedToId: 'u1',
  assignedToName: 'Contratista',
  createdByName: 'Supervisor',
  title: 'Revisar tablero',
  status: TaskStatus.Pending,
  createdAt: '2026-12-01T10:00:00Z',
  evidenceCount: 0,
  ...overrides,
});
const dueIn = (hours: number) => new Date(now + hours * HOUR).toISOString();

describe('planTaskReminders', () => {
  it('programa un aviso a 24 horas y otro a 2 horas del vencimiento', () => {
    const plan = planTaskReminders([task({ dueAt: dueIn(48) })], now);
    expect(plan.map((r) => r.id)).toEqual(['task:t1:24h', 'task:t1:2h']);
    expect(plan.map((r) => r.date)).toEqual([now + 24 * HOUR, now + 46 * HOUR]);
    expect(plan[0]?.title).toBe('Tu tarea vence en 24 horas');
    expect(plan[0]?.body).toBe('Revisar tablero · OBRA CENTRO');
    expect(plan[0]?.data).toEqual({ type: 'task_due_soon', taskId: 't1', dueAt: dueIn(48) });
  });

  it('no repite un aviso cuyo momento ya pasó', () => {
    expect(planTaskReminders([task({ dueAt: dueIn(10) })], now).map((r) => r.id)).toEqual(['task:t1:2h']);
    expect(planTaskReminders([task({ dueAt: dueIn(1) })], now)).toEqual([]);
  });

  it('solo avisa de tareas abiertas con fecha límite', () => {
    const tasks = [
      task({ id: 'done', status: TaskStatus.Completed, dueAt: dueIn(48) }),
      task({ id: 'cancelled', status: TaskStatus.Cancelled, dueAt: dueIn(48) }),
      task({ id: 'no-date' }),
      task({ id: 'bad-date', dueAt: 'no es fecha' }),
      task({ id: 'working', status: TaskStatus.InProgress, dueAt: dueIn(30) }),
    ];
    expect(planTaskReminders(tasks, now).map((r) => r.id)).toEqual(['task:working:24h', 'task:working:2h']);
  });
});
