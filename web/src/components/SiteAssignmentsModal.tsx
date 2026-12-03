import { DeleteOutlined, UserAddOutlined } from '@ant-design/icons';
import { Alert, App, Button, Modal, Popconfirm, Select, Skeleton } from 'antd';
import { useState } from 'react';
import { UserAvatar, UserStatusTag } from '@/atoms';
import { useAssignSite, useSiteAssignments, useUnassignSite } from '@/features/admin';
import { useContractors } from '@/features/catalogs';
import { EmptyState } from '@/molecules';
import { errorMessage } from '@/services/apiError';
import { UserStatus } from '@/types';
import type { Site } from '@/types';
import { formatDateTime } from '@/utils/format';

interface SiteAssignmentsModalProps {
  site: Site | null;
  onClose: () => void;
}

/**
 * Contratistas asignados a un sitio (solo administrador). Solo en los sitios asignados el contratista
 * puede checar entrada y salida desde la app móvil (D-15). Es independiente de las tareas.
 */
export function SiteAssignmentsModal({ site, onClose }: SiteAssignmentsModalProps) {
  const { message } = App.useApp();
  const assignments = useSiteAssignments(site?.id);
  const contractors = useContractors();
  const assign = useAssignSite();
  const unassign = useUnassignSite();
  const [selected, setSelected] = useState<string | undefined>();
  const [removingId, setRemovingId] = useState<string | null>(null);

  if (!site) return null;

  const assigned = assignments.data ?? [];
  const assignedIds = new Set(assigned.map((a) => a.userId));
  const options = (contractors.data ?? [])
    .filter((c) => !assignedIds.has(c.id))
    .map((c) => ({ value: c.id, label: c.specialty ? `${c.fullName} · ${c.specialty}` : c.fullName }));

  const handleAssign = async () => {
    if (!selected) return;
    const name = contractors.data?.find((c) => c.id === selected)?.fullName ?? 'El contratista';
    try {
      await assign.mutateAsync({ siteId: site.id, userId: selected });
      message.success(`${name} ya puede checar en ${site.name}.`);
      setSelected(undefined);
    } catch (err) {
      message.error(errorMessage(err));
    }
  };

  const handleRemove = async (userId: string, name: string) => {
    setRemovingId(userId);
    try {
      await unassign.mutateAsync({ siteId: site.id, userId });
      message.success(`${name} ya no puede checar en ${site.name}.`);
    } catch (err) {
      message.error(errorMessage(err));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Modal
      open
      title={`Contratistas de ${site.name}`}
      onCancel={onClose}
      footer={<Button onClick={onClose}>Cerrar</Button>}
      width={600}
    >
      <p className="tz-muted tz-assign__intro">
        Los contratistas asignados pueden checar entrada y salida en este sitio desde la app móvil. Es independiente de
        las tareas: asignarles una tarea aquí no los asigna al sitio.
      </p>

      {!site.isActive && (
        <Alert
          type="warning"
          showIcon
          className="tz-assign__alert"
          message="El sitio está inactivo: no aparece en la app hasta que lo actives, aunque tenga contratistas asignados."
        />
      )}

      <div className="tz-assign__add">
        <Select
          showSearch
          allowClear
          optionFilterProp="label"
          placeholder={
            options.length > 0 ? 'Elige un contratista' : 'Todos los contratistas activos ya están asignados'
          }
          options={options}
          value={selected}
          onChange={setSelected}
          loading={contractors.isLoading}
          disabled={options.length === 0}
          className="tz-assign__select"
          notFoundContent="Sin coincidencias"
        />
        <Button
          type="primary"
          icon={<UserAddOutlined />}
          onClick={() => void handleAssign()}
          disabled={!selected}
          loading={assign.isPending}
        >
          Asignar
        </Button>
      </div>

      {assignments.isLoading ? (
        <Skeleton active paragraph={{ rows: 3 }} />
      ) : assignments.isError ? (
        <Alert type="error" showIcon message={errorMessage(assignments.error)} />
      ) : assigned.length === 0 ? (
        <EmptyState
          title="Sin contratistas asignados"
          description="Nadie puede checar asistencia en este sitio todavía."
        />
      ) : (
        <ul className="tz-assign__list">
          {assigned.map((a) => (
            <li key={a.id} className="tz-assign__item">
              <UserAvatar name={a.fullName} size={34} />
              <div className="tz-assign__text">
                <span className="tz-assign__name">
                  {a.fullName}
                  {a.userStatus !== UserStatus.Active && <UserStatusTag status={a.userStatus} />}
                </span>
                <small className="tz-muted">
                  {a.email} · asignado por {a.assignedByName} el {formatDateTime(a.assignedAt)}
                </small>
              </div>
              <Popconfirm
                title="Quitar del sitio"
                description={`${a.fullName} ya no podrá checar en ${site.name}.`}
                okText="Quitar"
                okButtonProps={{ danger: true }}
                cancelText="Volver"
                onConfirm={() => handleRemove(a.userId, a.fullName)}
              >
                <Button
                  size="small"
                  danger
                  type="text"
                  icon={<DeleteOutlined />}
                  loading={removingId === a.userId}
                  aria-label={`Quitar a ${a.fullName} del sitio`}
                />
              </Popconfirm>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
