import { BankOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Form, Input } from 'antd';
import { Navigate, useNavigate } from 'react-router-dom';
import { Logo } from '@/atoms';
import { env } from '@/config/env';
import { MOCK_COMPANY_CODE } from '@/mocks/db';
import { paths } from '@/routes/paths';
import { tokenStorage } from '@/services/tokenStorage';
import { COMPANY_CODE_PATTERN, normalizeCompanyCode } from '@/utils/companyCode';

interface CompanyForm {
  code: string;
}

/** Raíz del panel: pide el código de la empresa y lleva a su login (D-23). */
export function CompanyPickerView() {
  const navigate = useNavigate();
  const [form] = Form.useForm<CompanyForm>();
  const stored = tokenStorage.read();

  // Con una sesión guardada no hace falta preguntar: se vuelve al panel de esa empresa.
  if (stored) return <Navigate to={paths.panel(stored.companyCode)} replace />;

  const handleFinish = ({ code }: CompanyForm) => navigate(paths.login(normalizeCompanyCode(code)));

  return (
    <div className="tz-center-screen">
      <Card className="tz-auth-card">
        <Logo size={38} />
        <h2 className="tz-auth-card__title">¿Con qué empresa vas a trabajar?</h2>
        <p className="tz-muted">Escribe el código que te dio tu empresa. Lo verás en la dirección del panel.</p>
        {env.useMocks && (
          <Alert
            type="info"
            showIcon
            className="tz-auth-card__alert"
            message={`Modo simulado: usa el código «${MOCK_COMPANY_CODE}».`}
          />
        )}
        <Form<CompanyForm> form={form} layout="vertical" requiredMark={false} size="large" onFinish={handleFinish}>
          <Form.Item
            name="code"
            label="Código de empresa"
            normalize={(value: string) => normalizeCompanyCode(value ?? '')}
            rules={[
              { required: true, message: 'Escribe el código de tu empresa.' },
              {
                pattern: COMPANY_CODE_PATTERN,
                message: 'Usa solo minúsculas, números y guiones (de 3 a 40 caracteres).',
              },
            ]}
          >
            <Input prefix={<BankOutlined />} placeholder="constructora-a" autoComplete="organization" autoFocus />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>
            Continuar
          </Button>
        </Form>
      </Card>
    </div>
  );
}
