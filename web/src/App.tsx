import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
import esES from 'antd/locale/es_ES';
import { AuthProvider } from '@/context/AuthContext';
import { persistQueryCache } from '@/features/offline';
import { AppRouter } from '@/routes/AppRouter';
import { tokenStorage } from '@/services/tokenStorage';
import { antdTheme } from '@/theme/antdTheme';
import '@/utils/format'; // Configura dayjs en español.

const queryClient = new QueryClient({
  defaultOptions: {
    // gcTime de un día: los datos de pantallas que no están abiertas siguen en la caché para guardarlos
    // y verlos sin conexión (features/offline/queryCache.ts).
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000, gcTime: 24 * 60 * 60 * 1000 },
  },
});

/** Dueño de la copia sin conexión: la empresa y el usuario de la sesión guardada. */
const cacheOwner = () => {
  const stored = tokenStorage.read();
  return stored ? `${stored.companyCode}.${stored.user.id}` : null;
};

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// TanStack Query supone que hay red hasta recibir el evento «offline». Si el panel abre ya sin conexión,
// se le avisa desde el inicio para que pause las peticiones y muestre la copia guardada.
if (typeof navigator !== 'undefined' && !navigator.onLine) onlineManager.setOnline(false);

// Antes del primer render: las pantallas abren con los últimos datos aunque no haya conexión.
persistQueryCache(queryClient, browserStorage(), cacheOwner);

export function App() {
  return (
    <ConfigProvider theme={antdTheme} locale={esES}>
      <AntApp>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <AppRouter />
          </AuthProvider>
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  );
}
