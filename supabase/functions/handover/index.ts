// handover: signs a person in on their iPhone's Home Screen with the one-time code that the website put into a cookie while
// they were signed in, in Safari (supabase/migrations/20261227000000_handover.sql, src/sync/handover.ts).
// The code is taken away and exchanged for a link of the kind that is sent by email, which is good for one sign-in; it is not
// sent, the app uses it at once. So the app has a session of its own: with Safari's, one of the two would be signed out as
// soon as the other renews it. Needs no secret but the project's own.
const CORS = {
  'Access-Control-Allow-Origin': 'https://calsandreps.vercel.app',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** One request to this project, with the key only the server has. */
async function ask(path: string, body: object): Promise<unknown> {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const res = await fetch(Deno.env.get('SUPABASE_URL') + path, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json();
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  const code = ((await req.json().catch(() => null)) as { code?: unknown } | null)?.code;
  if (typeof code !== 'string' || !/^[0-9a-f]{64}$/.test(code)) return reply(400, { error: 'input' });
  try {
    const email = await ask('/rest/v1/rpc/handover_take', { p_code: code });
    if (typeof email !== 'string' || !email) return reply(404, { error: 'code' });
    const link = (await ask('/auth/v1/admin/generate_link', { type: 'magiclink', email })) as { hashed_token?: string; properties?: { hashed_token?: string } };
    const token = link.hashed_token ?? link.properties?.hashed_token;
    if (!token) throw new Error('no token');
    return reply(200, { token });
  } catch (e) {
    console.error('handover', String(e).slice(0, 120)); // a path and a number, never the code or the email
    return reply(500, { error: 'server' });
  }
});
