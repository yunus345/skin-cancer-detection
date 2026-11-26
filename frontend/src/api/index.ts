// Tek giriş noktası: VITE_API_URL tanımlıysa gerçek backend, değilse mock.
// Gerçek API'ye geçmek için frontend/.env.local içine VITE_API_URL=http://localhost:8000 yazmak yeterli.

import { httpClient } from './http';
import { mockClient } from './mock';

const base = import.meta.env.VITE_API_URL as string | undefined;

export const api = base ? httpClient(base) : mockClient;
export const usingMock = !base;
export * from './types';
