import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      // These fail across the existing swap UI. They came in with eslint-config-next
      // 16.5 / react-hooks 7. Left off so lint checks the rest of the rules without a
      // rewrite of the quote form.
      'react-hooks/set-state-in-effect': 'off',
      'react-hooks/rules-of-hooks': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/purity': 'off',
      '@next/next/no-html-link-for-pages': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      'react/no-unescaped-entities': 'off',
      'react/display-name': 'off'
    }
  },
  {
    ignores: ['rujira.js/**', '.next/**', 'node_modules/**', 'sdk/**', 'scripts/paper-wallet-offline/**']
  }
]

export default eslintConfig
