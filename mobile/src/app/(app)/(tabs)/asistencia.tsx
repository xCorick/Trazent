import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { env } from '@/config/env';
import { getCurrentPosition } from '@/device/location';
import type { DevicePosition } from '@/device/location';
import {
  GeofenceBadge,
  isInside,
  previewGeofence,
  movementProblem,
  useCheckIn,
  useOpenEntry,
  useSiteMovements,
  useSites,
} from '@/features/attendance';
import type { CheckInResult } from '@/features/attendance';
import { useOffline } from '@/offline';
import { errorMessage } from '@/services/apiError';
import { colors, spacing } from '@/theme/tokens';
import { AttendanceType } from '@/types';
import {
  AppButton,
  AppText,
  Banner,
  Card,
  EmptyState,
  Icon,
  PhotoField,
  Screen,
  SectionTitle,
  SegmentedControl,
} from '@/ui';
import { formatDistance, formatTime } from '@/utils/format';
import { offsetCoordinates } from '@/utils/geo';
import { newId } from '@/utils/id';

/** Con datos simulados se puede probar la geocerca sin estar en el sitio. */
type LocationMode = 'inside' | 'outside' | 'device';

const locationOptions: { label: string; value: LocationMode }[] = [
  { label: 'Simular dentro', value: 'inside' },
  { label: 'Simular fuera', value: 'outside' },
  { label: 'GPS real', value: 'device' },
];

export default function AttendanceScreen() {
  const { online } = useOffline();
  const sites = useSites();
  const { bySite } = useSiteMovements();
  const checkIn = useCheckIn();

  const [siteChoice, setSiteChoice] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [mode, setMode] = useState<LocationMode>(env.useMocks ? 'inside' : 'device');
  const [position, setPosition] = useState<DevicePosition | null>(null);
  const [locating, setLocating] = useState(false);
  const [result, setResult] = useState<CheckInResult | null>(null);
  // Tipo del registro que se acaba de hacer. No sirve `type`: se recalcula en cuanto el registro
  // cuenta (tras una entrada, `type` pasa a salida) y el mensaje saldría al revés.
  const [resultType, setResultType] = useState<AttendanceType>(AttendanceType.CheckIn);

  // Regla: una sola entrada abierta a la vez, y su salida en el mismo sitio (la misma geocerca).
  const { openEntry: lastOpenEntry } = useOpenEntry();
  const openSite = lastOpenEntry ? sites.data?.find((s) => s.id === lastOpenEntry.siteId) : undefined;
  // Si el sitio de la entrada abierta ya no está asignado, no se podría registrar su salida:
  // no se bloquea al contratista y se le avisa (abajo) para que hable con su supervisor.
  const openEntry = openSite ? lastOpenEntry : undefined;
  const orphanEntry = lastOpenEntry && sites.data && !openSite ? lastOpenEntry : undefined;

  // Con entrada abierta, el sitio es el de esa entrada y toca salida. Sin ella, toca entrada en el sitio elegido.
  const site = openSite ?? sites.data?.find((s) => s.id === siteChoice) ?? sites.data?.[0];
  const type = openEntry ? AttendanceType.CheckOut : AttendanceType.CheckIn;

  const chooseType = (value: AttendanceType) => {
    if (value === type || !site) return;
    const problem = movementProblem(openEntry, value, site.id, openSite?.name);
    if (problem) Alert.alert(value === AttendanceType.CheckIn ? 'Registrar entrada' : 'Registrar salida', problem);
  };
  // Se recalcula sola si el tiempo real trae una geocerca nueva: `site` es el objeto recién consultado.
  const preview = useMemo(() => (site && position ? previewGeofence(site, position) : null), [site, position]);

  // Si el sitio que se estaba usando desaparece (lo desactivaron o le quitaron la asignación),
  // se toma el primero disponible y se avisa. La ubicación y la elección manual eran de ese sitio.
  const [siteGone, setSiteGone] = useState(false);
  const previousSiteId = useRef<string | undefined>(undefined);
  useEffect(() => {
    const previous = previousSiteId.current;
    if (previous && sites.data && !sites.data.some((s) => s.id === previous)) {
      setSiteChoice(null);
      setPosition(null);
      setSiteGone(true);
    }
    previousSiteId.current = site?.id;
  }, [sites.data, site?.id]);

  const reset = () => {
    setPhoto(null);
    setPosition(null);
    setResult(null);
  };

  const locate = async () => {
    if (!site) return;
    setPosition(null);
    setLocating(true);
    try {
      if (mode === 'device') {
        setPosition(await getCurrentPosition());
      } else {
        await new Promise((resolve) => setTimeout(resolve, 600));
        const meters = mode === 'inside' ? site.radiusMeters * 0.3 : site.radiusMeters * 3.5;
        const point = offsetCoordinates(site, meters * 0.6, meters * 0.8);
        setPosition({ ...point, accuracyMeters: mode === 'inside' ? 9 : 14, isMocked: false });
      }
    } catch (error) {
      Alert.alert('Ubicación', errorMessage(error));
    } finally {
      setLocating(false);
    }
  };

  const submit = async () => {
    if (!site || !position || !photo) return;
    const problem = movementProblem(openEntry, type, site.id, openSite?.name);
    if (problem) {
      Alert.alert('No se puede registrar', problem);
      return;
    }
    try {
      const response = await checkIn.mutateAsync({
        clientId: newId(),
        siteId: site.id,
        type,
        capturedAtDevice: new Date().toISOString(),
        latitude: position.latitude,
        longitude: position.longitude,
        accuracyMeters: position.accuracyMeters,
        isMocked: position.isMocked,
        photoUri: photo,
      });
      setResultType(type);
      setResult(response);
    } catch (error) {
      Alert.alert('No se pudo registrar', errorMessage(error));
    }
  };

  if (result) {
    const isCheckIn = resultType === AttendanceType.CheckIn;
    return (
      <Screen>
        <View style={styles.result}>
          <Icon name={result.queued ? 'cloudOff' : 'check'} size={64} color={colors.blue700} />
          <AppText variant="title" style={styles.center}>
            {isCheckIn ? 'Entrada' : 'Salida'} {result.queued ? 'guardada' : 'registrada'}
          </AppText>
          <AppText tone="muted" style={styles.center}>
            {result.queued
              ? 'Se guardó en el teléfono y se enviará automáticamente al recuperar la señal.'
              : `${result.attendance.siteName} · ${formatTime(result.attendance.receivedAtServer)} (hora del servidor)`}
          </AppText>
          {!result.queued && (
            <GeofenceBadge
              status={result.attendance.geofenceStatus}
              distanceMeters={result.attendance.distanceMeters}
            />
          )}
        </View>
        <AppButton
          label="Volver al inicio"
          onPress={() => {
            reset();
            router.navigate('/');
          }}
        />
      </Screen>
    );
  }

  const ready = Boolean(site && photo && position);
  // sites.active respondió con una lista vacía: el contratista no tiene sitios asignados.
  const noSites = sites.data?.length === 0;
  // Con el nombre del sitio en el botón no hay duda de dónde se registra.
  const submitLabel = !online
    ? 'Guardar sin conexión'
    : type === AttendanceType.CheckIn
      ? `Registrar entrada en ${site?.name ?? 'el sitio'}`
      : `Registrar salida de ${site?.name ?? 'el sitio'}`;

  if (noSites) {
    return (
      <Screen
        footer={
          <AppButton label={submitLabel} icon={online ? 'check' : 'cloudOff'} disabled onPress={() => undefined} />
        }
      >
        <AppText variant="title">Registrar asistencia</AppText>
        <EmptyState
          icon="pin"
          title="No tienes sitios asignados."
          description="Pide a tu supervisor que te asigne a un sitio de trabajo."
        />
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <AppButton
          label={submitLabel}
          icon={online ? 'check' : 'cloudOff'}
          disabled={!ready}
          loading={checkIn.isPending}
          onPress={() => void submit()}
        />
      }
    >
      <AppText variant="title">Registrar asistencia</AppText>
      <SegmentedControl
        value={type}
        onChange={chooseType}
        options={[
          { label: 'Entrada', value: AttendanceType.CheckIn },
          { label: 'Salida', value: AttendanceType.CheckOut },
        ]}
      />

      <SectionTitle>1. Sitio de trabajo</SectionTitle>
      {orphanEntry && (
        <Banner tone="orange" icon="warning">
          {`Tienes una entrada abierta en ${orphanEntry.attendance?.siteName ?? 'un sitio'} que ya no tienes asignado. Avisa a tu supervisor.`}
        </Banner>
      )}
      {siteGone && (
        <Banner tone="orange" icon="warning">
          Ese sitio ya no está disponible.
        </Banner>
      )}
      {sites.isLoading ? (
        <ActivityIndicator color={colors.blue700} />
      ) : (
        sites.data?.map((item) => {
          const last = bySite.get(item.id);
          return (
            <Card
              key={item.id}
              selected={item.id === site?.id}
              onPress={() => {
                if (openSite && item.id !== openSite.id) {
                  Alert.alert(
                    'Entrada abierta',
                    `Tu entrada abierta es en ${openSite.name}. Registra ahí tu salida antes de cambiar de sitio.`,
                  );
                  return;
                }
                setSiteChoice(item.id);
                setSiteGone(false);
                setPosition(null);
              }}
            >
              <AppText variant="label">{item.name}</AppText>
              {item.address && (
                <AppText variant="caption" tone="muted">
                  {item.address} · radio {item.radiusMeters} m
                </AppText>
              )}
              <AppText variant="caption" tone={isInside(last) ? 'primary' : 'muted'}>
                {isInside(last) && last ? `Dentro desde ${formatTime(last.at)}` : 'Sin entrada'}
              </AppText>
            </Card>
          );
        })
      )}

      <SectionTitle>2. Fotografía</SectionTitle>
      <PhotoField value={photo} onChange={setPhoto} label="Tomar foto de asistencia" facing="front" />

      <SectionTitle>3. Ubicación</SectionTitle>
      {env.useMocks && (
        <SegmentedControl
          value={mode}
          onChange={(value) => {
            setMode(value);
            setPosition(null);
          }}
          options={locationOptions}
        />
      )}
      <AppButton
        label={locating ? 'Obteniendo ubicación…' : position ? 'Volver a obtener ubicación' : 'Obtener mi ubicación'}
        icon="location"
        variant="secondary"
        loading={locating}
        disabled={!site}
        onPress={() => void locate()}
      />
      {preview && position && (
        <Card>
          <GeofenceBadge status={preview.status} />
          <AppText variant="small" tone="muted">
            A {formatDistance(preview.distance)} del sitio (radio {site?.radiusMeters} m)
            {position.accuracyMeters !== undefined ? ` · precisión ±${position.accuracyMeters} m` : ''}
          </AppText>
        </Card>
      )}
      {position?.isMocked && (
        <Banner tone="orange" icon="warning">
          El teléfono reporta una ubicación simulada. El registro se enviará, pero el supervisor lo revisará.
        </Banner>
      )}
      {!ready && (
        <AppText variant="caption" tone="muted" style={styles.center}>
          Elige el sitio, toma la foto y obtén tu ubicación para continuar.
        </AppText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  result: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  center: { textAlign: 'center' },
});
