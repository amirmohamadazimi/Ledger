import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NativeAuthBridge } from './components/NativeAuthBridge';
import App from './App.tsx';
import './index.css';

// Register service worker for offline caching on Android and Windows
registerSW({ immediate: true });

const isNativeAuthBridge = new URLSearchParams(window.location.search).get('nativeAuth') === '1';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>{isNativeAuthBridge ? <NativeAuthBridge /> : <App />}</ErrorBoundary>,
);
