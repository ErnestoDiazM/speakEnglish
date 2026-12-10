import nextVitals from 'eslint-config-next/core-web-vitals';
import { baseConfig } from '../../eslint.config.mjs';

const config = [
  ...baseConfig,
  ...nextVitals,
  {
    // Todo texto externo (modelo, API) se pinta como nodo de texto: la CSP permite scripts en linea.
    rules: { 'react/no-danger': 'error' },
  },
];

export default config;
