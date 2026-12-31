import { useEffect, useMemo, useRef, useState } from 'react';
import { routes } from './data/routes.js';
import Chat from './Chat.jsx';

function ScheduleTable({ table }) {
  return (
    <div className="table-block">
      {table.title && <h3 className="table-title">{table.title}</h3>}
      <div className="table-wrap">
        <table>
          {table.head && (
            <thead>
              <tr>
                {table.head.map((cell, i) => (
                  <th key={i}>{cell}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {table.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.note && <p className="table-note">{table.note}</p>}
    </div>
  );
}

// Маршруты, которые начинаются с «Горбольница», идут первыми.
const orderedRoutes = [
  ...routes.filter((r) => r.title.startsWith('Горбольница')),
  ...routes.filter((r) => !r.title.startsWith('Горбольница')),
];

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '') || (typeof window !== 'undefined' && window.location.hostname.includes('netlify.app') ? '' : 'https://avto.freebuff.site');

export default function App() {
  const statsToken = (typeof window !== 'undefined' && window.location.pathname.match(/^\/stats\/(.+)$/)?.[1]) || null;
  const isStats = !!statsToken;

  const [activeId, setActiveId] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState(null);
  const [scrollTipClosed, setScrollTipClosed] = useState(false);
  const [chatTipClosed, setChatTipClosed] = useState(false);
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', resize);
    const flakes = Array.from({ length: 120 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 2.2 + 0.8,
      speed: Math.random() * 1.2 + 0.4,
      drift: Math.random() * 0.6 - 0.3,
    }));
    let raf;
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (const f of flakes) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        f.y += f.speed;
        f.x += f.drift;
        if (f.y > h + 5) {
          f.y = -5;
          f.x = Math.random() * w;
        }
        if (f.x > w) f.x = 0;
        if (f.x < 0) f.x = w;
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Учёт посещений (для секретной статистики по ссылке), без отображения счётчика.
  useEffect(() => {
    fetch(`${API_BASE}/api/counter`).catch(() => {});
  }, []);

  useEffect(() => {
    setChatTipClosed(false);
  }, [activeId]);

  useEffect(() => {
    if (!isStats) return;
    let cancelled = false;
    fetch(`${API_BASE}/api/stats?key=${encodeURIComponent(statsToken)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch((e) => {
        if (!cancelled) setStatsError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [isStats, statsToken]);

  const active = useMemo(
    () => orderedRoutes.find((r) => r.id === activeId) ?? null,
    [activeId]
  );

  return (
    <div className="app">
      <canvas ref={canvasRef} className="snow-canvas" aria-hidden="true" />
      <div className="marquee" role="marquee" aria-label="Новый год приходит в каждый дом">
        <div className="marquee-track">
          <div className="marquee-group">
            <span>НОВЫЙ ГОД ПРИХОДИТ В КАЖДЫЙ ДОМ</span>
            <span>НОВЫЙ ГОД ПРИХОДИТ В КАЖДЫЙ ДОМ</span>
          </div>
          <div className="marquee-group" aria-hidden="true">
            <span>НОВЫЙ ГОД ПРИХОДИТ В КАЖДЫЙ ДОМ</span>
            <span>НОВЫЙ ГОД ПРИХОДИТ В КАЖДЫЙ ДОМ</span>
          </div>
        </div>
      </div>
      {isStats ? (
        <main className="content">
          <h2 className="route-title">Статистика посещений</h2>
          {statsError && <p className="muted">Нет доступа или ошибка: {statsError}</p>}
          {!stats && !statsError && <p className="muted">Загрузка…</p>}
          {stats && (
            <>
              <p>Всего посещений: <strong>{stats.total}</strong></p>
              <p>Сегодня: <strong>{stats.today}</strong> (уникальных: {stats.todayUnique})</p>
              <p>IP-адресов: <strong>{stats.ipCount ?? 0}</strong></p>
              {stats.ips && stats.ips.length > 0 && (
                <>
                  <h3 className="table-title">По IP-адресам (хэш)</h3>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>IP (хэш)</th>
                          <th>Посещений</th>
                          <th>Впервые</th>
                          <th>Последний визит</th>
                          <th>Место</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.ips.map((ip) => (
                          <tr key={ip.ip}>
                            <td title={ip.ip}>{ip.ip.slice(0, 12)}</td>
                            <td>{ip.visits}</td>
                            <td>{ip.firstSeen.slice(0, 16).replace('T', ' ')}</td>
                            <td>{ip.lastSeen.slice(0, 16).replace('T', ' ')}</td>
                            <td>{[ip.city, ip.country].filter(Boolean).join(', ')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="table-note">IP хранится только в виде хэша. Учёт по IP начат после обновления; у старых записей место не указано.</p>
                </>
              )}
              <h3 className="table-title">По дням</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Посещений</th>
                      <th>Уникальных</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.daily.map((d) => (
                      <tr key={d.day}>
                        <td>{d.day}</td>
                        <td>{d.count}</td>
                        <td>{d.unique_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </main>
      ) : orderedRoutes.length === 0 ? (
        <main className="empty">
          <p>Маршрутов пока нет.</p>
          <p className="muted">
            Пришлите текст расписания — оно появится здесь.
          </p>
        </main>
      ) : (
        <div className="layout">
          {!active ? (
            <>
            <nav className="routes" aria-label="Маршруты">
              {orderedRoutes.map((route) => (
                <button
                  key={route.id}
                  type="button"
                  className={route.id === 'chat-katav' ? 'route-btn chat-link' : 'route-btn'}
                  onClick={() => setActiveId(route.id)}
                >
                  {route.title}
                </button>
              ))}
            </nav>
            <p className="home-intro">
              Здравствуйте, наши посетители! В приложении собраны маршруты автобусов по городу и межгороду, а также такси. Такси можно будет сразу вызвать по телефону из приложения.
            </p>
            </>
          ) : (
            <div className="route-bar">
              <button type="button" className="route-btn" onClick={() => setActiveId(null)}>
                НА ГЛАВНУЮ
              </button>
              <button type="button" className="route-btn" onClick={() => setActiveId('chat-katav')}>
                НАШ ЧАТ
              </button>
            </div>
          )}

          {active && (
          <main className="content">
            {(
              <>
                <h2 className="route-title">{active.title}</h2>
                {active.subtitle && <p className="route-subtitle">{active.subtitle}</p>}
                {active.id === 'katav-ivanovsk-yuryuzan' && !scrollTipClosed && (
                  <div className="scroll-tip" role="status">
                    <span>Расписание широкое — пролистывайте его влево и вправо.</span>
                    <button
                      type="button"
                      className="scroll-tip-close"
                      aria-label="Закрыть сообщение"
                      onClick={() => setScrollTipClosed(true)}
                    >
                      ×
                    </button>
                  </div>
                )}
                {active.taxis && active.taxis.map((taxi) => (
                  <div className="taxi-item" key={taxi.phone}>
                    <p className="taxi-name">{taxi.name}</p>
                    <a className="call-btn" href={`tel:${taxi.phone}`}>
                      ВЫЗВАТЬ ТАКСИ
                    </a>
                  </div>
                ))}
                {active.video && (
                  <div className="video-wrap">
                    <iframe
                      src={active.video.replace('watch?v=', 'embed/')}
                      title={active.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )}
                {active.id === 'chat-katav' ? (
                  <>
                    {!chatTipClosed && (
                      <div className="scroll-tip" role="status">
                        <span>Наш чат работает через VPN или мобильный интернет лучше.</span>
                        <button
                          type="button"
                          className="scroll-tip-close"
                          aria-label="Закрыть сообщение"
                          onClick={() => setChatTipClosed(true)}
                        >
                          ×
                        </button>
                      </div>
                    )}
                    <Chat />
                  </>
                ) : active.taxis ? null : active.tables.length === 0 && !active.video ? (
                  <p className="muted">Расписание для этого маршрута пока не добавлено.</p>
                ) : (
                  active.tables.map((table, i) => (
                    <ScheduleTable key={i} table={table} />
                  ))
                )}
              </>
            )}
          </main>
          )}
        </div>
      )}

    </div>
  );
}
