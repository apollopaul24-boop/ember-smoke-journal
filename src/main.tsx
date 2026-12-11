import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

// Register Service Worker in production builds with aggressive freshness checks for iOS PWA
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  let reloading = false;
  const hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    // Never interrupt an active live burn session; otherwise seamlessly load the fresh bundle
    try {
      if (window.localStorage.getItem('ember_active_burn_v1')) return;
    } catch {
      // Ignore storage access restrictions
    }
    reloading = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        const checkUpdate = () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        };
        document.addEventListener('visibilitychange', checkUpdate);
        window.addEventListener('pageshow', checkUpdate);
      })
      .catch(() => {
        // Ignore registration failures gracefully in restricted origins
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
