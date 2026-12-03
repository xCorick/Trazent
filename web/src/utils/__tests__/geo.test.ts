import { describe, expect, it } from 'vitest';
import { distanceMeters, mapUrl, offsetCoordinates } from '@/utils/geo';

// Plantilla para el equipo: cada integrante crea su archivo <modulo>.test.ts en esta carpeta.
describe('distanceMeters (Haversine)', () => {
  const hermosillo = { latitude: 29.0729, longitude: -110.9559 };

  it('devuelve 0 para el mismo punto', () => {
    expect(distanceMeters(hermosillo, hermosillo)).toBe(0);
  });

  it('calcula ~111 km por grado de latitud', () => {
    const north = { latitude: hermosillo.latitude + 1, longitude: hermosillo.longitude };
    expect(distanceMeters(hermosillo, north)).toBeGreaterThan(111_000);
    expect(distanceMeters(hermosillo, north)).toBeLessThan(111_400);
  });

  it('es simétrica', () => {
    const other = { latitude: 27.4828, longitude: -109.9304 }; // Cd. Obregón
    expect(distanceMeters(hermosillo, other)).toBeCloseTo(distanceMeters(other, hermosillo), 6);
  });
});

describe('offsetCoordinates', () => {
  it('desplaza el punto la distancia pedida (ida y vuelta con distanceMeters)', () => {
    const origin = { latitude: 29.0729, longitude: -110.9559 };
    const moved = offsetCoordinates(origin, 300, 400); // 3-4-5 → 500 m
    expect(distanceMeters(origin, moved)).toBeCloseTo(500, 0);
  });
});

describe('mapUrl', () => {
  it('genera un enlace de OpenStreetMap con las coordenadas', () => {
    expect(mapUrl({ latitude: 1.5, longitude: -2.5 })).toBe(
      'https://www.openstreetmap.org/?mlat=1.5&mlon=-2.5#map=17/1.5/-2.5',
    );
  });
});
