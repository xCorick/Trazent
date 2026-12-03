import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/services/queryKeys';
import { session } from '@/services/session';
import { catalogService } from './api';

/**
 * Sitios y contratistas se guardan también en el navegador (por empresa). Así el formulario de
 * «Asignar tarea» funciona sin conexión aunque se recargue la página; al volver la red se actualizan.
 */
const snapshotKey = (name: string) => `trazent.cache.${session.companyCode() ?? 'sin-empresa'}.${name}`;

function readSnapshot<T>(name: string): T | undefined {
  try {
    const raw = localStorage.getItem(snapshotKey(name));
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

function withSnapshot<T>(name: string, load: () => Promise<T>) {
  return async (): Promise<T> => {
    const data = await load();
    try {
      localStorage.setItem(snapshotKey(name), JSON.stringify(data));
    } catch {
      // Sin almacenamiento disponible solo se pierde la copia sin conexión.
    }
    return data;
  };
}

const CATALOG_STALE_MS = 5 * 60_000;

export const useSites = () =>
  useQuery({
    queryKey: queryKeys.sites,
    queryFn: withSnapshot('sites', catalogService.sites),
    staleTime: CATALOG_STALE_MS,
    // La copia guardada se muestra de inmediato y se considera vieja, así que se vuelve a pedir.
    initialData: () => readSnapshot<Awaited<ReturnType<typeof catalogService.sites>>>('sites'),
    initialDataUpdatedAt: 0,
  });

export const useContractors = () =>
  useQuery({
    queryKey: queryKeys.contractors,
    queryFn: withSnapshot('contractors', catalogService.contractors),
    staleTime: CATALOG_STALE_MS,
    initialData: () => readSnapshot<Awaited<ReturnType<typeof catalogService.contractors>>>('contractors'),
    initialDataUpdatedAt: 0,
  });
