import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { testFirestoreConnection } from './services/firebaseClient.ts';
import { registerNotificationServiceWorker } from './services/notificationService.ts';
import './index.css';

void testFirestoreConnection();
void registerNotificationServiceWorker();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
