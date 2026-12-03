import reactHooks from 'eslint-plugin-react-hooks';
// Flat config tanpa dependency tambahan (jalan juga tanpa @eslint/js).
const browser = Object.fromEntries(
  [
    'window',
    'document',
    'location',
    'navigator',
    'console',
    'setTimeout',
    'clearTimeout',
    'setInterval',
    'clearInterval',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'performance',
    'getComputedStyle',
    'KeyboardEvent',
    'PointerEvent',
    'MouseEvent',
    'Event',
    'CustomEvent',
    'HTMLElement',
    'HTMLButtonElement',
    'HTMLInputElement',
    'Element',
    'Node',
    'MutationObserver',
    'URL',
    'fetch',
    'structuredClone',
    'queueMicrotask',
    'localStorage',
    'sessionStorage',
    'alert',
    'Blob',
    'FileReader',
    'InputEvent',
    'NodeFilter',
  ].map((g) => [g, 'readonly']),
);
const node = Object.fromEntries(
  [
    'process',
    'Buffer',
    'console',
    'setTimeout',
    'clearTimeout',
    'setInterval',
    'clearInterval',
    'URL',
    'structuredClone',
    'fetch',
  ].map((g) => [g, 'readonly']),
);
const rules = {
  'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
  'no-undef': 'error',
  'no-console': 'off',
  'no-var': 'error',
  'prefer-const': 'error',
  eqeqeq: ['error', 'smart'],
  'no-implied-eval': 'error',
  'no-eval': 'error',
  'no-new-func': 'error',
  'no-unreachable': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-fallthrough': 'error',
  'no-self-compare': 'error',
  'no-constant-condition': ['error', { checkLoops: false }],
  'no-async-promise-executor': 'error',
  'no-await-in-loop': 'off',
  curly: ['error', 'multi-line'],
};
// ESLint inti tidak menghitung <Komponen /> sebagai pemakaian variabel; aturan kecil ini menandainya (pengganti
// eslint-plugin-react yang belum mendukung ESLint 10).
const jsxUses = {
  rules: {
    'jsx-uses-vars': {
      meta: { type: 'problem', schema: [] },
      create: (context) => ({
        JSXOpeningElement(node) {
          let n = node.name;
          while (n.type === 'JSXMemberExpression') n = n.object;
          if (n.type === 'JSXIdentifier' && /^[A-Z]/.test(n.name)) context.sourceCode.markVariableAsUsed(n.name, node);
        },
      }),
    },
  },
};
export default [
  // src/dashboard/src/components/ui = komponen shadcn yang disalin apa adanya (diperbarui lewat CLI shadcn).
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      '.runner-profiles/**',
      'src/dashboard/src/components/ui/**',
      'src/dashboard/src/components/CountUp.jsx',
    ],
  },
  {
    files: ['src/dashboard/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...browser, Notification: 'readonly', HTMLElement: 'readonly' },
    },
    plugins: { local: jsxUses, 'react-hooks': reactHooks },
    rules: {
      ...rules,
      'local/jsx-uses-vars': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['src/core/**/*.js', 'src/extension/**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...browser, chrome: 'readonly' } },
    rules,
  },
  {
    files: ['src/runner/**/*.js', 'scripts/**/*.js', 'test/**/*.js', 'sim/**/*.js', '*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...node, ...browser } },
    rules,
  },
];
