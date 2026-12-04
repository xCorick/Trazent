import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { errorMessage } from '@/services/apiError';
import { spacing } from '@/theme/tokens';
import { AppButton, Banner, TextField } from '@/ui';
import { useSession } from '../SessionProvider';

/** La API exige al menos 8 caracteres (AuthServices.ChangePasswordAsync). */
const MIN_LENGTH = 8;

export function ChangePasswordForm() {
  const { changePassword, logout } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!current || !next || !confirm) {
      setError('Llena los tres campos.');
      return;
    }
    if (next.length < MIN_LENGTH) {
      setError(`La nueva contraseña debe tener al menos ${MIN_LENGTH} caracteres.`);
      return;
    }
    if (next !== confirm) {
      setError('La confirmación no coincide con la nueva contraseña.');
      return;
    }
    if (next === current) {
      setError('La nueva contraseña debe ser distinta de la temporal.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      // Al terminar, el layout raíz lleva al usuario a sus pestañas.
      await changePassword({ current, new: next });
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.form}>
      <TextField
        label="Contraseña temporal"
        value={current}
        onChangeText={setCurrent}
        placeholder="La que te dio tu administrador"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="next"
      />
      <TextField
        label="Nueva contraseña"
        value={next}
        onChangeText={setNext}
        placeholder={`Mínimo ${MIN_LENGTH} caracteres`}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
      />
      <TextField
        label="Confirma la nueva contraseña"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Escríbela otra vez"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      {error && (
        <Banner tone="red" icon="warning">
          {error}
        </Banner>
      )}
      <AppButton label="Guardar contraseña" onPress={() => void submit()} loading={submitting} />
      <AppButton label="Cerrar sesión" variant="ghost" onPress={() => void logout()} disabled={submitting} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
});
