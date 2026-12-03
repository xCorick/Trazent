import { CloudUploadOutlined, DeleteOutlined, RedoOutlined } from '@ant-design/icons';
import { Alert, App, Button } from 'antd';
import { taskOutbox, useOnlineStatus, useQueuedTasks } from '@/features/offline';
import type { QueuedTask } from '@/features/offline';
import { formatDateTime } from '@/utils/format';

/** Tareas creadas sin conexión que todavía no llegan a la API, con las rechazadas para reintentar o descartar. */
export function QueuedTasksList({ onSync }: { onSync: () => void }) {
  const { modal } = App.useApp();
  const online = useOnlineStatus();
  const queued = useQueuedTasks();
  if (queued.length === 0) return null;

  const waiting = queued.filter((item) => !item.lastError).length;

  const discard = (item: QueuedTask) =>
    modal.confirm({
      title: 'Descartar la tarea',
      content: `«${item.request.title}» se borrará de este equipo y no se enviará.`,
      okText: 'Descartar',
      okButtonProps: { danger: true },
      cancelText: 'Volver',
      onOk: () => taskOutbox.remove(item.id),
    });

  return (
    <Alert
      type={online ? 'info' : 'warning'}
      showIcon
      icon={<CloudUploadOutlined />}
      className="tz-queued"
      message={
        waiting > 0
          ? `${waiting} tarea${waiting === 1 ? '' : 's'} sin enviar · ${
              online ? 'se están enviando' : 'se enviarán al recuperar la conexión'
            }`
          : 'Tareas que la API rechazó'
      }
      description={
        <ul className="tz-queued__list">
          {queued.map((item) => (
            <li key={item.id} className="tz-queued__item">
              <div className="tz-queued__text">
                <strong>{item.request.title}</strong>
                <span className="tz-muted">
                  {[item.summary.assignedToName, item.summary.siteName].filter(Boolean).join(' · ')}
                  {' · '}guardada {formatDateTime(item.createdAt)}
                </span>
                {item.lastError && <span className="tz-queued__error">Rechazada: {item.lastError}</span>}
              </div>
              {item.lastError && (
                <span className="tz-queued__actions">
                  <Button
                    size="small"
                    icon={<RedoOutlined />}
                    disabled={!online}
                    onClick={() => {
                      taskOutbox.retry(item.id);
                      onSync();
                    }}
                  >
                    Reintentar
                  </Button>
                  <Button size="small" danger icon={<DeleteOutlined />} onClick={() => discard(item)}>
                    Descartar
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      }
    />
  );
}
