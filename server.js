const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

loadEnv(path.join(__dirname, '.env'));
const PORT = Number(process.env.PORT || 3000);
const WIX_API_KEY = process.env.WIX_API_KEY || '';
const WIX_SITE_ID = process.env.WIX_SITE_ID || '';
const DEMO = !(WIX_API_KEY && WIX_SITE_ID);
const publicDir = path.join(__dirname, 'public');

let demoContacts = [
  { id: 'demo-1', revision: 1, info: { name: { first: 'Avery', last: 'Stone' }, emails: { items: [{ email: 'avery@example.com', tag: 'MAIN', primary: true }] }, phones: { items: [{ phone: '+1 555 0101', tag: 'MOBILE', primary: true }] }, company: 'Northwind Studio' } },
  { id: 'demo-2', revision: 1, info: { name: { first: 'Jordan', last: 'Lee' }, emails: { items: [{ email: 'jordan@example.com', tag: 'MAIN', primary: true }] }, phones: { items: [] }, company: 'Juniper Goods' } },
];

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}
async function bodyJson(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  if (raw.length > 1_000_000) throw new Error('Request body too large');
  return raw ? JSON.parse(raw) : {};
}
function cleanText(value, max = 250) { return String(value || '').trim().slice(0, max); }
function validateContact(input) {
  const first = cleanText(input.firstName, 100);
  const last = cleanText(input.lastName, 100);
  const email = cleanText(input.email, 320);
  const phone = cleanText(input.phone, 50);
  const company = cleanText(input.company, 200);
  if (!first && !last && !email && !phone) return { error: 'Add at least a name, email, or phone number.' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' };
  return { info: {
    name: { first, last },
    ...(email ? { emails: { items: [{ email, tag: 'MAIN', primary: true }] } } : {}),
    ...(phone ? { phones: { items: [{ phone, tag: 'MOBILE', primary: true }] } } : {}),
    ...(company ? { company } : {}),
  } };
}
function normalize(contact) {
  const info = contact.info || {};
  return {
    id: contact.id || contact._id,
    revision: contact.revision,
    firstName: info.name?.first || '',
    lastName: info.name?.last || '',
    email: info.emails?.items?.find(x => x.primary)?.email || info.emails?.items?.[0]?.email || '',
    phone: info.phones?.items?.find(x => x.primary)?.phone || info.phones?.items?.[0]?.phone || '',
    company: typeof info.company === 'string' ? info.company : info.company?.name || '',
  };
}
async function wix(pathname, method, payload) {
  const response = await fetch(`https://www.wixapis.com${pathname}`, {
    method,
    headers: { Authorization: WIX_API_KEY, 'wix-site-id': WIX_SITE_ID, 'Content-Type': 'application/json' },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const text = await response.text();
  let result = {};
  try { result = text ? JSON.parse(text) : {}; } catch { result = { message: text }; }
  if (!response.ok) {
    const e = new Error(result.message || result.details?.applicationError?.description || `Wix returned HTTP ${response.status}`);
    e.status = response.status;
    throw e;
  }
  return result;
}
async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/status') return send(res, 200, { mode: DEMO ? 'demo' : 'wix' });
  if (req.method === 'GET' && url.pathname === '/api/contacts') {
    if (DEMO) return send(res, 200, { contacts: demoContacts.map(normalize) });
    const result = await wix('/contacts/v4/contacts/query', 'POST', { query: { paging: { limit: 100 } } });
    return send(res, 200, { contacts: (result.contacts || []).map(normalize) });
  }
  if (req.method === 'POST' && url.pathname === '/api/contacts') {
    const data = validateContact(await bodyJson(req));
    if (data.error) return send(res, 400, { error: data.error });
    if (DEMO) {
      const contact = { id: `demo-${Date.now()}`, revision: 1, info: data.info };
      demoContacts.unshift(contact);
      return send(res, 201, { contact: normalize(contact) });
    }
    const result = await wix('/contacts/v4/contacts', 'POST', { info: data.info, allowDuplicates: false });
    return send(res, 201, { contact: normalize(result.contact || result) });
  }
  const match = url.pathname.match(/^\/api\/contacts\/([^/]+)$/);
  if (match && req.method === 'PATCH') {
    const id = decodeURIComponent(match[1]);
    const data = validateContact(await bodyJson(req));
    if (data.error) return send(res, 400, { error: data.error });
    const revision = Number((await bodyJsonFromHeaderOrCache(req)) || 0);
    if (DEMO) {
      const found = demoContacts.find(c => c.id === id);
      if (!found) return send(res, 404, { error: 'Contact not found.' });
      if (revision && revision !== found.revision) return send(res, 409, { error: 'This contact changed. Reload and try again.' });
      found.info = data.info; found.revision++;
      return send(res, 200, { contact: normalize(found) });
    }
    if (!revision) return send(res, 400, { error: 'A contact revision is required. Reload the dashboard and try again.' });
    const result = await wix(`/contacts/v4/contacts/${encodeURIComponent(id)}`, 'PATCH', { info: data.info, revision, allowDuplicates: false });
    return send(res, 200, { contact: normalize(result.contact || result) });
  }
  if (match && req.method === 'DELETE') {
    const id = decodeURIComponent(match[1]);
    if (DEMO) {
      const oldLength = demoContacts.length;
      demoContacts = demoContacts.filter(c => c.id !== id);
      if (oldLength === demoContacts.length) return send(res, 404, { error: 'Contact not found.' });
      return send(res, 200, { ok: true });
    }
    await wix(`/contacts/v4/contacts/${encodeURIComponent(id)}`, 'DELETE');
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Not found.' });
}
// PATCH revision is sent in a header so the JSON body remains the contact form values.
async function bodyJsonFromHeaderOrCache(req) { return req.headers['x-contact-revision']; }
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    const requested = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const file = path.resolve(publicDir, `.${requested}`);
    if (!file.startsWith(publicDir + path.sep) && file !== path.join(publicDir, 'index.html')) return send(res, 403, 'Forbidden', 'text/plain');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, fs.readFileSync(file), mime[path.extname(file)] || 'application/octet-stream');
  } catch (error) {
    send(res, error.status || 500, { error: error.message || 'Unexpected server error.' });
  }
});
server.listen(PORT, () => console.log(`Wix Contacts Dashboard: http://localhost:${PORT} (${DEMO ? 'demo mode' : 'Wix mode'})`));
