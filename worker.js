const STATS_TOKEN = 'f7849556e39b03c0a33305193c16e8df';

const BOT_NAMES = ['Дед Мороз', 'Снегурочка', 'Снеговик', 'Олень Рудольф', 'Эльф Тим'];
const BOT_PHOTOS = [
  'https://picsum.photos/seed/snow/400/300',
  'https://picsum.photos/seed/christmastree/400/300',
  'https://picsum.photos/seed/gifts/400/300',
  'https://picsum.photos/seed/santa/400/300',
  'https://picsum.photos/seed/fireworks/400/300',
  'https://picsum.photos/seed/winter/400/300',
];

const BOT_PHRASES = [
  'С Новым годом! Пусть этот год принесёт счастье и удачу.',
  'Когда-то Дед Мороз заблудился в лесу, но снегирь указал путь. Так и мы найдём свой путь в новом году.',
  'Снег падает, а вместе с ним — новые надежды. С праздником!',
  'История о том, как Снегурочка подарила ребёнку варежки, и тот весь год был счастлив.',
  'Пусть в вашем доме будет тепло, как у печки, и весело, как на ёлке.',
  'Новый год — это не просто дата, это шанс начать заново.',
  'В новогоднюю ночь загадывайте желания смелее: чудеса случаются.',
  'Олень Рудольф рассказывает: самое важное — светить другим.',
  'Эльф Тим говорит: подарок ценен не ценой, а вниманием.',
  'Снеговик тает, но память о празднике остаётся.',
  'Пусть каждый день нового года будет как подарок под ёлкой.',
  'История: однажды в Катаве выпал снег в июле, и все решили, что это знак чуда.',
  'Дед Мороз обещает: в новом году будет больше радости.',
  'С Новым годом, друзья! Здоровья, мира и добра.',
  'Новогодняя ночь коротка, но воспоминания долгие.',
  'Пусть сбудутся мечты, даже самые смелые.',
  'Снегурочка желает всем тепла и улыбок.',
  'В новый год — с новыми силами и хорошим настроением.',
  'История о ёлке, которая хотела быть самой красивой, и стала ею благодаря детям.',
  'Пусть звёзды на небе светят так же ярко, как огоньки на ёлке.',
];

async function maybeBotMessage(env) {
  try {
    const placeholders = BOT_NAMES.map(() => '?').join(',');
    const last = await env.DB.prepare(
      `SELECT created_at FROM messages WHERE name IN (${placeholders}) ORDER BY id DESC LIMIT 1`
    )
      .bind(...BOT_NAMES)
      .first();
    const now = Date.now();
    const lastTime = last ? new Date(last.created_at).getTime() : 0;
    if (!last || now - lastTime > 120000) {
      const bot = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
      const text = BOT_PHRASES[Math.floor(Math.random() * BOT_PHRASES.length)];
      const photo = Math.random() < 0.45 ? BOT_PHOTOS[Math.floor(Math.random() * BOT_PHOTOS.length)] : null;
      const attachment = photo ? { url: photo, name: 'новогоднее фото.jpg', type: 'image/jpeg' } : null;
      const created = new Date().toISOString();
      await env.DB.prepare(
        'INSERT INTO messages (name, text, created_at, attachment) VALUES (?, ?, ?, ?)'
      )
        .bind(bot, text, created, attachment ? JSON.stringify(attachment) : null)
        .run();
      await env.DB.prepare(
        'DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY id DESC LIMIT 100)'
      ).run();
    }
  } catch {
    // ignore
  }
}

async function hashIp(ip) {
  const data = new TextEncoder().encode(ip + '|' + STATS_TOKEN);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === '/api/counter') {
      try {
        await env.DB.prepare(
          'CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL)'
        ).run();
        await env.DB.prepare(
          'CREATE TABLE IF NOT EXISTS daily (day TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0, unique_count INTEGER NOT NULL DEFAULT 0)'
        ).run();
        await env.DB.prepare(
          'CREATE TABLE IF NOT EXISTS seen (day TEXT NOT NULL, ip_hash TEXT NOT NULL, PRIMARY KEY (day, ip_hash))'
        ).run();
        await env.DB.prepare(
          'CREATE TABLE IF NOT EXISTS ip_visits (ip_hash TEXT PRIMARY KEY, visits INTEGER NOT NULL DEFAULT 0, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, country TEXT, city TEXT)'
        ).run();

        await env.DB.prepare(
          'INSERT INTO counters (name, value) VALUES (?, 1) ON CONFLICT(name) DO UPDATE SET value = value + 1'
        )
          .bind('visits')
          .run();

        const day = new Date().toISOString().slice(0, 10);
        await env.DB.prepare(
          'INSERT INTO daily (day, count, unique_count) VALUES (?, 1, 0) ON CONFLICT(day) DO UPDATE SET count = count + 1'
        )
          .bind(day)
          .run();

        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const ipHash = await hashIp(ip);
        const nowIso = new Date().toISOString();
        const country = request.cf?.country || '';
        const city = request.cf?.city || '';
        await env.DB.prepare(
          "INSERT OR IGNORE INTO ip_visits (ip_hash, visits, first_seen, last_seen, country, city) SELECT ip_hash, COUNT(*), MIN(day), MAX(day), '', '' FROM seen GROUP BY ip_hash"
        ).run();
        await env.DB.prepare(
          'INSERT INTO ip_visits (ip_hash, visits, first_seen, last_seen, country, city) VALUES (?, 1, ?, ?, ?, ?) ON CONFLICT(ip_hash) DO UPDATE SET visits = visits + 1, last_seen = excluded.last_seen, country = excluded.country, city = excluded.city'
        )
          .bind(ipHash, nowIso, nowIso, country, city)
          .run();
        const insert = await env.DB.prepare(
          'INSERT OR IGNORE INTO seen (day, ip_hash) VALUES (?, ?)'
        )
          .bind(day, ipHash)
          .run();
        if (insert?.meta?.changes > 0) {
          await env.DB.prepare(
            'UPDATE daily SET unique_count = unique_count + 1 WHERE day = ?'
          )
            .bind(day)
            .run();
        }

        return new Response(JSON.stringify({ ok: true }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      } catch (err) {
        return new Response(JSON.stringify({ count: null, error: String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }
    }

    if (url.pathname === '/api/stats') {
      const key = url.searchParams.get('key');
      if (key !== STATS_TOKEN) {
        return new Response(JSON.stringify({ error: 'forbidden' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }
      try {
        await env.DB.prepare(
          'CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL)'
        ).run();
        await env.DB.prepare(
          'CREATE TABLE IF NOT EXISTS daily (day TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0, unique_count INTEGER NOT NULL DEFAULT 0)'
        ).run();

        const totalRow = await env.DB.prepare('SELECT value FROM counters WHERE name = ?')
          .bind('visits')
          .first();
        const today = new Date().toISOString().slice(0, 10);
        const todayRow = await env.DB.prepare(
          'SELECT count, unique_count FROM daily WHERE day = ?'
        )
          .bind(today)
          .first();
        const dailyResult = await env.DB.prepare(
          'SELECT day, count, unique_count FROM daily ORDER BY day DESC LIMIT 30'
        ).all();
        const daily = (dailyResult?.results || []).slice().reverse();

        await env.DB.prepare(
          'CREATE TABLE IF NOT EXISTS ip_visits (ip_hash TEXT PRIMARY KEY, visits INTEGER NOT NULL DEFAULT 0, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, country TEXT, city TEXT)'
        ).run();
        const ipsResult = await env.DB.prepare(
          'SELECT ip_hash, visits, first_seen, last_seen, country, city FROM ip_visits ORDER BY visits DESC, last_seen DESC LIMIT 100'
        ).all();
        const ips = (ipsResult?.results || []).map((r) => ({
          ip: r.ip_hash,
          visits: r.visits,
          firstSeen: r.first_seen,
          lastSeen: r.last_seen,
          country: r.country || '',
          city: r.city || '',
        }));
        const ipCountRow = await env.DB.prepare('SELECT COUNT(*) AS n FROM ip_visits').first();

        return new Response(
          JSON.stringify({
            total: totalRow?.value ?? 0,
            today: todayRow?.count ?? 0,
            todayUnique: todayRow?.unique_count ?? 0,
            ipCount: ipCountRow?.n ?? 0,
            ips,
            daily,
          }),
          { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS } }
        );
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }
    }

    if (url.pathname === '/api/notes') {
      await env.DB.prepare(
        'CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, content TEXT NOT NULL DEFAULT \'\', updated_at TEXT NOT NULL)'
      ).run();

      if (request.method === 'GET') {
        const row = await env.DB.prepare('SELECT content FROM notes WHERE id = 1').first();
        return new Response(JSON.stringify({ content: row?.content ?? '' }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }

      if (request.method === 'POST') {
        let body = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }
        const content = String(body?.content ?? '').slice(0, 10000);
        const now = new Date().toISOString();
        await env.DB.prepare(
          'INSERT INTO notes (id, content, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET content = ?, updated_at = ?'
        )
          .bind(content, now, content, now)
          .run();
        return new Response(JSON.stringify({ ok: true }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }
    }

    // Загрузка файла в R2.
    if (url.pathname === '/api/upload' && request.method === 'POST') {
      try {
        const form = await request.formData();
        const file = form.get('file');
        if (!file || typeof file === 'string') {
          return new Response(JSON.stringify({ error: 'no file' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
          });
        }
        if (file.size > 10 * 1024 * 1024) {
          return new Response(JSON.stringify({ error: 'too large' }), {
            status: 413,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
          });
        }
        const safeName = String(file.name || 'file')
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 100);
        const key = `${Date.now()}-${Math.random().toString(36).slice(2)}-${safeName}`;
        await env.FILES.put(key, file.stream(), {
          httpMetadata: { contentType: file.type || 'application/octet-stream' },
        });
        return new Response(
          JSON.stringify({ key, name: file.name, type: file.type || 'application/octet-stream', size: file.size }),
          { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS } }
        );
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }
    }

    // Отдача файла из R2.
    if (url.pathname.startsWith('/api/files/')) {
      const key = decodeURIComponent(url.pathname.slice('/api/files/'.length));
      if (!key) {
        return new Response(JSON.stringify({ error: 'not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }
      try {
        const obj = await env.FILES.get(key);
        if (!obj) {
          return new Response(JSON.stringify({ error: 'not found' }), {
            status: 404,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
          });
        }
        const headers = new Headers(CORS_HEADERS);
        if (obj.writeHttpMetadata) obj.writeHttpMetadata(headers);
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        return new Response(obj.body, { headers });
      } catch (err) {
        return new Response(JSON.stringify({ error: String(err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }
    }

    if (url.pathname === '/api/chat') {
      await env.DB.prepare(
        'CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT NOT NULL, attachment TEXT)'
      ).run();
      try {
        await env.DB.prepare('ALTER TABLE messages ADD COLUMN attachment TEXT').run();
      } catch {
        // колонка уже есть
      }

      if (request.method === 'GET') {
        await maybeBotMessage(env);
      }

      const parseAttachment = (v) => {
        if (!v) return null;
        try {
          return JSON.parse(v);
        } catch {
          return null;
        }
      };

      if (request.method === 'GET') {
        const after = url.searchParams.get('after');
        let result;
        if (after) {
          result = await env.DB.prepare(
            'SELECT id, name, text, created_at, attachment FROM messages WHERE id > ? ORDER BY id ASC LIMIT 100'
          )
            .bind(Number(after))
            .all();
          const msgs = (result?.results || []).map((r) => ({
            id: r.id,
            name: r.name,
            text: r.text,
            created_at: r.created_at,
            attachment: parseAttachment(r.attachment),
          }));
          return new Response(JSON.stringify(msgs), {
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
          });
        }
        result = await env.DB.prepare(
          'SELECT id, name, text, created_at, attachment FROM messages ORDER BY id DESC LIMIT 100'
        ).all();
        const msgs = (result?.results || [])
          .map((r) => ({
            id: r.id,
            name: r.name,
            text: r.text,
            created_at: r.created_at,
            attachment: parseAttachment(r.attachment),
          }))
          .reverse();
        return new Response(JSON.stringify(msgs), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
        });
      }

      if (request.method === 'POST') {
        let body = {};
        try {
          body = await request.json();
        } catch {
          body = {};
        }
        const name = String(body?.name ?? 'Гость').trim().slice(0, 40) || 'Гость';
        const text = String(body?.text ?? '').trim().slice(0, 500);
        const attachment = body?.attachment && typeof body.attachment === 'object' ? body.attachment : null;
        if (!text && !attachment) {
          return new Response(JSON.stringify({ error: 'empty' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS },
          });
        }
        const created = new Date().toISOString();
        const insert = await env.DB.prepare(
          'INSERT INTO messages (name, text, created_at, attachment) VALUES (?, ?, ?, ?)'
        )
          .bind(name, text, created, attachment ? JSON.stringify(attachment) : null)
          .run();
        const id = insert?.meta?.last_row_id;
        await env.DB.prepare(
          'DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY id DESC LIMIT 100)'
        ).run();
        return new Response(
          JSON.stringify({ id, name, text, created_at: created, attachment }),
          { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_HEADERS } }
        );
      }
    }

    return env.ASSETS.fetch(request);
  },
};