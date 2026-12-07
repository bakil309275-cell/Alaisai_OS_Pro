const origin = 'http://localhost';

export function localRequest(req, body) {
  const target = req.url || '/';
  if (!target.startsWith('/') || target.startsWith('//')) return null;
  try {
    const url = new URL(target, origin);
    if (url.origin !== origin) return null;
    return new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : body }); // NOSONAR الأصل ثابت ومفحوص أعلاه: لا يصل المضيف من المستخدم
  } catch (_) { return null; }
}
