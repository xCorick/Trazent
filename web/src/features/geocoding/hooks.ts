import { useMutation } from '@tanstack/react-query';

import { geocodingService } from './api';

/** Búsqueda de direcciones bajo demanda (no se guarda en caché: cada búsqueda la pide el usuario). */
export const useAddressSearch = () => useMutation({ mutationFn: geocodingService.search });
