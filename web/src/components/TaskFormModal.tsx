import { DatePicker, Form, Input, Modal, Select } from 'antd';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import type { CreateTaskRequest, Site, User } from '@/types';
import { MAX_LENGTH, requiredText, upperMultiline, upperText } from '@/utils/validation';

interface TaskFormValues {
  title: string;
  description?: string;
  siteId: string;
  assignedToId: string;
  dueAt?: Dayjs;
}

interface TaskFormModalProps {
  open: boolean;
  sites: Site[];
  contractors: User[];
  loading: boolean;
  onCancel: () => void;
  /** Devuelve true si la tarea se creó, para limpiar el formulario. */
  onSubmit: (request: CreateTaskRequest) => Promise<boolean>;
}

/** Formulario para asignar una tarea a un contratista. */
export function TaskFormModal({ open, sites, contractors, loading, onCancel, onSubmit }: TaskFormModalProps) {
  const [form] = Form.useForm<TaskFormValues>();

  const handleFinish = async (values: TaskFormValues) => {
    const created = await onSubmit({
      title: upperText(values.title) ?? '',
      description: upperMultiline(values.description),
      siteId: values.siteId,
      assignedToId: values.assignedToId,
      dueAt: values.dueAt?.toISOString(),
    });
    if (created) form.resetFields();
  };

  return (
    <Modal
      open={open}
      title="Asignar tarea"
      okText="Asignar tarea"
      cancelText="Cancelar"
      onOk={() => form.submit()}
      onCancel={onCancel}
      confirmLoading={loading}
      destroyOnClose
      width={560}
    >
      <Form<TaskFormValues>
        form={form}
        layout="vertical"
        requiredMark="optional"
        onFinish={handleFinish}
        preserve={false}
      >
        <Form.Item
          name="title"
          label="Título"
          rules={[
            ...requiredText('Escribe el título de la tarea.', MAX_LENGTH.taskTitle),
            { min: 3, message: 'Escribe al menos 3 caracteres.' },
          ]}
        >
          <Input
            placeholder="Ej. Limpieza del área B"
            maxLength={MAX_LENGTH.taskTitle}
            showCount
            className="tz-uppercase"
          />
        </Form.Item>
        <Form.Item name="description" label="Instrucciones">
          <Input.TextArea
            rows={3}
            placeholder="Qué debe hacer y qué debe mostrar la foto de evidencia"
            maxLength={MAX_LENGTH.taskDescription}
            showCount
            className="tz-uppercase"
          />
        </Form.Item>
        <div className="tz-form-row">
          <Form.Item
            name="assignedToId"
            label="Contratista"
            rules={[{ required: true, message: 'Elige un contratista.' }]}
          >
            <Select
              placeholder="Selecciona"
              showSearch
              optionFilterProp="label"
              options={contractors.map((c) => ({
                value: c.id,
                label: c.specialty ? `${c.fullName} · ${c.specialty}` : c.fullName,
              }))}
            />
          </Form.Item>
          <Form.Item name="siteId" label="Sitio" rules={[{ required: true, message: 'Elige el sitio.' }]}>
            <Select placeholder="Selecciona" options={sites.map((s) => ({ value: s.id, label: s.name }))} />
          </Form.Item>
        </div>
        <Form.Item
          name="dueAt"
          label="Fecha límite"
          rules={[
            {
              validator: (_, value?: Dayjs) =>
                !value || value.isAfter(dayjs())
                  ? Promise.resolve()
                  : Promise.reject(new Error('La fecha límite debe ser posterior a este momento.')),
            },
          ]}
        >
          <DatePicker
            showTime={{ format: 'HH:mm', minuteStep: 15 }}
            format="DD/MM/YYYY HH:mm"
            style={{ width: '100%' }}
            disabledDate={(date) => date.isBefore(dayjs(), 'day')}
            placeholder="Opcional"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
