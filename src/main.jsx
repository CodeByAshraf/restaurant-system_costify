/**
 * main.jsx — Step 4: Import globals.css instead of string injection
 *
 * WHY HERE (not in App.jsx or AppPage):
 * CSS imported at the entry point is processed once by Vite, bundled
 * into a separate .css file, and served with proper caching headers.
 *
 * The old pattern `<style>{stylesString}</style>` inside a React component:
 * - Re-injected the full 836-line string on every re-render
 * - Bypassed browser caching (no cache headers for inline styles)
 * - Broke DevTools source mapping (styles showed as <style> blob)
 * - Prevented Vite from applying PostCSS / autoprefixer
 *
 * Importing here fixes all four issues with zero changes to modules.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import './styles/globals.css';   // ← replaces <style>{stylesString}</style>

import App from './App.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
