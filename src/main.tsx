import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Defer service-worker registration and background version checks until after initial paint
const scheduleAutoUpdate = () => {
  void import('./utils/autoUpdate.ts').then((mod) => {
    mod.initInstantAutoUpdate();
  });
};

if (typeof window !== 'undefined') {
  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof w.requestIdleCallback === 'function') {
    w.requestIdleCallback(scheduleAutoUpdate, { timeout: 3200 });
  } else {
    window.setTimeout(scheduleAutoUpdate, 2200);
  }
}
