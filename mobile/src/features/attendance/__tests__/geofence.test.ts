import { describe, expect, it } from 'vitest';
import { GeofenceStatus } from '@/types';
import type { Site } from '@/types';
import { previewGeofence } from '../geofence';

// Sitio de prueba: solo importan latitud, longitud y radio para la geocerca.
const site = { latitude: 27.4828, longitude: -109.9304, radiusMeters: 100 } as Site;

describe('previewGeofence', () => {
  it('marca DENTRO cuando la posición está en el centro del sitio', () => {
    const result = previewGeofence(site, { latitude: site.latitude, longitude: site.longitude, accuracyMeters: 10 });
    expect(result.status).toBe(GeofenceStatus.Inside);
    expect(result.distance).toBe(0);
  });

  it('marca FUERA cuando la distancia supera el radio', () => {
    // ~0.002° de latitud ≈ 222 m
    const result = previewGeofence(site, { latitude: site.latitude + 0.002, longitude: site.longitude });
    expect(result.status).toBe(GeofenceStatus.Outside);
    expect(result.distance).toBeGreaterThan(site.radiusMeters);
  });

  it('marca DESCONOCIDO cuando la precisión del GPS es peor que el radio', () => {
    const result = previewGeofence(site, { latitude: site.latitude, longitude: site.longitude, accuracyMeters: 150 });
    expect(result.status).toBe(GeofenceStatus.Unknown);
  });
});
