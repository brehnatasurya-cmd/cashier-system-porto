const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'content-type',
  'cookie',
  'origin',
  'referer',
  'user-agent',
  'x-xsrf-token',
];

const FORWARDED_RESPONSE_HEADERS = [
  'cache-control',
  'content-type',
  'expires',
  'pragma',
];

async function readRequestBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export async function proxyToBackend(request, response, fixedPath = null) {
  const backendBase = process.env.BACKEND_URL?.replace(/\/+$/, '');
  if (!backendBase) {
    response.status(503).json({ message: 'BACKEND_URL belum diatur pada Vercel.' });
    return;
  }

  const incomingUrl = new URL(request.url, `https://${request.headers.host || 'localhost'}`);
  const requestPath = fixedPath || incomingUrl.pathname.replace(/^\/api\/?/, '');
  if (!requestPath || requestPath.startsWith('/') || requestPath.includes('..')) {
    response.status(400).json({ message: 'Alamat API tidak valid.' });
    return;
  }

  const target = new URL(`${requestPath}${incomingUrl.search}`, `${backendBase}/`);
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers[name];
    if (typeof value === 'string') headers.set(name, value);
  }

  try {
    const hasBody = !['GET', 'HEAD'].includes(request.method || 'GET');
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await readRequestBody(request) : undefined,
      redirect: 'manual',
    });

    response.status(upstream.status);
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) response.setHeader(name, value);
    }

    const cookies = upstream.headers.getSetCookie?.() || [];
    if (cookies.length) response.setHeader('set-cookie', cookies);

    if (request.method === 'HEAD' || upstream.status === 204) {
      response.end();
      return;
    }

    response.end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    response.status(502).json({ message: 'Backend Laravel tidak dapat dijangkau.' });
  }
}
