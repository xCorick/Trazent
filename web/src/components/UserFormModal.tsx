import { Form, Input, Modal, Select } from 'antd';
import { useEffect } from 'react';
import { Role } from '@/types';
import type { CreateUserRequest, User } from '@/types';
import { roleLabel } from '@/utils/format';
import {
  MAX_LENGTH,
  emailRules,
  formatPhone,
  personNameRules,
  phoneDigits,
  phoneRules,
  upperText,
} from '@/utils/validation';

interface UserFormModalProps {
  open: boolean;
  /** Si viene, el formulario edita a ese usuario; si no, crea uno nuevo. */
  user?: User | null;
  loading: boolean;
  onCancel: () => void;
  /** Devuelve true si se guardó, para cerrar y limpiar el formulario. */
  onSubmit: (values: CreateUserRequest) => Promise<boolean>;
}

const roleOptions = [Role.Admin, Role.Supervisor, Role.Contractor].map((role) => ({
  value: role,
  label: roleLabel(role),
}));

/** Alta y edición de usuarios (solo administrador). */
export function UserFormModal({ open, user, loading, onCancel, onSubmit }: UserFormModalProps) {
  const [form] = Form.useForm<CreateUserRequest>();
  const role = Form.useWatch('role', form);
  const isEdit = Boolean(user);

  useEffect(() => {
    if (!open) return;
    if (user) {
      form.setFieldsValue({
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        phoneNumber: formatPhone(user.phoneNumber),
        specialty: user.specialty,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ role: Role.Contractor });
    }
  }, [open, user, form]);

  const handleFinish = async (values: CreateUserRequest) => {
    // El teléfono se guarda como 10 dígitos; el formato «662 123 4567» es solo para verlo.
    const phone = phoneDigits(values.phoneNumber);
    const saved = await onSubmit({
      ...values,
      fullName: upperText(values.fullName) ?? '',
      // El correo no se pasa a mayúsculas: se guarda tal como se escribió.
      email: values.email.trim(),
      phoneNumber: phone === '' ? undefined : phone,
      specialty: values.role === Role.Contractor ? upperText(values.specialty) : undefined,
    });
    if (saved) form.resetFields();
  };

  return (
    <Modal
      open={open}
      title={isEdit ? 'Editar usuario' : 'Nuevo usuario'}
      okText={isEdit ? 'Guardar cambios' : 'Crear usuario'}
      cancelText="Cancelar"
      onOk={() => form.submit()}
      onCancel={onCancel}
      confirmLoading={loading}
      forceRender
      width={560}
    >
      <Form<CreateUserRequest> form={form} layout="vertical" requiredMark="optional" onFinish={handleFinish}>
        <Form.Item name="fullName" label="Nombre completo" rules={personNameRules}>
          <Input
            placeholder="Ej. Carlos Ruiz"
            autoComplete="off"
            maxLength={MAX_LENGTH.fullName}
            className="tz-uppercase"
          />
        </Form.Item>
        <Form.Item
          name="email"
          label="Correo electrónico"
          extra={isEdit ? undefined : 'Con este correo iniciará sesión.'}
          normalize={(value?: string) => value?.replace(/\s/g, '')}
          rules={emailRules}
        >
          <Input type="email" placeholder="nombre@empresa.com" autoComplete="off" maxLength={MAX_LENGTH.email} />
        </Form.Item>
        <div className="tz-form-row">
          <Form.Item name="role" label="Rol" rules={[{ required: true, message: 'Elige el rol.' }]}>
            <Select options={roleOptions} />
          </Form.Item>
          <Form.Item
            name="phoneNumber"
            label="Teléfono"
            normalize={(value?: string) => formatPhone(value)}
            rules={phoneRules}
            validateTrigger="onBlur"
          >
            <Input
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="Opcional · 662 123 4567"
              maxLength={12}
            />
          </Form.Item>
        </div>
        {role === Role.Contractor && (
          <Form.Item
            name="specialty"
            label="Especialidad"
            rules={[{ max: MAX_LENGTH.specialty, message: `Máximo ${MAX_LENGTH.specialty} caracteres.` }]}
          >
            <Input
              placeholder="Ej. Limpieza, seguridad, mantenimiento"
              maxLength={MAX_LENGTH.specialty}
              showCount
              className="tz-uppercase"
            />
          </Form.Item>
        )}
        {!isEdit && (
          <p className="tz-form-note">
            Se generará una contraseña temporal para que el usuario inicie sesión por primera vez.
          </p>
        )}
      </Form>
    </Modal>
  );
}
