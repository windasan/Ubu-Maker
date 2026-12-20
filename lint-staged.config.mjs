export default {
  '*.{ts,tsx,mts,js,mjs,cjs}': [
    'prettier --write --ignore-unknown',
    'eslint --fix --no-warn-ignored',
  ],
  '*.{css,yml,yaml}': 'prettier --write --ignore-unknown',
};
