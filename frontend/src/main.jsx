import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryCache, MutationCache } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import App from './App.jsx';
import { setUnauthorizedHandler } from './lib/api';
import { clearAuthSession } from './lib/auth';
import { disconnectSocket, setSocketUnauthorizedHandler } from './lib/socket';
import './index.css';

const THREE_MINUTES = 1000 * 60 * 3;
const FIVE_MINUTES = 1000 * 60 * 5;

let isRedirecting401 = false;

function handleUnauthorizedError(error) {
  if (error?.status === 401 && !isRedirecting401) {
    isRedirecting401 = true;
    disconnectSocket();
    clearAuthSession();
    queryClient.clear();
    if (window.location.pathname !== '/login') {
      window.location.replace('/login');
    }
    setTimeout(() => {
      isRedirecting401 = false;
    }, 500);
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: THREE_MINUTES,
      gcTime: FIVE_MINUTES,
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
  queryCache: new QueryCache({
    onError: (error) => {
      handleUnauthorizedError(error);
    },
  }),
  mutationCache: new MutationCache({
    onSuccess: (_data, _variables, _context, mutation) => {
      const keys = mutation.meta?.invalidates;
      if (keys?.length) {
        return Promise.all(
          keys.map((key) => queryClient.invalidateQueries({ queryKey: key }))
        );
      }
      return queryClient.invalidateQueries();
    },
    onError: (error) => {
      handleUnauthorizedError(error);
    },
  }),
});

const persister = createSyncStoragePersister({
  storage: window.localStorage,
  key: 'ABSENSI_QR_QUERY_CACHE',
});

setUnauthorizedHandler(handleUnauthorizedError);
setSocketUnauthorizedHandler(handleUnauthorizedError);

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === null || (event.key === 'token' && !event.newValue)) {
      disconnectSocket();
      queryClient.clear();
      if (window.location.pathname !== '/login') {
        window.location.replace('/login');
      }
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: FIVE_MINUTES }}
      onSuccess={() => {
        if (localStorage.getItem('token')) {
          queryClient.invalidateQueries();
        }
      }}
    >
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </PersistQueryClientProvider>
  </React.StrictMode>
);
