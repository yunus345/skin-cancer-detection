// Tek giriş noktası: VITE_API_URL tanımlıysa gerçek backend, değilse mock.
// npm run dev: mock. npm run dev:api: gerçek backend (.env.api, Vite /api'yi localhost:8000'e yönlendirir).
// npm run build: gerçek backend (.env.production; FastAPI derlemeyi aynı adresten sunar).

import { httpClient } from './http';
import { mockClient } from './mock';

const base = import.meta.env.VITE_API_URL as string | undefined;

export const api = base ? httpClient(base) : mockClient;
export const usingMock = !base;
export * from './types';
