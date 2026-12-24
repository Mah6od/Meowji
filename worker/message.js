// Cloudflare Worker: turns the classifier's three scores into one sentence from the cat.
// It holds the ArvanCloud key, accepts nothing but three numbers and returns nothing but the sentence.
const NEEDS = ['isolation', 'food', 'brushing'];
const TIMEOUT_MS = 8000;
const PROMPT = `You are Meowji, a cute cat talking to your favorite human.
You receive three probabilities representing possible needs: isolation, food and brushing.
Generate exactly ONE short, natural sentence in first person, as if you are the cat speaking directly to its owner.
Rules:
- Consider all three probabilities, not just the highest one.
- Let higher probabilities influence the message more strongly.
- Combine needs naturally when appropriate.
- Never mention percentages, probabilities, scores, or classification labels.
- Never claim certainty about the cat's actual emotions or intentions.
- Be playful, warm, and natural.
- Do not explain your reasoning.
- Do not produce multiple sentences.
- Do not use markdown or quotation marks around the message.
Example input:
Isolation: 46%
Food: 41%
Brushing: 13%
Example output:
I'm feeling a bit lonely and hungry, but my favorite human hasn't even tried to brush my fur yet!`;

function readScores(body) {
  if (!body || typeof body !== 'object' || Object.keys(body).length !== NEEDS.length) return null;
  const values = NEEDS.map(need => body[need]);
  if (!values.every(v => typeof v === 'number' && v >= 0 && v <= 1)) return null;
  return Math.abs(values.reduce((a, b) => a + b) - 1) <= 0.02 ? values : null;
}
// The model's text is untrusted: keep one plain, short sentence or nothing.
export function cleanMessage(text) {
  if (typeof text !== 'string') return null;
  const plain = text.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim()
    .replace(/^["“'‘]+|["”'’]+$/g, '').trim();
  // A short interjection such as "Meow!" doesn't count as the sentence.
  const sentences = plain.match(/[^.!?]+(?:[.!?]+|$)/g)?.map(s => s.trim()) ?? [];
  const sentence = sentences.length > 1 && sentences[0].split(' ').length < 3
    ? `${sentences[0]} ${sentences[1]}` : sentences[0];
  if (!sentence || sentence.length > 220 || /<|%|probabilit|classif/i.test(sentence)) return null;
  return sentence;
}
async function generate(values, env, fetcher) {
  const key = env.ARVAN_API_KEY.trim();
  const response = await fetcher(`${env.ARVAN_BASE_URL}/chat/completions`, {
    method: 'POST',
    // ArvanCloud keys use the "apikey" scheme. A secret that names its own scheme is used as is.
    headers: { authorization: /^(apikey|bearer) /i.test(key) ? key : `apikey ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.ARVAN_MODEL,
      messages: [
        { role: 'system', content: PROMPT },
        { role: 'user', content: NEEDS.map((need, i) => `${need[0].toUpperCase()}${need.slice(1)}: ${Math.round(values[i] * 100)}%`).join('\n') }
      ],
      max_tokens: 256,
      temperature: 0.8,
      chat_template_kwargs: { enable_thinking: false }
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`upstream ${response.status}`);
  const choice = (await response.json())?.choices?.[0];
  const message = choice?.finish_reason === 'length' ? null : cleanMessage(choice?.message?.content);
  if (!message) throw new Error('unusable reply');
  return message;
}

export default {
  async fetch(request, env, ctx, fetcher = (...args) => fetch(...args)) {
    const origin = request.headers.get('origin');
    const allowed = (env.ALLOWED_ORIGIN ?? '').split(',').map(o => o.trim()).filter(Boolean);
    const cors = allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
    const reply = (status, body) => new Response(body ? JSON.stringify(body) : null,
      { status, headers: { ...cors, ...(body && { 'content-type': 'application/json' }), 'cache-control': 'no-store' } });

    if (new URL(request.url).pathname !== '/message') return reply(404, { error: 'not_found' });
    if (!allowed.includes(origin)) return reply(403, { error: 'forbidden' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' } });
    if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' });
    // Origin checks don't stop scripts, so also limit each address.
    if (env.LIMITER && !(await env.LIMITER.limit({ key: request.headers.get('cf-connecting-ip') ?? 'unknown' })).success)
      return reply(429, { error: 'rate_limit' });
    let values = null;
    try {
      const text = await request.text();
      if (text.length <= 500) values = readScores(JSON.parse(text));
    } catch { /* not JSON */ }
    if (!values) return reply(400, { error: 'bad_request' });
    if (!env.ARVAN_API_KEY) return reply(500, { error: 'not_configured' });
    try {
      return reply(200, { message: await generate(values, env, fetcher) });
    } catch (error) {
      // The reason goes to the Worker log only; it never contains the key.
      console.error(error.name, error.message);
      return reply(error.name === 'TimeoutError' ? 504 : 502, { error: 'unavailable' });
    }
  }
};
