import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initAutoUpdate} from './lib/autoUpdate';
import {initPerformanceMode} from './lib/performanceMode';

initPerformanceMode();
initAutoUpdate();

createRoot(document.getElementById('root')!).render(<App />);
