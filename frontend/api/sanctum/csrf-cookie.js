import { proxyToBackend } from '../../server/backend-proxy.js';

export const config = { api: { bodyParser: false } };

export default function handler(request, response) {
  return proxyToBackend(request, response, 'sanctum/csrf-cookie');
}
