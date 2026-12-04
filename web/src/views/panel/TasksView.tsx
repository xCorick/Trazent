import { PlusOutlined } from '@ant-design/icons';
import { App, Button, Card, Segmented } from 'antd';
import { useMemo, useState } from 'react';
import { QueuedTasksList, TaskFormModal, TaskTable } from '@/components';
import { useContractors, useSites } from '@/features/catalogs';
import { useOfflineSync } from '@/features/offline';
import { useCreateTask, useTasks } from '@/features/tasks';
import { PageHeader } from '@/molecules';
import { errorMessage } from '@/services/apiError';
import { TaskStatus } from '@/types';
import type { CreateTaskRequest } from '@/types';

type Filter = 'all' | 'pending' | 'progress' | 'done' | 'cancelled';

const filterOptions: { label: string; value: Filter }[] = [
  { label: 'Todas', value: 'all' },
  { label: 'Pendientes', value: 'pending' },
  { label: 'En progreso', value: 'progress' },
  { label: 'Completadas', value: 'done' },
  { label: 'Canceladas', value: 'cancelled' },
];

const statusByFilter: Record<Exclude<Filter, 'all'>, TaskStatus> = {
  pending: TaskStatus.Pending,
  progress: TaskStatus.InProgress,
  done: TaskStatus.Completed,
  cancelled: TaskStatus.Cancelled,
};

export function TasksView() {
  const { message } = App.useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const tasks = useTasks();
  const sites = useSites();
  const contractors = useContractors();
  const createTask = useCreateTask();
  const { sync } = useOfflineSync();

  const visibleTasks = useMemo(() => {
    const all = tasks.data ?? [];
    return filter === 'all' ? all : all.filter((task) => task.status === statusByFilter[filter]);
  }, [tasks.data, filter]);

  const handleCreate = async (request: CreateTaskRequest) => {
    try {
      const summary = {
        assignedToName: contractors.data?.find((c) => c.id === request.assignedToId)?.fullName,
        siteName: sites.data?.find((s) => s.id === request.siteId)?.name,
      };
      const result = await createTask.mutateAsync({ request, summary });
      if (result.queued) {
        message.warning('Sin conexión: la tarea se guardó en este equipo y se enviará al recuperar la conexión.');
      } else {
        message.success(`Tarea asignada a ${result.task.assignedToName}.`);
      }
      setModalOpen(false);
      return true;
    } catch (err) {
      message.error(errorMessage(err));
      return false;
    }
  };

  return (
    <div className="tz-page">
      <PageHeader
        title="Tareas"
        subtitle="Asigna actividades, revisa sus evidencias y marca como completadas las que ya se verificaron."
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
            Asignar tarea
          </Button>
        }
      />

      <QueuedTasksList onSync={() => void sync()} />

      <Card className="tz-card">
        <div className="tz-toolbar">
          <Segmented options={filterOptions} value={filter} onChange={(value) => setFilter(value as Filter)} />
          <span className="tz-muted">{visibleTasks.length} tareas</span>
        </div>
        <TaskTable tasks={visibleTasks} loading={tasks.isLoading} />
      </Card>

      <TaskFormModal
        open={modalOpen}
        sites={sites.data ?? []}
        contractors={contractors.data ?? []}
        loading={createTask.isPending}
        onCancel={() => setModalOpen(false)}
        onSubmit={handleCreate}
      />
    </div>
  );
}
