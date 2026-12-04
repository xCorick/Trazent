import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '@/theme/tokens';
import { AttendanceType } from '@/types';
import { AppButton, AppText, Icon } from '@/ui';
import { formatTime, formatToday } from '@/utils/format';
import { useLastMovement, useSites } from '../hooks';
import { GeofenceBadge } from './GeofenceBadge';

interface TodayCardProps {
  greeting: string;
  onRegister: () => void;
}

/**
 * Tarjeta principal del inicio: saludo, último registro y botón de asistencia.
 * El resumen usa el último movimiento de cualquier sitio y dice en cuál fue. Si toca entrada o
 * salida se decide en Asistencia, según el sitio que se elija.
 */
export function TodayCard({ greeting, onRegister }: TodayCardProps) {
  const { isLoading, last } = useLastMovement();
  const sites = useSites();
  const queued = last !== undefined && last.attendance === undefined;
  // Los registros en cola no traen el nombre del sitio: se busca en el catálogo.
  const siteName =
    last?.attendance?.siteName ?? sites.data?.find((site) => site.id === last?.siteId)?.name ?? 'el sitio';

  let status: string;
  if (!last) {
    status = 'Aún no registras tu entrada.';
  } else {
    const movement = last.type === AttendanceType.CheckIn ? 'Entrada' : 'Salida';
    status = last.attendance
      ? `${movement} en ${siteName} · ${formatTime(last.attendance.receivedAtServer)}`
      : `${movement} en ${siteName} · ${formatTime(last.at)}, pendiente de enviar.`;
  }

  return (
    <View style={styles.card}>
      <AppText variant="caption" style={styles.date}>
        {formatToday()}
      </AppText>
      <AppText variant="title" tone="inverse">
        {greeting}
      </AppText>
      {isLoading ? (
        <ActivityIndicator color={colors.white} style={styles.loader} />
      ) : (
        <View style={styles.status}>
          <Icon name={queued ? 'cloudOff' : 'check'} size={16} color={colors.white} />
          <AppText variant="small" style={styles.statusText}>
            {status}
          </AppText>
        </View>
      )}
      {last?.attendance && (
        <View style={styles.badge}>
          <GeofenceBadge status={last.attendance.geofenceStatus} distanceMeters={last.attendance.distanceMeters} />
        </View>
      )}
      <View style={styles.cta}>
        <AppButton label="Registrar asistencia" icon="camera" variant="light" onPress={onRegister} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.blue800 },
  date: { color: 'rgba(255,255,255,0.75)' },
  loader: { alignSelf: 'flex-start' },
  status: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  statusText: { flex: 1, color: 'rgba(255,255,255,0.92)' },
  badge: { marginTop: spacing.xs },
  cta: { marginTop: spacing.sm },
});
