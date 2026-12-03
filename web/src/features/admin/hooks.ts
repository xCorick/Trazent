import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  CreateUserRequest,
  SaveSiteRequest,
  SiteAssignmentRequest,
  UpdateSiteRequest,
  UpdateUserRequest,
} from '@/types';
import { queryKeys } from '@/services/queryKeys';
import { siteService, userService } from './api';

/** Hooks de las pantallas de administración (usuarios, sitios y geocercas). */

export const useUsers = () => useQuery({ queryKey: queryKeys.users, queryFn: userService.list });

function useInvalidateUsers() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.users });
    void queryClient.invalidateQueries({ queryKey: queryKeys.contractors });
  };
}

export function useCreateUser() {
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn: (request: CreateUserRequest) => userService.create(request),
    onSuccess: invalidate,
  });
}

export function useUpdateUser() {
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn: (request: UpdateUserRequest) => userService.update(request),
    onSuccess: invalidate,
  });
}

export const useAllSites = () => useQuery({ queryKey: queryKeys.allSites, queryFn: siteService.list });

function useInvalidateSites() {
  const queryClient = useQueryClient();
  return () => {
    // Invalida tanto la lista completa como el catálogo de sitios activos.
    void queryClient.invalidateQueries({ queryKey: ['sites'] });
    void queryClient.invalidateQueries({ queryKey: ['tasks'] });
  };
}

export function useCreateSite() {
  const invalidate = useInvalidateSites();
  return useMutation({ mutationFn: (request: SaveSiteRequest) => siteService.create(request), onSuccess: invalidate });
}

export function useUpdateSite() {
  const invalidate = useInvalidateSites();
  return useMutation({
    mutationFn: (request: UpdateSiteRequest) => siteService.update(request),
    onSuccess: invalidate,
  });
}

/** Contratistas asignados a un sitio. */
export const useSiteAssignments = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.siteAssignments(siteId ?? ''),
    queryFn: () => siteService.assignments(siteId as string),
    enabled: Boolean(siteId),
  });

/** Asignar o quitar contratistas cambia la lista del sitio y su conteo en la tarjeta. */
function useInvalidateAssignments() {
  const queryClient = useQueryClient();
  return (_: unknown, request: SiteAssignmentRequest) => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.siteAssignments(request.siteId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.allSites });
  };
}

export function useAssignSite() {
  const invalidate = useInvalidateAssignments();
  return useMutation({
    mutationFn: (request: SiteAssignmentRequest) => siteService.assign(request),
    onSuccess: invalidate,
  });
}

export function useUnassignSite() {
  const invalidate = useInvalidateAssignments();
  return useMutation({
    mutationFn: (request: SiteAssignmentRequest) => siteService.unassign(request),
    onSuccess: invalidate,
  });
}
