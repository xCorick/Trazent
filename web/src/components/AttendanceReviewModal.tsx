import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { Alert, Button, Descriptions, Form, Image, Input, Modal, Radio } from 'antd';
import { useEffect, useState } from 'react';
import { GeofenceTag } from '@/atoms';
import { AttendanceType, GeofenceStatus, ReviewStatus, SyncStatus, VerificationMethod } from '@/types';
import type { Attendance } from '@/types';
import { formatDateTime, formatDistance } from '@/utils/format';
import { upperMultiline } from '@/utils/validation';

interface AttendanceReviewModalProps {
  attendance: Attendance | null;
  loading: boolean;
  onClose: () => void;
  onReview: (accept: boolean, verificationMethod: VerificationMethod, comment?: string) => Promise<void>;
}

const verificationMethodLabel: Record<VerificationMethod, string> = {
  [VerificationMethod.AppEvidence]: 'Con la foto y los datos de la app',
  [VerificationMethod.InPerson]: 'En persona, en el sitio',
  [VerificationMethod.Other]: 'Otro medio (llamada, mensaje, cámaras…)',
};

/** Por qué una asistencia pide revisión: fuera de la geocerca, ubicación poco precisa o GPS simulado. */
function reviewReasons(attendance: Attendance): string[] {
  const reasons: string[] = [];
  if (attendance.geofenceStatus === GeofenceStatus.Outside) {
    reasons.push(`Se registró fuera de la geocerca, a ${formatDistance(attendance.distanceMeters)} del sitio.`);
  }
  if (attendance.geofenceStatus === GeofenceStatus.Unknown) {
    reasons.push('La ubicación del teléfono fue poco precisa; no se pudo confirmar si estaba en el sitio.');
  }
  if (attendance.isMocked) reasons.push('El teléfono reportó una ubicación simulada (app de GPS falso).');
  return reasons;
}

/** Revisión de una asistencia: aceptarla o rechazarla, indicando cómo se verificó (D-20). */
export function AttendanceReviewModal({ attendance, loading, onClose, onReview }: AttendanceReviewModalProps) {
  const [method, setMethod] = useState<VerificationMethod>(VerificationMethod.AppEvidence);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [decision, setDecision] = useState<'accept' | 'reject' | null>(null);

  useEffect(() => {
    setMethod(VerificationMethod.AppEvidence);
    setComment('');
    setError(null);
    setDecision(null);
  }, [attendance?.id]);

  if (!attendance) return null;
  const isPending = attendance.reviewStatus === ReviewStatus.Pending;
  const reasons = reviewReasons(attendance);
  const movement = attendance.type === AttendanceType.CheckIn ? 'Entrada' : 'Salida';

  const submit = async (accept: boolean) => {
    if (!accept && !comment.trim()) {
      setError('Escribe el motivo del rechazo; el contratista lo verá en su historial.');
      return;
    }
    setDecision(accept ? 'accept' : 'reject');
    await onReview(accept, method, upperMultiline(comment));
  };

  const footer = isPending
    ? [
        <Button
          key="reject"
          danger
          icon={<CloseOutlined />}
          loading={loading && decision === 'reject'}
          disabled={loading}
          onClick={() => void submit(false)}
        >
          Rechazar
        </Button>,
        <Button
          key="accept"
          type="primary"
          icon={<CheckOutlined />}
          loading={loading && decision === 'accept'}
          disabled={loading}
          onClick={() => void submit(true)}
        >
          Aceptar
        </Button>,
      ]
    : [
        <Button key="close" onClick={onClose}>
          Cerrar
        </Button>,
      ];

  return (
    <Modal open title="Revisar asistencia" onCancel={onClose} footer={footer} width={640} className="tz-review-modal">
      <div className="tz-review-modal__media">
        <Image src={attendance.photoUrl} alt={`Foto de asistencia de ${attendance.userName}`} />
      </div>

      {isPending && reasons.length > 0 && (
        <Alert
          type="warning"
          showIcon
          className="tz-review-modal__reasons"
          message="Por qué requiere revisión"
          description={
            <ul>
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          }
        />
      )}

      <Descriptions column={1} size="small" className="tz-review-modal__details">
        <Descriptions.Item label="Contratista">{attendance.userName}</Descriptions.Item>
        <Descriptions.Item label="Sitio">{attendance.siteName}</Descriptions.Item>
        <Descriptions.Item label="Registro">
          {movement} · {formatDateTime(attendance.capturedAtDevice)}
        </Descriptions.Item>
        <Descriptions.Item label="Geocerca">
          <GeofenceTag status={attendance.geofenceStatus} distanceMeters={attendance.distanceMeters} />
        </Descriptions.Item>
        {attendance.accuracyMeters !== undefined && attendance.accuracyMeters !== null && (
          <Descriptions.Item label="Precisión del GPS">± {Math.round(attendance.accuracyMeters)} m</Descriptions.Item>
        )}
        {attendance.syncStatus === SyncStatus.SyncedFromOffline && (
          <Descriptions.Item label="Envío">
            Capturada sin conexión; llegó el {formatDateTime(attendance.receivedAtServer)}
          </Descriptions.Item>
        )}
      </Descriptions>

      {isPending ? (
        <Form layout="vertical">
          <Form.Item label="¿Cómo lo verificaste?" required>
            <Radio.Group
              value={method}
              onChange={(event) => setMethod(event.target.value as VerificationMethod)}
              className="tz-review-modal__methods"
              options={Object.values(VerificationMethod).map((value) => ({
                value,
                label: verificationMethodLabel[value],
              }))}
            />
          </Form.Item>
          <Form.Item
            label="Comentario (obligatorio al rechazar)"
            validateStatus={error ? 'error' : undefined}
            help={error ?? undefined}
          >
            <Input.TextArea
              rows={3}
              maxLength={500}
              showCount
              className="tz-uppercase"
              value={comment}
              placeholder="Ej. Estaba en la caseta de acceso, a un lado del sitio."
              onChange={(event) => {
                setComment(event.target.value);
                if (error) setError(null);
              }}
            />
          </Form.Item>
        </Form>
      ) : (
        <Alert
          type={attendance.reviewStatus === ReviewStatus.Approved ? 'success' : 'warning'}
          showIcon
          message={`${attendance.reviewStatus === ReviewStatus.Approved ? 'Aceptada' : 'Rechazada'} por ${
            attendance.reviewerName ?? 'el supervisor'
          }${attendance.reviewedAt ? ` · ${formatDateTime(attendance.reviewedAt)}` : ''}`}
          description={
            <>
              {attendance.verificationMethod && (
                <div>Verificación: {verificationMethodLabel[attendance.verificationMethod]}</div>
              )}
              {attendance.reviewerComment && <div>{attendance.reviewerComment}</div>}
            </>
          }
        />
      )}
    </Modal>
  );
}
