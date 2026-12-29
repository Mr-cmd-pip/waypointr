import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasWebGL2, isWebGLInitializationError } from './webgl.js';

afterEach(() => vi.unstubAllGlobals());

describe('WebGL map capability handling', () => {
  it('returns false when WebGL2 is unavailable', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    expect(hasWebGL2()).toBe(false);
  });

  it('releases a successful probe context', () => {
    const loseContext = vi.fn();
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ getExtension: () => ({ loseContext }) }) }) });
    expect(hasWebGL2()).toBe(true);
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it('contains browser capability probe exceptions', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => { throw new Error('blocked'); } }) });
    expect(hasWebGL2()).toBe(false);
  });

  it('recognizes MapLibre GPU initialization failures', () => {
    expect(isWebGLInitializationError(Object.assign(new Error('WebGL2 is required to display this map.'), { name: 'GPUInitializationError' }))).toBe(true);
    expect(isWebGLInitializationError(new Error('network unavailable'))).toBe(false);
  });
});
