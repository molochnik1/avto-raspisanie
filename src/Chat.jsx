import { useEffect, useRef, useState } from 'react';

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '') || (typeof window !== 'undefined' && window.location.hostname.includes('netlify.app') ? '' : 'https://avto.freebuff.site');

function getGuestName() {
  try {
    const key = 'chat_guest_name';
    let name = localStorage.getItem(key);
    if (!name) {
      name = 'Гость ' + Math.floor(1000 + Math.random() * 9000);
      localStorage.setItem(key, name);
    }
    return name;
  } catch {
    return 'Гость ' + Math.floor(1000 + Math.random() * 9000);
  }
}

function fileUrl(att) {
  if (!att) return null;
  if (att.url) return att.url;
  if (att.key) return `${API_BASE}/api/files/${encodeURIComponent(att.key)}`;
  return null;
}

export default function Chat() {
  const [messages, setMessages] = useState([]);
  const [name, setName] = useState(getGuestName);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const lastIdRef = useRef(0);
  const listRef = useRef(null);

  const load = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/chat?after=${lastIdRef.current}`);
      if (res.ok) {
        const msgs = await res.json();
        if (Array.isArray(msgs) && msgs.length) {
          setMessages((prev) => [...prev, ...msgs]);
          lastIdRef.current = msgs[msgs.length - 1].id;
        }
      }
    } catch {
      // ignore
    }
  };

  const loadInitial = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/chat`);
      if (res.ok) {
        const msgs = await res.json();
        if (Array.isArray(msgs)) {
          setMessages(msgs);
          if (msgs.length) lastIdRef.current = msgs[msgs.length - 1].id;
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadInitial();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages]);

  const uploadFile = async (file) => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API_BASE}/api/upload`, { method: 'POST', body: form });
    if (!res.ok) throw new Error('upload failed');
    return res.json();
  };

  const send = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const t = (inputRef.current?.value || '').trim();
    if (sending || uploading) return;
    if (!t && !selectedFile) return;
    setSending(true);
    try {
      let attachment = null;
      if (selectedFile) {
        setUploading(true);
        attachment = await uploadFile(selectedFile);
        setUploading(false);
      }
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, text: t, attachment }),
      });
      if (res.ok) {
        const msg = await res.json();
        setMessages((prev) => [...prev, msg]);
        lastIdRef.current = msg.id;
        if (inputRef.current) inputRef.current.value = '';
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    } catch {
      // ignore
    } finally {
      setUploading(false);
      setSending(false);
    }
  };

  const handleFocus = () => {
    setTimeout(() => {
      if (inputRef.current) inputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 300);
  };

  return (
    <div className="chat-inline">
      <div className="chat-messages" ref={listRef}>
        {messages.length === 0 && <p className="muted">Сообщений пока нет.</p>}
        {messages.map((m) => (
          <div key={m.id} className="chat-msg">
            <strong>{m.name}</strong>: {m.text}
            {m.attachment && (
              <div className="chat-attach">
                {String(m.attachment.type || '').startsWith('image/') ? (
                  <a href={fileUrl(m.attachment)} target="_blank" rel="noreferrer">
                    <img src={fileUrl(m.attachment)} alt={m.attachment.name} className="chat-attach-img" />
                  </a>
                ) : (
                  <a href={fileUrl(m.attachment)} target="_blank" rel="noreferrer">
                    📎 {m.attachment.name}
                  </a>
                )}
              </div>
            )}
            <span className="chat-time">
              {new Date(m.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        ))}
      </div>
      <div className="chat-name">
        Имя: <input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <form className="chat-form" onSubmit={send}>
        <input
          ref={inputRef}
          placeholder="Сообщение…"
          maxLength={500}
          enterKeyHint="send"
          onFocus={handleFocus}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              send(e);
            }
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          className="chat-file-input"
          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
        />
        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={sending || uploading}>
          📎
        </button>
        <button type="submit" disabled={sending || uploading}>
          {uploading ? '…' : 'Отпр.'}
        </button>
      </form>
      {selectedFile && (
        <div className="chat-selected-file">Выбран файл: {selectedFile.name}</div>
      )}
    </div>
  );
}