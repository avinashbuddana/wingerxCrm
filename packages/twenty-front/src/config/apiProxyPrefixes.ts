import { ApiPath } from 'twenty-shared/types';

export const API_PROXY_PATHS = [
  ...Object.values(ApiPath),
  'internal/ai/health',
] as const;

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const buildApiProxyMatcher = (
  apiPath: (typeof API_PROXY_PATHS)[number],
) =>
  `^/${escapeRegExp(apiPath)}($|[/?])`;
