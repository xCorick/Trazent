import { CheckCircleOutlined, CloseCircleOutlined, MoreOutlined, UndoOutlined } from '@ant-design/icons';
import { App, Button, Dropdown } from 'antd';
import type { MenuProps } from 'antd';
import { useChangeTaskStatus } from '@/features/tasks';
import { errorMessage } from '@/services/apiError';
import { TaskStatus } from '@/types';
import type { Task } from '@/types';

type Action = 'complete' | 'cancel' | 'reopen';

const isOpen = (task: Task) => task.status === TaskStatus.Pending || task.status === TaskStatus.InProgress;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Acciones del supervisor sobre una tarea: completarla, cancelarla o reabrirla (D-16).
 * Solo se puede completar con al menos una evidencia aprobada: la tarea se verifica con sus fotos.
 */
export function TaskStatusActions({ task }: { task: Task }) {
  const { message, modal } = App.useApp();
  const changeStatus = useChangeTaskStatus();
  const canComplete = task.approvedEvidences > 0;

  const run = async (status: TaskStatus, done: string) => {
    try {
      await changeStatus.mutateAsync({ taskId: task.id, status });
      message.success(done);
    } catch (err) {
      message.error(errorMessage(err));
    }
  };

  const confirm = (action: Action) => {
    if (action === 'complete') {
      const approved = plural(task.approvedEvidences, 'evidencia aprobada', 'evidencias aprobadas');
      const pending =
        task.pendingEvidences > 0
          ? ` Todavía hay ${plural(task.pendingEvidences, 'evidencia', 'evidencias')} sin revisar.`
          : '';
      modal.confirm({
        title: 'Marcar la tarea como completada',
        content: `«${task.title}» tiene ${approved}.${pending} El contratista ya no podrá subir más evidencias.`,
        okText: 'Completar tarea',
        cancelText: 'Volver',
        onOk: () => run(TaskStatus.Completed, 'Tarea completada.'),
      });
    } else if (action === 'cancel') {
      modal.confirm({
        title: 'Cancelar la tarea',
        content: `«${task.title}» dejará de aparecer como pendiente para ${task.assignedToName}. Podrás reabrirla después.`,
        okText: 'Cancelar tarea',
        okButtonProps: { danger: true },
        cancelText: 'Volver',
        onOk: () => run(TaskStatus.Cancelled, 'Tarea cancelada.'),
      });
    } else {
      // Al reabrir vuelve a «en progreso» si ya tenía evidencias, o a «pendiente» si no.
      const status = task.evidenceCount > 0 ? TaskStatus.InProgress : TaskStatus.Pending;
      modal.confirm({
        title: 'Reabrir la tarea',
        content: `«${task.title}» volverá a la lista de pendientes de ${task.assignedToName} y podrá subir más evidencias.`,
        okText: 'Reabrir tarea',
        cancelText: 'Volver',
        onOk: () => run(status, 'Tarea reabierta.'),
      });
    }
  };

  const items: MenuProps['items'] = isOpen(task)
    ? [
        {
          key: 'complete',
          icon: <CheckCircleOutlined />,
          disabled: !canComplete,
          label: canComplete ? (
            'Marcar como completada'
          ) : (
            <span className="tz-menu-item-note">
              Marcar como completada
              <small>Necesita al menos una evidencia aprobada</small>
            </span>
          ),
        },
        { key: 'cancel', icon: <CloseCircleOutlined />, danger: true, label: 'Cancelar tarea' },
      ]
    : [{ key: 'reopen', icon: <UndoOutlined />, label: 'Reabrir tarea' }];

  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      menu={{
        items,
        onClick: ({ key, domEvent }) => {
          domEvent.stopPropagation();
          confirm(key as Action);
        },
      }}
    >
      <Button
        type="text"
        icon={<MoreOutlined />}
        loading={changeStatus.isPending}
        aria-label={`Acciones de la tarea ${task.title}`}
        onClick={(event) => event.stopPropagation()}
      />
    </Dropdown>
  );
}
