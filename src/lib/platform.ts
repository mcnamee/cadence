export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return !!nav.standalone || !!window.matchMedia?.('(display-mode: standalone)').matches;
}
/** iOS browsers other than Safari (Chrome, Firefox...) where "Add to Home Screen" may not be offered. */
export function isIOSNonSafari(): boolean {
  return isIOS() && /CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
}
export function isAndroid(): boolean {
  return typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent);
}

/** Keep the root font size inside a range that the player layout can handle (UX 10.2). */
export function clampRootFontSize(): void {
  try {
    const root = document.documentElement;
    root.style.fontSize = '';
    const px = parseFloat(getComputedStyle(root).fontSize);
    if (!Number.isFinite(px)) return;
    if (px > 26) root.style.fontSize = '26px';
    else if (px < 14) root.style.fontSize = '14px';
  } catch { /* ignore */ }
}
