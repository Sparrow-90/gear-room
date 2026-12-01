/**
 * Whether the 3D scene can run. `?nowebgl` in the query string forces the list-only fallback.
 * Any failure while probing (no canvas support, blocked context) counts as "no WebGL".
 */
export function hasWebGL(search: string = typeof location === 'undefined' ? '' : location.search): boolean {
  if (search.includes('nowebgl')) return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return false;
    // Browsers cap live WebGL contexts; free the probe instead of waiting for GC.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
