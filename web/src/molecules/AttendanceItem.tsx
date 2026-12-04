import { CloudSyncOutlined, LoginOutlined, LogoutOutlined, WarningOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { GeofenceTag, StatusTag, UserAvatar } from '@/atoms';
import { AttendanceType, ReviewStatus, SyncStatus } from '@/types';
import type { Attendance } from '@/types';
import { formatTime } from '@/utils/format';

interface AttendanceItemProps {
  attendance: Attendance;
  /** En la app móvil no se muestra el nombre (es el propio contratista). */
  showUser?: boolean;
  /** Si viene, muestra «Revisar» en las asistencias por revisar y «Ver revisión» en las ya revisadas. */
  onReview?: (attendance: Attendance) => void;
}

export function AttendanceItem({ attendance, showUser = true, onReview }: AttendanceItemProps) {
  const isCheckIn = attendance.type === AttendanceType.CheckIn;
  const toReview = attendance.requiresReview && attendance.reviewStatus === ReviewStatus.Pending;
  const reviewed = attendance.reviewStatus !== ReviewStatus.Pending;

  return (
    <div className="tz-attendance">
      <img
        className="tz-attendance__photo"
        src={attendance.photoUrl}
        alt={`Foto de ${attendance.userName}`}
        loading="lazy"
      />
      <div className="tz-attendance__body">
        <div className="tz-attendance__head">
          {showUser && <UserAvatar name={attendance.userName} size={24} />}
          <span className="tz-attendance__name">{showUser ? attendance.userName : attendance.siteName}</span>
          <span className="tz-attendance__time">
            {isCheckIn ? <LoginOutlined /> : <LogoutOutlined />} {isCheckIn ? 'Entrada' : 'Salida'} ·{' '}
            {formatTime(attendance.receivedAtServer)}
          </span>
        </div>
        {showUser && <div className="tz-attendance__site">{attendance.siteName}</div>}
        <div className="tz-attendance__tags">
          <GeofenceTag status={attendance.geofenceStatus} distanceMeters={attendance.distanceMeters} />
          {attendance.isMocked && (
            <StatusTag tone="red" icon={<WarningOutlined />}>
              Ubicación falsificada
            </StatusTag>
          )}
          {attendance.syncStatus === SyncStatus.SyncedFromOffline && (
            <StatusTag tone="gray" icon={<CloudSyncOutlined />}>
              Capturada sin conexión
            </StatusTag>
          )}
          {attendance.reviewStatus === ReviewStatus.Approved && <StatusTag tone="blue">Aceptada</StatusTag>}
          {attendance.reviewStatus === ReviewStatus.Rejected && <StatusTag tone="red">Rechazada</StatusTag>}
          {toReview && <StatusTag tone="orange">Requiere revisión</StatusTag>}
        </div>
        {onReview && (toReview || reviewed) && (
          <Button
            size="small"
            type={toReview ? 'primary' : 'link'}
            className="tz-attendance__review"
            onClick={() => onReview(attendance)}
          >
            {toReview ? 'Revisar' : 'Ver revisión'}
          </Button>
        )}
      </div>
    </div>
  );
}
