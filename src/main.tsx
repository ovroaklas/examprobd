import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initInstantAutoUpdate} from './utils/autoUpdate.ts';

initInstantAutoUpdate();

createRoot(document.getElementById('root')!).render(<App />);
