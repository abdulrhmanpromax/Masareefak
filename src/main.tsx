import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register offline-first Service Worker safely without throwing in sandboxed previews
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    try {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Non-fatal in sandboxed iframe environments
      });
    } catch {
      // Ignore registration restriction
    }
  });
}

// Quietly request persistent IndexedDB storage so iOS/browsers avoid cache eviction
if (navigator.storage && typeof navigator.storage.persist === 'function') {
  navigator.storage.persist().catch(() => {
    // Non-fatal when browser declines or blocks storage API
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
