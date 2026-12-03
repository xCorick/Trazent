import type { CreateTaskRequest } from '@/types';

/**
 * Cola de tareas creadas sin conexión (patrón outbox). Vive en el almacenamiento del navegador para
 * sobrevivir a recargas y se envía en orden al volver la conexión (ver sync.ts).
 * Cada tarea guarda la empresa y el usuario que la crearon: solo se envía con esa misma sesión.
 */
export interface QueuedTask {
  /** Identificador local (UUID); sirve para mostrarla y descartarla. */
  id: string;
  companyCode: string;
  userId: string;
  request: CreateTaskRequest;
  /** Nombres para mostrarla en la lista sin depender de los catálogos. */
  summary: { assignedToName?: string; siteName?: string };
  createdAt: string;
  attempts: number;
  /** Motivo con el que la API la rechazó. Con error, ya no se reintenta sola. */
  lastError?: string;
}

/** Lo mínimo de `localStorage` que usa la cola; en las pruebas se usa uno en memoria. */
export interface OutboxStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SessionOwner {
  companyCode: string;
  userId: string;
}

export const OUTBOX_KEY = 'trazent.outbox.tasks';

export function createTaskOutbox(storage: OutboxStorage | null) {
  const listeners = new Set<() => void>();

  const read = (): QueuedTask[] => {
    try {
      const raw = storage?.getItem(OUTBOX_KEY);
      const items = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(items) ? (items as QueuedTask[]) : [];
    } catch {
      return [];
    }
  };

  const write = (items: QueuedTask[]) => {
    try {
      storage?.setItem(OUTBOX_KEY, JSON.stringify(items));
    } catch {
      // Almacenamiento lleno o bloqueado: la tarea queda solo en memoria hasta recargar.
    }
    listeners.forEach((listener) => listener());
  };

  const update = (id: string, change: (item: QueuedTask) => QueuedTask) =>
    write(read().map((item) => (item.id === id ? change(item) : item)));

  return {
    /** Tareas de esa sesión, en el orden en que se crearon. */
    list(owner: SessionOwner): QueuedTask[] {
      return read()
        .filter((item) => item.companyCode === owner.companyCode && item.userId === owner.userId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    add(item: Omit<QueuedTask, 'attempts' | 'lastError'>) {
      write([...read().filter((existing) => existing.id !== item.id), { ...item, attempts: 0 }]);
    },
    remove(id: string) {
      write(read().filter((item) => item.id !== id));
    },
    markFailed(id: string, error: string) {
      update(id, (item) => ({ ...item, attempts: item.attempts + 1, lastError: error }));
    },
    /** Quita el error para que la siguiente sincronización la vuelva a intentar. */
    retry(id: string) {
      update(id, ({ lastError: _lastError, ...item }) => item);
    },
    /** Avisa cuando la cola cambia (también desde otra pestaña, ver hooks.ts). */
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    notify() {
      listeners.forEach((listener) => listener());
    },
  };
}

export type TaskOutbox = ReturnType<typeof createTaskOutbox>;

function browserStorage(): OutboxStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // Navegación privada con almacenamiento bloqueado.
  }
}

export const taskOutbox = createTaskOutbox(browserStorage());
