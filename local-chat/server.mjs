import http from 'node:http';
import { createHash, createPublicKey, randomBytes, randomUUID, verify } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const host = '127.0.0.1:8765';
const origin = 'http://' + host;
const callback = origin + '/auth/callback';
const issuer = 'https://auth.openai.com';
const api = 'https://api.openai.com/v1';
const fresh = () => randomBytes(32).toString('base64url');
const file = new URL('./.local-registration.json', import.meta.url);
const tmp = new URL('./.local-registration.json.tmp', import.meta.url);
const page = readFileSync(new URL('./index.html', import.meta.url));
let registry;
function save() {
  writeFileSync(tmp, JSON.stringify(registry), { mode: 0o600 });
  renameSync(tmp, file);
}
try { registry = JSON.parse(readFileSync(file, 'utf8')); }
catch (e) {
  if (e.code !== 'ENOENT') throw e;
  registry = { host: 'urn:uuid:' + randomUUID(), accounts: {} };
  save();
}
const sessions = new Map();
const scope = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
function cookie(id) {
  return 'chat_session=' + id + '; HttpOnly; SameSite=Lax; Path=/';
}
async function upstream(url, options = {}) {
  const r = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(120000) });
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    const code = body.error?.code || (typeof body.error === 'string' && body.error);
    throw new Error('OpenAI returned HTTP ' + r.status + (code ? ' (' + code + ')' : '') +
      (r.status === 401 ? '. Sign in again.' : '.'));
  }
  return r;
}
async function identity(token, client, nonce) {
  const [head, body, signature, extra] = token.split('.');
  const decode = part => JSON.parse(Buffer.from(part, 'base64url'));
  const header = decode(head);
  if (extra !== undefined || header.alg !== 'RS256' || !header.kid) throw Error('Invalid ID token.');
  const jwks = await (await upstream(issuer + '/.well-known/jwks.json')).json();
  const keys = jwks.keys.filter(k => k.kid === header.kid && k.kty === 'RSA' &&
    (!k.use || k.use === 'sig') && (!k.alg || k.alg === 'RS256'));
  if (keys.length !== 1 || !verify('RSA-SHA256', Buffer.from(head + '.' + body),
    createPublicKey({key: keys[0], format: 'jwk'}), Buffer.from(signature, 'base64url')))
    throw Error('Identity signature check failed.');
  const c = decode(body);
  const now = Date.now() / 1000;
  const audiences = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (c.iss !== issuer || !audiences.includes(client) || (c.azp && c.azp !== client) ||
    (audiences.length > 1 && c.azp !== client) || !Number.isFinite(c.exp) || c.exp <= now ||
    !Number.isFinite(c.iat) || c.iat > now + 60 || (c.nbf && c.nbf > now + 60) ||
    c.nonce !== nonce || typeof c.sub !== 'string' || !c.sub) throw Error('Identity check failed.');
  return c;
}
async function reply(s, message) {
  const headers = { Authorization: 'Bearer ' + s.token };
  if (!s.model) {
    const catalog = await (await upstream(api + '/models', {headers})).json();
    s.model = catalog.models?.find(m => m.visibility === 'list')?.slug;
    if (!s.model) throw Error('This account has no available chat model.');
  }
  const input = [...s.history, {role:'user', content:message}];
  const response = await upstream(api + '/responses', {
    method:'POST', headers:{...headers, 'Content-Type':'application/json'},
    body:JSON.stringify({model:s.model, input, store:false, stream:true})
  });
  // Read complete SSE frames even when network chunks split a UTF-8 character or line.
  let buffer = '', answer = '', complete = false;
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    let split;
    while ((split = /\r?\n\r?\n/.exec(buffer))) {
      const frame = buffer.slice(0, split.index);
      buffer = buffer.slice(split.index + split[0].length);
      const data = frame.split(/\r?\n/).filter(x => x.startsWith('data:'))
        .map(x => x.slice(5).trimStart()).join('\n');
      if (!data || data === '[DONE]') continue;
      const e = JSON.parse(data);
      if (['response.failed','response.incomplete','error'].includes(e.type))
        throw Error('The model could not finish this reply.');
      if (e.type === 'response.output_text.delta' || e.type === 'response.refusal.delta') answer += e.delta;
      if (e.type === 'response.completed') complete = true;
    }
  }
  if (!complete || !answer) throw Error('No complete text reply received.');
  s.history = [...input, {role:'assistant', content:answer}];
  return answer;
}
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  const json = (status, data) => {
    res.writeHead(status, {'Content-Type':'application/json'});
    res.end(JSON.stringify(data));
  };
  const redirect = location => { res.writeHead(303, {Location:location}); res.end(); };
  if (req.headers.host !== host)
    return json(403, {error:'Use the local app address.'});
  if (req.method === 'POST' && req.headers.origin !== origin) {
    // Browsers can suppress Origin on form navigation. Fetch Metadata still
    // distinguishes a form submitted by this page from a cross-site request.
    const source = req.headers.origin;
    if ((source !== undefined && source !== 'null') || req.headers['sec-fetch-site'] !== 'same-origin')
      return json(403, {error:'Open the local chat homepage and submit the form there.'});
  }
  const url = new URL(req.url, origin);
  const path = url.pathname;
  const sid = /(?:^|; )chat_session=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  let s = sessions.get(sid);
  try {
    if (req.method === 'GET' && path === '/') {
      if (!s) {
        const id = fresh();
        sessions.set(id, {});
        res.setHeader('Set-Cookie',cookie(id));
      }
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
      return res.end(page);
    }
    if (!s) return json(401, {error:'Open the local chat page to start.'});
    if (req.method === 'GET' && path === '/state') {
      const error = s.error;
      delete s.error;
      return json(200, {user:s.user, history:s.history, error,
        accounts:Object.entries(registry.accounts).map(([id,a]) => ({id,label:a.label}))});
    }
    if (req.method === 'POST' && path === '/signin') {
      const client = url.searchParams.get('account') || '';
      if (client && !Object.hasOwn(registry.accounts, client)) throw Error('Unknown account.');
      const p = {state:fresh(), nonce:fresh(), verifier:fresh(), client, time:Date.now()};
      s.pending = p;
      const params = new URLSearchParams({client_id:client || 'dynamic_agent_client',
        ext_agent_host_id:registry.host, response_type:'code', redirect_uri:callback, scope,
        resource:api, state:p.state, nonce:p.nonce, code_challenge_method:'S256',
        code_challenge:createHash('sha256').update(p.verifier).digest('base64url')});
      if (!client) params.set('agent_name_hint','Local Chat');
      return redirect(issuer + '/api/accounts/authorize?' + params);
    }
    if (req.method === 'GET' && path === '/auth/callback') {
      const p = s.pending, q = url.searchParams;
      if (!p || q.get('state') !== p.state || Date.now()-p.time > 600000)
        return json(400, {error:'Sign-in expired or mismatched. Return to the local chat and retry.'});
      delete s.pending;
      if (q.has('error')) throw Error('Sign-in was declined. You can try again.');
      const client = q.get('client_id') || p.client;
      if (!client?.startsWith('oaiapp_') || (p.client && p.client !== client) || !q.get('code'))
        throw Error('Incomplete registration. Please sign in again.');
      const tokens = await (await upstream(issuer + '/api/accounts/oauth/token', {method:'POST',
        body:new URLSearchParams({grant_type:'authorization_code', client_id:client,
          code:q.get('code'), code_verifier:p.verifier, redirect_uri:callback, resource:api})})).json();
      const id = await identity(tokens.id_token, client, p.nonce);
      if (registry.accounts[client] && registry.accounts[client].subject !== id.sub)
        throw Error('The returned account differs from the selected account.');
      const label = id.email_verified && id.email || id.name || 'ChatGPT account';
      registry.accounts[client] = {subject:id.sub,label};
      save();
      if (!tokens.access_token || !tokens.scope?.split(' ').includes('chatgpt.tokens.use.direct'))
        throw Error('Sign-in succeeded. Authorize ChatGPT plan usage to enable chat.');
      const next = fresh();
      sessions.delete(sid);
      sessions.set(next, {token:tokens.access_token, user:label, history:[]});
      res.setHeader('Set-Cookie',cookie(next));
      return redirect('/');
    }
    if (req.method === 'POST' && path === '/signout') {
      sessions.delete(sid);
      return redirect('/');
    }
    if (req.method === 'POST' && path === '/chat') {
      if (!s.token) return json(401, {error:'Sign in first.'});
      if (s.busy) return json(409, {error:'Wait for the current reply.'});
      s.busy = true;
      try {
        let body = '';
        req.setEncoding('utf8');
        for await (const part of req) {
          body += part;
          if (body.length > 16000) return json(413,{error:'Message too long.'});
        }
        const message = JSON.parse(body).message;
        if (typeof message !== 'string' || !message.trim()) return json(400,{error:'Enter a message.'});
        return json(200,{answer:await reply(s,message.trim())});
      } finally { s.busy = false; }
    }
    return json(404, {error:'Unknown route.'});
  } catch (e) {
    if (path === '/auth/callback') { s.error = e.message; return redirect('/'); }
    return json(400, {error:e.message});
  }
});
server.listen(8765, '127.0.0.1', () => console.log('Open ' + origin + '   (Ctrl+C to stop)'));
