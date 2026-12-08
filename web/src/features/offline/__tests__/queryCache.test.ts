import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import {
  QUERY_CACHE_MAX_AGE_MS,
  QUERY_CACHE_PREFIX,
  clearQueryCache,
  restoreQueryCache,
  saveQueryCache,
} from '../queryCache';
import type { CacheStorage } from '../queryCache';

function memoryStorage(): CacheStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()].at(index) ?? null,
  };
}

const tasks = [{ id: 't-1', title: 'LIMPIEZA' }];

describe('copia de consultas sin conexión', () => {
  it('guarda las consultas y las restaura en un cliente nuevo', () => {
    const storage = memoryStorage();
    const before = new QueryClient();
    before.setQueryData(['tasks', 'list', {}], tasks);
    before.setQueryData(['dashboard'], { total: 3 });
    expect(saveQueryCache(before, storage, 'demo.u-1')).toBe(true);

    const after = new QueryClient();
    expect(restoreQueryCache(after, storage, 'demo.u-1')).toBe(true);
    expect(after.getQueryData(['tasks', 'list', {}])).toEqual(tasks);
    expect(after.getQueryData(['dashboard'])).toEqual({ total: 3 });
  });

  it('no restaura la copia de otro usuario', () => {
    const storage = memoryStorage();
    const before = new QueryClient();
    before.setQueryData(['tasks', 'list', {}], tasks);
    saveQueryCache(before, storage, 'demo.u-1');

    const after = new QueryClient();
    expect(restoreQueryCache(after, storage, 'demo.u-2')).toBe(false);
    expect(after.getQueryData(['tasks', 'list', {}])).toBeUndefined();
  });

  it('descarta una copia vencida', () => {
    const storage = memoryStorage();
    const before = new QueryClient();
    before.setQueryData(['users'], [{ id: 'u-1' }]);
    saveQueryCache(before, storage, 'demo.u-1', 0);

    const after = new QueryClient();
    expect(restoreQueryCache(after, storage, 'demo.u-1', QUERY_CACHE_MAX_AGE_MS + 1)).toBe(false);
    expect(storage.data.size).toBe(0);
  });

  it('no guarda reportes ni consultas sin datos', () => {
    const storage = memoryStorage();
    const client = new QueryClient();
    client.setQueryData(['attendances', 'report', { from: '2026-12-01' }], { rows: [] });
    client.setQueryData(['sites', 'active'], [{ id: 's-1' }]);
    saveQueryCache(client, storage, 'demo.u-1');

    const raw = storage.getItem(`${QUERY_CACHE_PREFIX}demo.u-1`) ?? '';
    expect(raw).toContain('"sites"');
    expect(raw).not.toContain('"report"');
  });

  it('sin sesión no guarda nada, y al cerrar sesión se borran todas las copias', () => {
    const storage = memoryStorage();
    const client = new QueryClient();
    client.setQueryData(['dashboard'], { total: 1 });
    expect(saveQueryCache(client, storage, null)).toBe(false);

    saveQueryCache(client, storage, 'demo.u-1');
    storage.setItem('trazent.session', '{}');
    clearQueryCache(storage);
    expect([...storage.data.keys()]).toEqual(['trazent.session']);
  });
});
