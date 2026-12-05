// Flat ESLint config. Run with: npx eslint .
module.exports = [
  { ignores: ['dist/', 'node_modules/', 'docs/'] },
  {
    files: ['**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'commonjs', globals: { require: 'readonly', module: 'writable', process: 'readonly', console: 'readonly', __dirname: 'readonly', window: 'readonly', document: 'readonly', fetch: 'readonly', self: 'readonly', localStorage: 'readonly', location: 'readonly', URLSearchParams: 'readonly', Option: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly' } },
    rules: { 'no-unused-vars': 'error', 'no-undef': 'error', eqeqeq: ['error', 'smart'], 'no-var': 'off' }
  }
];
