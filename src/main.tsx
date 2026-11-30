import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline app shell. Relative URL so it works on any static path (e.g. GitHub Pages project sites).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => { /* offline support is best effort */ });
    // A new deploy's worker took over: reload once so the new build shows now, not on the next launch.
    // Never mid-workout (the player marks <html data-player-open>); the next launch picks it up instead.
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded || document.documentElement.hasAttribute('data-player-open')) return;
      reloaded = true;
      window.location.reload();
    });
  });
}
