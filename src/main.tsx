import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

try {
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode><App /></React.StrictMode>
  );
  (window as any).__BUCKLY_BOOTED = true;
} catch (e: any) {
  (window as any).__diagPaint && (window as any).__diagPaint('RENDER THROW: ' + (e && e.message));
}
