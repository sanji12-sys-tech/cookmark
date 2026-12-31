import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { Crash } from './components/Crash';
import { toast } from './lib/toast';
import './styles.css';

// The offline helper (public/sw.js). Not while developing, where it would
// keep showing old code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Offline helper not available:', e));
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data === 'updated') toast('There’s a newer Cookmark', { label: 'Reload', run: () => window.location.reload() }, 15000);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
      <App />
    </Crash>
  </StrictMode>
);
