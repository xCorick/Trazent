import 'leaflet/dist/leaflet.css';
import { EnvironmentOutlined } from '@ant-design/icons';
import { Alert, Input } from 'antd';
import L from 'leaflet';
import type { LatLngExpression, LatLngTuple } from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { useAddressSearch } from '@/features/geocoding';
import type { AddressResult } from '@/features/geocoding';
import { colors } from '@/theme/tokens';
import type { Coordinates } from '@/utils/geo';

interface SiteLocationMapProps {
  latitude?: number;
  longitude?: number;
  radiusMeters: number;
  /** El modal está abierto: Leaflet recalcula su tamaño cuando el mapa ya es visible. */
  active: boolean;
  onChange: (coordinates: Coordinates) => void;
  /** Al elegir un resultado de búsqueda, su dirección completa. */
  onAddressFound?: (address: string) => void;
}

/** Sin coordenadas todavía: se muestra todo México. */
const FALLBACK_CENTER: LatLngTuple = [23.6345, -102.5528];
const FALLBACK_ZOOM = 5;
const SITE_ZOOM = 17;

// Marcador hecho con CSS: el ícono por defecto de Leaflet no encuentra sus imágenes al empaquetar con Vite.
const pinIcon = L.divIcon({ className: 'tz-map-pin', iconSize: [22, 22], iconAnchor: [11, 11] });

const round = (value: number) => Number(value.toFixed(6));
const isCoordinate = (value?: number): value is number => typeof value === 'number' && Number.isFinite(value);

function ClickToPick({ onPick }: { onPick: (coordinates: Coordinates) => void }) {
  useMapEvents({ click: ({ latlng }) => onPick({ latitude: round(latlng.lat), longitude: round(latlng.lng) }) });
  return null;
}

/** Mantiene el mapa en el punto elegido, aunque las coordenadas se escriban a mano. */
function FollowPosition({ position, active }: { position: LatLngTuple | null; active: boolean }) {
  const map = useMap();
  const positionRef = useRef(position);
  positionRef.current = position;

  // El modal se anima al abrir; hasta que termina, el mapa mide 0 px.
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      map.invalidateSize();
      const current = positionRef.current;
      if (current) map.setView(current, SITE_ZOOM);
      else map.setView(FALLBACK_CENTER, FALLBACK_ZOOM);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [active, map]);

  // Se espera a que termine de escribir para no brincar con cada dígito.
  const lat = position?.[0];
  const lng = position?.[1];
  useEffect(() => {
    if (!active || lat === undefined || lng === undefined) return;
    const timer = window.setTimeout(() => {
      const target: LatLngTuple = [lat, lng];
      if (!map.getBounds().contains(target)) map.setView(target, Math.max(map.getZoom(), 15));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [active, lat, lng, map]);

  return null;
}

/** Mapa de OpenStreetMap para elegir el centro de la geocerca: buscar dirección, clic o arrastrar el marcador. */
export function SiteLocationMap({
  latitude,
  longitude,
  radiusMeters,
  active,
  onChange,
  onAddressFound,
}: SiteLocationMapProps) {
  const search = useAddressSearch();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AddressResult[] | null>(null);
  const position: LatLngTuple | null = isCoordinate(latitude) && isCoordinate(longitude) ? [latitude, longitude] : null;

  // Al cerrar el modal se limpia la búsqueda.
  useEffect(() => {
    if (active) return;
    setQuery('');
    setResults(null);
    search.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir o cerrar
  }, [active]);

  const pick = (result: AddressResult) => {
    onChange({ latitude: round(result.latitude), longitude: round(result.longitude) });
    onAddressFound?.(result.label);
    setResults(null);
  };

  const runSearch = (value: string) => {
    const text = value.trim();
    if (text.length < 3 || search.isPending) return;
    search.mutate(text, {
      onSuccess: (found) => {
        if (found.length === 1) pick(found[0]);
        else setResults(found);
      },
    });
  };

  return (
    <div className="tz-site-map">
      <Input.Search
        className="tz-site-map__search"
        placeholder="Buscar dirección: calle, número, colonia, ciudad"
        enterButton="Buscar"
        allowClear
        value={query}
        loading={search.isPending}
        onChange={(event) => setQuery(event.target.value)}
        // Enter no debe enviar el formulario del sitio.
        onPressEnter={(event) => event.preventDefault()}
        onSearch={(value, event) => {
          event?.preventDefault();
          if (!value) setResults(null);
          else runSearch(value);
        }}
      />
      {search.isError && (
        <Alert type="warning" showIcon message={search.error.message} className="tz-site-map__alert" />
      )}
      {results && results.length === 0 && (
        <Alert
          type="info"
          showIcon
          className="tz-site-map__alert"
          message="No se encontró esa dirección. Prueba con menos datos (calle y ciudad) o marca el punto en el mapa."
        />
      )}
      {results && results.length > 1 && (
        <ul className="tz-site-map__results">
          {results.map((result) => (
            <li key={result.id}>
              <button type="button" onClick={() => pick(result)}>
                <EnvironmentOutlined /> {result.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <MapContainer
        className="tz-site-map__map"
        center={(position ?? FALLBACK_CENTER) as LatLngExpression}
        zoom={position ? SITE_ZOOM : FALLBACK_ZOOM}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <ClickToPick onPick={onChange} />
        <FollowPosition position={position} active={active} />
        {position && (
          <>
            <Circle
              center={position}
              radius={radiusMeters}
              pathOptions={{
                color: colors.blue700,
                fillColor: colors.blue700,
                fillOpacity: 0.12,
                weight: 2,
                dashArray: '6 5',
              }}
            />
            <Marker
              position={position}
              icon={pinIcon}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  const { lat, lng } = (event.target as L.Marker).getLatLng();
                  onChange({ latitude: round(lat), longitude: round(lng) });
                },
              }}
            />
          </>
        )}
      </MapContainer>
    </div>
  );
}
