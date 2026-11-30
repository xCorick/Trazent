import type { Coordinates } from '@/utils/geo';

/** Un resultado de búsqueda de direcciones. */
export interface AddressResult extends Coordinates {
  id: number;
  label: string;
}

interface NominatimPlace {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

/**
 * Buscador de direcciones de OpenStreetMap (Nominatim). Es gratuito, pero su política de uso pide
 * como máximo una búsqueda por segundo y nada de autocompletar: solo se busca al presionar Enter.
 * https://operations.osmfoundation.org/policies/nominatim/
 */
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

export const geocodingService = {
  async search(query: string): Promise<AddressResult[]> {
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      limit: '5',
      countrycodes: 'mx',
      'accept-language': 'es',
    });
    let response: Response;
    try {
      response = await fetch(`${NOMINATIM_URL}?${params.toString()}`, { headers: { Accept: 'application/json' } });
    } catch {
      throw new Error('No se pudo conectar con el buscador de direcciones.');
    }
    if (!response.ok) throw new Error('El buscador de direcciones no respondió. Intenta de nuevo en unos segundos.');
    const places = (await response.json()) as NominatimPlace[];
    return places.map((place) => ({
      id: place.place_id,
      label: place.display_name,
      latitude: Number(place.lat),
      longitude: Number(place.lon),
    }));
  },
};
