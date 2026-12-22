import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const env = (k: string) => Deno.env.get(k)!;
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
webpush.setVapidDetails('mailto:admin@example.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });
const USER = 'Ndifaa';

function preview(m: string) {
  if (m.startsWith('[img]')) return '📷 Mengirim foto';
  if (m.startsWith('[video]')) return '🎬 Mengirim video';
  if (m.startsWith('[voice]')) return `🎤 Voice note (${m.split('|')[1] ?? '?'} dtk)`;
  return m.slice(0, 300);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const b = await req.json().catch(() => ({}));

  // Daftar / hapus perangkat admin
  if (b.action === 'subscribe') {
    if (!env('ADMIN_PUSH_KEY') || b.key !== env('ADMIN_PUSH_KEY')) return reply({ error: 'Kunci admin salah' }, 403);
    const { error } = await db.from('push_subscriptions').upsert({ endpoint: b.sub.endpoint, sub: b.sub });
    return error ? reply({ error: error.message }, 500) : reply({ ok: true });
  }
  if (b.action === 'unsubscribe') {
    await db.from('push_subscriptions').delete().eq('endpoint', b.endpoint);
    return reply({ ok: true });
  }

  let n: { title: string; body: string; tag: string; ts: number };
  if (b.action === 'online') n = { title: `🟢 ${USER} online`, body: 'Sedang membuka aplikasi', tag: 'status', ts: Date.now() };
  else if (b.action === 'typing') n = { title: `✍️ ${USER} sedang mengetik`, body: 'Di ruang chat', tag: 'status', ts: Date.now() };
  else if (b.action === 'chat') {
    // isi pesan diambil dari database, bukan dari pengirim request
    const { data } = await db.from('chat_messages').select('*').eq('id', b.id).maybeSingle();
    if (!data || data.sender_name !== USER) return reply({ error: 'Pesan tidak ditemukan' }, 404);
    n = { title: `💬 ${USER}`, body: preview(data.message), tag: `chat-${data.id}`, ts: Date.parse(data.created_at) };
  } else return reply({ error: 'Aksi tidak dikenal' }, 400);

  const { data: subs } = await db.from('push_subscriptions').select('*');
  await Promise.all((subs ?? []).map((s) =>
    webpush.sendNotification(s.sub, JSON.stringify(n), { urgency: 'high', TTL: n.tag === 'status' ? 60 : 86400 })
      .catch(async (e) => {
        if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        else console.error(e.statusCode, e.body);
      })
  ));
  return reply({ ok: true, sent: subs?.length ?? 0 });
});
