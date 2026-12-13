// Netlify Function: Server-side proxy for invest.coderli.com article view counts -> coderli-api
// Reads API_TOKEN / CODERLI_API_TOKEN strictly from Netlify environment variables (never exposed in client JS).

exports.handler = async function (event) {
  const method = (event.httpMethod || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return { statusCode: 204, body: '' };
  }
  if (method !== 'GET' && method !== 'POST') {
    return {
      statusCode: 405,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Method Not Allowed' }),
    };
  }

  let rawSlug = (event.queryStringParameters && event.queryStringParameters.slug) || '';
  if (!rawSlug && event.path) {
    rawSlug = event.path.replace(/^.*\/views\//, '');
  }
  rawSlug = rawSlug.replace(/^\/+|\/+$/g, '').trim();

  if (!rawSlug || !/^[a-zA-Z0-9._-]{1,120}$/.test(rawSlug)) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Invalid slug' }),
    };
  }

  // Namespace invest.coderli.com slugs so they never collide with www.coderli.com slugs
  const slug = rawSlug.startsWith('invest-') ? rawSlug : `invest-${rawSlug}`;
  const apiBase = (process.env.API_BASE_URL || 'https://api.coderli.com').replace(/\/$/, '');
  const token = (
    process.env.API_TOKEN ||
    process.env.CODERLI_API_TOKEN ||
    process.env.NEXT_PUBLIC_API_TOKEN ||
    ''
  ).trim();

  if (!token) {
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({ slug, views: null, configured: false }),
    };
  }

  const headers = {
    'x-api-token': token,
    'Origin': 'https://invest.coderli.com',
  };
  if (event.headers && event.headers.cookie) {
    headers['Cookie'] = event.headers.cookie;
  }
  if (event.headers && event.headers['x-forwarded-for']) {
    headers['X-Forwarded-For'] = event.headers['x-forwarded-for'];
  }
  if (event.headers && event.headers['user-agent']) {
    headers['User-Agent'] = event.headers['user-agent'];
  }

  try {
    const upstream = await fetch(`${apiBase}/api/views/${encodeURIComponent(slug)}`, {
      method,
      headers,
    });
    const text = await upstream.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch (_) {
      data = {};
    }

    const respHeaders = {
      'Content-Type': 'application/json',
      'Cache-Control': method === 'GET' ? 'public, max-age=30' : 'no-store',
    };
    const setCookie = upstream.headers.get('set-cookie');
    if (setCookie) {
      // Rewrite upstream Domain if present so the browser stores the 2h anti-refresh cookie on invest.coderli.com
      respHeaders['Set-Cookie'] = setCookie.replace(/;\s*Domain=[^;]+/gi, '');
    }

    if (!upstream.ok) {
      return {
        statusCode: 200,
        headers: respHeaders,
        body: JSON.stringify({ slug, views: null, upstream_status: upstream.status }),
      };
    }

    return {
      statusCode: 200,
      headers: respHeaders,
      body: JSON.stringify({
        slug,
        views: typeof data.views === 'number' ? data.views : null,
      }),
    };
  } catch (err) {
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({ slug, views: null, error: 'upstream_unreachable' }),
    };
  }
};
