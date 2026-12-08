import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { testFirestoreConnection } from './services/firebaseClient.ts';
import { registerNotificationServiceWorker } from './services/notificationService.ts';
import './index.css';

const DECORATIVE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Bungee&family=Creepster&family=Dancing+Script:wght@700&family=Orbitron:wght@700&family=Pirata+One&family=Press+Start+2P&family=Special+Elite&family=UnifrakturCook:wght@700&display=swap';

function scheduleIdleTask(fn: () => void, fallbackDelayMs = 450) {
  if (typeof window === 'undefined') return;
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof ric === 'function') {
    ric(fn, { timeout: fallbackDelayMs + 600 });
  } else {
    window.setTimeout(fn, fallbackDelayMs);
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

scheduleIdleTask(() => {
  if (typeof document !== 'undefined' && !document.querySelector('link[data-astral-deco-fonts]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = DECORATIVE_FONTS_URL;
    link.setAttribute('data-astral-deco-fonts', 'true');
    document.head.appendChild(link);
  }
  void testFirestoreConnection();
  void registerNotificationServiceWorker();
}, 400);
