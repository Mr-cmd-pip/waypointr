const browserGlobals = Object.fromEntries([
  'window', 'document', 'navigator', 'location', 'history', 'matchMedia', 'localStorage', 'sessionStorage',
  'HTMLElement', 'HTMLCanvasElement', 'Event', 'URL', 'URLSearchParams', 'Blob', 'File', 'FileReader',
  'fetch', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
].map((name) => [name, 'readonly']));
const nodeGlobals = Object.fromEntries(['process', 'Buffer', 'console', 'URL', 'URLSearchParams', 'setTimeout', 'clearTimeout', 'setImmediate', 'globalThis'].map((name) => [name, 'readonly']));

export default [
  { ignores: ['dist/**', 'node_modules/**', 'playwright-report/**', 'test-results/**', 'public/data/**'] },
  {
    files: ['src/**/*.{js,jsx}', 'scripts/**/*.js', 'tests/**/*.js', '*.config.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...browserGlobals, ...nodeGlobals },
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^(?:[A-Z]|_)' }],
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-constant-condition': 'error',
    },
  },
];
