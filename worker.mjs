import { buildWorld } from './world-build.mjs';

const json = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store' }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/build') return buildWorld(request, env);
    if (url.pathname !== '/api/chat') return json({error:'Unknown route.'}, 404);
    if (request.method !== 'POST') return json({error:'Use POST.'}, 405);
    if (request.headers.get('Origin') !== url.origin) return json({error:'Open the chat page first.'}, 403);
    if (!env.OPENAI_API_KEY) return json({error:'Chat is awaiting its API key.'}, 503);
    if (!request.headers.get('Content-Type')?.startsWith('application/json'))
      return json({error:'Expected JSON.'}, 415);
    if (!request.body) return json({error:'Enter a message.'}, 400);
    const chunks = [];
    let bytes = 0;
    for await (const chunk of request.body) {
      bytes += chunk.byteLength;
      if (bytes > 48000) return json({error:'Conversation too long.'}, 413);
      chunks.push(chunk);
    }
    let input;
    try { input = (await new Response(new Blob(chunks)).json()).messages; }
    catch { return json({error:'Invalid message.'}, 400); }
    if (!Array.isArray(input) || !input.length || input.length > 9 || input.length % 2 !== 1 ||
        input.some((m,i) => m?.role !== (i % 2 ? 'assistant' : 'user') ||
          typeof m.content !== 'string' || !m.content.trim() || m.content.length > 4000))
      return json({error:'Enter a message of up to 4,000 characters.'}, 400);
    try {
      const limit = await env.CHAT_LIMIT.limit({key:request.headers.get('CF-Connecting-IP') || 'shared'});
      if (!limit.success) return json({error:'Too many messages. Try again in a minute.'}, 429);
      const response = await fetch('https://api.openai.com/v1/responses', {
        method:'POST', headers:{Authorization:'Bearer ' + env.OPENAI_API_KEY, 'Content-Type':'application/json'},
        body:JSON.stringify({model:'gpt-4.1-mini',store:false,max_output_tokens:400,
          input:input.map(({role,content}) => ({role,content}))}),
        signal:AbortSignal.timeout(45000)
      });
      if (!response.ok) return json({error:'Chat provider returned HTTP ' + response.status + '.'}, 502);
      const result = await response.json();
      const answer = (result.output || []).flatMap(item => item.content || [])
        .map(part => part.text || part.refusal || '').join('').trim();
      return answer ? json({answer}) : json({error:'The model returned no text.'}, 502);
    } catch { return json({error:'Chat is temporarily unavailable. Try again shortly.'}, 503); }
  }
};
