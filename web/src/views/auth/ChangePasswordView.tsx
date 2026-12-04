import { LockOutlined } from '@ant-design/icons';
import { Alert, App, Button, Card, Form, Input } from 'antd';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Logo } from '@/atoms';
import { useAuth } from '@/context/AuthContext';
import { useCompany } from '@/context/CompanyContext';
import { paths } from '@/routes/paths';
import { errorMessage } from '@/services/apiError';

interface PasswordForm {
  current: string;
  next: string;
  confirm: string;
}

/** Cambio de contraseña. Es obligatorio cuando el usuario entró con una contraseña temporal (D-17, D-25). */
export function ChangePasswordView() {
  const { user, mustChangePassword, changePassword, logout } = useAuth();
  const { code } = useCompany();
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [form] = Form.useForm<PasswordForm>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return <Navigate to={paths.login(code)} replace />;

  const handleFinish = async ({ current, next }: PasswordForm) => {
    setLoading(true);
    setError(null);
    try {
      await changePassword({ current, new: next });
      message.success('Tu contraseña se actualizó.');
      navigate(paths.panel(code), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  return (
    <div className="tz-center-screen">
      <Card className="tz-auth-card">
        <Logo size={38} />
        <h2 className="tz-auth-card__title">{mustChangePassword ? 'Crea tu contraseña' : 'Cambiar contraseña'}</h2>
        <p className="tz-muted">
          {mustChangePassword
            ? 'Entraste con una contraseña temporal. Para continuar, elige una contraseña propia.'
            : 'Escribe tu contraseña actual y la nueva.'}
        </p>
        {error && <Alert type="error" showIcon message={error} className="tz-auth-card__alert" />}
        <Form<PasswordForm> form={form} layout="vertical" requiredMark={false} size="large" onFinish={handleFinish}>
          <Form.Item
            name="current"
            label={mustChangePassword ? 'Contraseña temporal' : 'Contraseña actual'}
            rules={[{ required: true, message: 'Escribe tu contraseña actual.' }]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="current-password" />
          </Form.Item>
          <Form.Item
            name="next"
            label="Contraseña nueva"
            rules={[
              { required: true, message: 'Escribe la contraseña nueva.' },
              { min: 8, message: 'Usa al menos 8 caracteres.' },
            ]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirm"
            label="Confirma la contraseña nueva"
            dependencies={['next']}
            rules={[
              { required: true, message: 'Confirma la contraseña nueva.' },
              ({ getFieldValue }) => ({
                validator: (_, value: string) =>
                  !value || value === getFieldValue('next')
                    ? Promise.resolve()
                    : Promise.reject(new Error('Las contraseñas no coinciden.')),
              }),
            ]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={loading}>
            Guardar contraseña
          </Button>
        </Form>
        <Button
          type="link"
          block
          className="tz-auth-card__secondary"
          onClick={() =>
            mustChangePassword
              ? void logout().then(() => navigate(paths.login(code), { replace: true }))
              : navigate(paths.panel(code))
          }
        >
          {mustChangePassword ? 'Cerrar sesión' : 'Volver al panel'}
        </Button>
      </Card>
    </div>
  );
}
