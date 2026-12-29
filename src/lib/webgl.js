/** Return whether this browser can create a WebGL2 context for MapLibre. */
export function hasWebGL2() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    if (!context) return false;
    // Release the probe context so the real map can acquire a context on devices
    // with a small context quota.
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function isWebGLInitializationError(error) {
  const value = error instanceof Error ? `${error.name} ${error.message}` : String(error || '');
  return /GPUInitializationError|WebGL2 is required|webgl2.*(?:required|unavailable|failed)/i.test(value);
}
