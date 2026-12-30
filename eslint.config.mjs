// Revisa el codigo de la web: npx eslint web
export default [
  { ignores: ['web/vendor/**'] },
  {
    files: ['web/**/*.js', 'tests/**/*.mjs', 'scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        window: 'readonly', document: 'readonly', location: 'readonly', history: 'readonly', navigator: 'readonly',
        localStorage: 'readonly', sessionStorage: 'readonly', FormData: 'readonly', TextEncoder: 'readonly', ImageData: 'readonly', crypto: 'readonly', fetch: 'readonly', URL: 'readonly', URLSearchParams: 'readonly',
        Blob: 'readonly', File: 'readonly', FileReader: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly',
        setInterval: 'readonly', console: 'readonly', createImageBitmap: 'readonly', structuredClone: 'readonly', queueMicrotask: 'readonly', AbortSignal: 'readonly',
        confirm: 'readonly', process: 'readonly', Buffer: 'readonly', Notification: 'readonly', HashChangeEvent: 'readonly', TextDecoder: 'readonly', Event: 'readonly', atob: 'readonly', performance: 'readonly', alert: 'readonly', Uint8Array: 'readonly',
      },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'none' }],
      'no-dupe-keys': 'error',
      'no-unreachable': 'error',
      'prefer-const': 'warn',
    },
  },
];
