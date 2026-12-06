/**
 * Sustituto en memoria de expo-secure-store para las pruebas de integración en Node.
 * En el teléfono, la sesión vive en el Keystore/Keychain; aquí, en un Map.
 */
const items = new Map<string, string>();

export async function getItemAsync(key: string): Promise<string | null> {
  return items.get(key) ?? null;
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  items.set(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  items.delete(key);
}
