import { AimOutlined, GlobalOutlined } from '@ant-design/icons';
import { App, Button, Form, Input, InputNumber, Modal, Slider } from 'antd';
import { useEffect, useState } from 'react';
import type { ClipboardEvent } from 'react';
import type { SaveSiteRequest, Site } from '@/types';
import type { Coordinates } from '@/utils/geo';
import { mapUrl } from '@/utils/geo';
import { MAX_LENGTH, cleanText, requiredText, upperText } from '@/utils/validation';
import { SiteLocationMap } from './SiteLocationMap';

interface SiteFormModalProps {
  open: boolean;
  site?: Site | null;
  loading: boolean;
  onCancel: () => void;
  onSubmit: (values: SaveSiteRequest) => Promise<boolean>;
}

const DEFAULT_SITE: SaveSiteRequest = { name: '', latitude: 29.0729, longitude: -110.9559, radiusMeters: 100 };

/** Acepta coma o punto decimal: «18,8543547» y «18.8543547» son lo mismo. */
const parseCoordinate = (value?: string): number => {
  const text = (value ?? '').trim().replace(/\s/g, '').replace(',', '.');
  // Vacío o solo «-» mientras se escribe: NaN deja el campo editable sin forzar un valor.
  return text === '' ? NaN : Number(text);
};

/**
 * Lee un par «latitud, longitud» pegado desde un mapa. Acepta punto decimal («18.85, -97.10»)
 * y coma decimal («18,85, -97,10» o «18,85 -97,10»).
 */
function parseCoordinatePair(text: string): { latitude: number; longitude: number } | null {
  const clean = text.trim().replace(/^[[(]|[\])]$/g, '');
  const parts = clean.includes('.') ? clean.split(/\s*[,;\s]\s*/) : clean.split(/\s*;\s*|,\s+|\s+/);
  if (parts.length !== 2) return null;
  const [latitude, longitude] = parts.map((part) => Number(part.replace(',', '.')));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

/** Alta y edición de sitios de trabajo con su geocerca (solo administrador). */
export function SiteFormModal({ open, site, loading, onCancel, onSubmit }: SiteFormModalProps) {
  const { message } = App.useApp();
  const [form] = Form.useForm<SaveSiteRequest>();
  const [locating, setLocating] = useState(false);
  const radius = Form.useWatch('radiusMeters', form) ?? DEFAULT_SITE.radiusMeters;
  const latitude = Form.useWatch('latitude', form);
  const longitude = Form.useWatch('longitude', form);
  const isEdit = Boolean(site);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(
      site
        ? {
            name: site.name,
            address: site.address,
            latitude: site.latitude,
            longitude: site.longitude,
            radiusMeters: site.radiusMeters,
          }
        : DEFAULT_SITE,
    );
  }, [open, site, form]);

  const useCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      message.error('Este navegador no permite obtener la ubicación.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        form.setFieldsValue({
          latitude: Number(coords.latitude.toFixed(6)),
          longitude: Number(coords.longitude.toFixed(6)),
        });
        setLocating(false);
      },
      () => {
        message.warning('No se pudo obtener la ubicación. Escribe las coordenadas a mano.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const handleFinish = async (values: SaveSiteRequest) => {
    const saved = await onSubmit({ ...values, name: upperText(values.name) ?? '', address: upperText(values.address) });
    if (saved) form.resetFields();
  };

  const hasCoordinates = typeof latitude === 'number' && typeof longitude === 'number';

  const setCoordinates = (coordinates: Coordinates) => {
    form.setFieldsValue(coordinates);
    void form.validateFields(['latitude', 'longitude']);
  };

  // La dirección encontrada solo se usa si el campo está vacío, para no borrar lo que ya se escribió.
  const fillAddress = (address: string) => {
    if (cleanText(form.getFieldValue('address') as string | undefined)) return;
    form.setFieldsValue({ address: address.slice(0, MAX_LENGTH.address) });
  };

  // Si se pega «latitud, longitud» en cualquiera de los dos campos, se llenan ambos.
  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pair = parseCoordinatePair(event.clipboardData.getData('text'));
    if (!pair) return;
    event.preventDefault();
    form.setFieldsValue({ latitude: Number(pair.latitude.toFixed(6)), longitude: Number(pair.longitude.toFixed(6)) });
    void form.validateFields(['latitude', 'longitude']);
  };

  return (
    <Modal
      open={open}
      title={isEdit ? 'Editar sitio' : 'Nuevo sitio de trabajo'}
      okText={isEdit ? 'Guardar cambios' : 'Crear sitio'}
      cancelText="Cancelar"
      onOk={() => form.submit()}
      onCancel={onCancel}
      confirmLoading={loading}
      forceRender
      width={720}
    >
      <Form<SaveSiteRequest> form={form} layout="vertical" requiredMark="optional" onFinish={handleFinish}>
        <Form.Item
          name="name"
          label="Nombre del sitio"
          rules={[
            ...requiredText('Escribe el nombre del sitio.', MAX_LENGTH.siteName),
            { min: 3, message: 'Escribe al menos 3 caracteres.' },
          ]}
        >
          <Input placeholder="Ej. Obra Centro" maxLength={MAX_LENGTH.siteName} showCount className="tz-uppercase" />
        </Form.Item>
        <Form.Item name="address" label="Dirección">
          <Input placeholder="Opcional, solo informativa" maxLength={MAX_LENGTH.address} className="tz-uppercase" />
        </Form.Item>

        <SiteLocationMap
          latitude={latitude}
          longitude={longitude}
          radiusMeters={radius}
          active={open}
          onChange={setCoordinates}
          onAddressFound={fillAddress}
        />

        <div className="tz-form-row">
          <Form.Item name="latitude" label="Latitud" rules={[{ required: true, message: 'Requerida.' }]}>
            <InputNumber<number>
              min={-90}
              max={90}
              step={0.0001}
              precision={6}
              parser={parseCoordinate}
              onPaste={handlePaste}
              className="tz-full"
            />
          </Form.Item>
          <Form.Item name="longitude" label="Longitud" rules={[{ required: true, message: 'Requerida.' }]}>
            <InputNumber<number>
              min={-180}
              max={180}
              step={0.0001}
              precision={6}
              parser={parseCoordinate}
              onPaste={handlePaste}
              className="tz-full"
            />
          </Form.Item>
        </div>
        <p className="tz-muted tz-geofence-editor__hint">
          Busca la dirección, haz clic en el mapa o arrastra el marcador. También puedes pegar «latitud, longitud» en
          cualquiera de los dos campos.
        </p>
        <div className="tz-geofence-editor__buttons">
          <Button icon={<AimOutlined />} onClick={useCurrentLocation} loading={locating}>
            Usar mi ubicación
          </Button>
          <Button
            icon={<GlobalOutlined />}
            href={hasCoordinates ? mapUrl({ latitude, longitude }) : undefined}
            target="_blank"
            rel="noreferrer"
            disabled={!hasCoordinates}
          >
            Abrir en OpenStreetMap
          </Button>
        </div>
        <Form.Item
          name="radiusMeters"
          label={`Radio de la geocerca: ${radius} m`}
          extra="Una asistencia registrada más lejos del centro se marca como fuera de geocerca."
          rules={[{ required: true, message: 'Requerido.' }]}
        >
          <Slider min={20} max={1000} step={10} marks={{ 20: '20 m', 500: '500 m', 1000: '1 km' }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
