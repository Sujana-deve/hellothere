import { useCallback, useEffect, useRef, useState } from "react";

async function request(token, method, path, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Token ${token}`;
  const res = await fetch(path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function errorText(data) {
  const lines = Object.entries(data).map(([k, v]) => `${k}: ${[].concat(v).join(" ")}`);
  return lines.join("\n") || "Request failed";
}

function merge(prev, incoming) {
  const map = new Map(prev.map((m) => [m.id, m]));
  incoming.forEach((m) => map.set(m.id, m));
  return [...map.values()].sort((a, b) => a.id - b.id);
}

const s = {
  page: { maxWidth: 440, margin: "0 auto", padding: "40px 16px", textAlign: "left" },
  wide: { maxWidth: 720 },
  card: { background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12, padding: 16 },
  title: { fontSize: 24, margin: 0 },
  section: { fontSize: 13, fontWeight: 600, color: "var(--muted)", margin: "20px 0 8px" },
  label: { display: "block", marginTop: 14, fontSize: 14, fontWeight: 600 },
  input: {
    width: "100%", boxSizing: "border-box", padding: "10px 12px", fontSize: 15,
    borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg)", color: "var(--text)",
  },
  row: { display: "flex", gap: 8, marginTop: 8 },
  primary: {
    padding: "10px 16px", borderRadius: 8, border: "none", background: "var(--accent)",
    color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer",
  },
  secondary: {
    padding: "10px 16px", borderRadius: 8, border: "1px solid var(--border)", background: "transparent",
    color: "var(--text)", fontSize: 14, cursor: "pointer",
  },
  tiny: {
    padding: "4px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "transparent",
    color: "var(--text)", fontSize: 12, cursor: "pointer",
  },
  danger: {
    padding: "4px 10px", borderRadius: 6, border: "1px solid var(--danger)", background: "transparent",
    color: "var(--danger)", fontSize: 12, cursor: "pointer",
  },
  link: { background: "none", border: "none", color: "var(--link)", cursor: "pointer", padding: 0, fontSize: 14 },
  error: { color: "var(--danger)", whiteSpace: "pre-line", marginTop: 12, fontSize: 14 },
  muted: { color: "var(--muted)", fontSize: 13 },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  code: { fontFamily: "ui-monospace, Consolas, monospace", fontSize: 13, color: "var(--muted)" },
  log: {
    height: "calc(100vh - 250px)", minHeight: 300, overflowY: "auto", display: "flex",
    flexDirection: "column", gap: 8, padding: 12, marginTop: 12,
    background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 12,
  },
  bubble: { maxWidth: "75%", padding: "8px 12px", borderRadius: 14, wordBreak: "break-word", whiteSpace: "pre-wrap" },
};

const STATUS = {
  connecting: { text: "Connecting...", color: "#d97706" },
  connected: { text: "Connected", color: "#16a34a" },
  reconnecting: { text: "Reconnecting...", color: "#d97706" },
  failed: { text: "Disconnected. Go back and reopen the room.", color: "#dc2626" },
};

function Auth({ onToken }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "register") {
        const reg = await request(null, "POST", "/api/auth/register/", { username, password });
        if (!reg.ok) return setError(errorText(reg.data));
      }
      const login = await request(null, "POST", "/api/auth/login/", { username, password });
      if (!login.ok) return setError(errorText(login.data));
      onToken(login.data.token, username);
    } catch {
      setError("Network error. Is Django running?");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ ...s.page, paddingTop: "12vh" }}>
      <div style={s.card}>
        <h1 style={s.title}>{mode === "login" ? "Log in" : "Create account"}</h1>
        <form onSubmit={submit}>
          <label style={s.label} htmlFor="username">Username</label>
          <input id="username" style={s.input} value={username} autoComplete="username"
            onChange={(e) => setUsername(e.target.value)} required />
          <label style={s.label} htmlFor="password">Password</label>
          <input id="password" type="password" style={s.input} value={password}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            onChange={(e) => setPassword(e.target.value)} required />
          {error && <div role="alert" style={s.error}>{error}</div>}
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 20 }}>
            <button style={s.primary} type="submit" disabled={busy}>
              {mode === "login" ? "Log in" : "Register"}
            </button>
            <button type="button" style={s.link}
              onClick={() => { setError(""); setMode(mode === "login" ? "register" : "login"); }}>
              {mode === "login" ? "Need an account?" : "Have an account?"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Chat({ token, me, room, onBack, onLogout }) {
  const [messages, setMessages] = useState([]);
  const [next, setNext] = useState(null);
  const [status, setStatus] = useState("connecting");
  const [notice, setNotice] = useState("");
  const [text, setText] = useState("");
  const wsRef = useRef(null);
  const listRef = useRef(null);
  const stick = useRef(true);

  useEffect(() => {
    let cancelled = false;
    request(token, "GET", `/api/rooms/${room.id}/messages/`)
      .then((r) => {
        if (cancelled) return;
        if (r.status === 401) return onLogout();
        if (!r.ok) return setNotice(errorText(r.data));
        setMessages((prev) => merge(prev, r.data.results));
        setNext(r.data.next);
      })
      .catch(() => {
        if (!cancelled) setNotice("Network error loading history.");
      });
    return () => { cancelled = true; };
  }, [token, room.id, onLogout]);

  useEffect(() => {
    let cancelled = false;
    let ws = null;
    let timer = null;
    let delay = 1000;
    let fails = 0;

    function retry() {
      if (fails >= 5) return setStatus("failed");
      setStatus("reconnecting");
      timer = setTimeout(connect, delay);
      delay = Math.min(delay * 2, 15000);
    }

    async function connect() {
      let sock;
      try {
        const r = await request(token, "POST", "/api/ws-ticket/");
        if (cancelled) return;
        if (r.status === 401) return onLogout();
        if (!r.ok) throw new Error("ticket");
        const proto = location.protocol === "https:" ? "wss" : "ws";
        sock = new WebSocket(
          `${proto}://${location.host}/ws/rooms/${room.id}/?ticket=${encodeURIComponent(r.data.ticket)}`
        );
      } catch {
        if (cancelled) return;
        fails += 1;
        return retry();
      }
      ws = sock;
      let opened = false;
      sock.onopen = () => {
        opened = true;
        fails = 0;
        delay = 1000;
        wsRef.current = sock;
        setStatus("connected");
      };
      sock.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.error) return setNotice(data.error);
        stick.current = true;
        setMessages((prev) => merge(prev, [data]));
      };
      sock.onclose = () => {
        if (wsRef.current === sock) wsRef.current = null;
        if (cancelled) return;
        if (!opened) fails += 1;
        retry();
      };
    }

    connect();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (ws) ws.close();
    };
  }, [token, room.id, onLogout]);

  useEffect(() => {
    const el = listRef.current;
    if (stick.current && el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function loadOlder() {
    const u = new URL(next);
    stick.current = false;
    try {
      const r = await request(token, "GET", u.pathname + u.search);
      if (r.status === 401) return onLogout();
      if (!r.ok) return setNotice(errorText(r.data));
      setMessages((prev) => merge(prev, r.data.results));
      setNext(r.data.next);
    } catch {
      setNotice("Network error loading history.");
    }
  }

  function send(e) {
    e.preventDefault();
    const body = text.trim();
    const ws = wsRef.current;
    if (!body || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ body }));
    setNotice("");
    setText("");
  }

  const st = STATUS[status];

  return (
    <div style={{ ...s.page, ...s.wide, paddingTop: 24 }}>
      <div style={s.header}>
        <button style={s.link} onClick={onBack}>Back to rooms</button>
        <span style={{ ...s.muted, display: "flex", alignItems: "center", gap: 6 }} role="status">
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: st.color, display: "inline-block" }} />
          {st.text}
        </span>
      </div>
      <h1 style={{ ...s.title, marginTop: 12 }}>{room.name}</h1>

      <div ref={listRef} style={s.log} role="log" aria-live="polite">
        {next && <button style={{ ...s.tiny, alignSelf: "center" }} onClick={loadOlder}>Load older messages</button>}
        {messages.length === 0 && <p style={{ ...s.muted, textAlign: "center", margin: "auto" }}>No messages yet. Say hi.</p>}
        {messages.map((m) => {
          const mine = m.sender === me;
          return (
            <div key={m.id} style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "75%" }}>
              {!mine && <div style={{ ...s.muted, fontSize: 12, margin: "0 4px 2px" }}>{m.sender}</div>}
              <div style={{
                ...s.bubble, maxWidth: "100%",
                background: mine ? "var(--accent)" : "var(--bubble)",
                color: mine ? "#fff" : "var(--text)",
                borderBottomRightRadius: mine ? 4 : 14,
                borderBottomLeftRadius: mine ? 14 : 4,
              }}>
                {m.body}
              </div>
              <div style={{ ...s.muted, fontSize: 11, margin: "2px 4px 0", textAlign: mine ? "right" : "left" }}>
                {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </div>
            </div>
          );
        })}
      </div>

      {notice && <div role="alert" style={s.error}>{notice}</div>}

      <form onSubmit={send} style={{ ...s.row, marginTop: 12 }}>
        <input aria-label="Message" style={s.input} value={text}
          placeholder="Write a message" maxLength={2000} disabled={status !== "connected"}
          onChange={(e) => setText(e.target.value)} />
        <button style={s.primary} type="submit" disabled={status !== "connected"}>Send</button>
      </form>
    </div>
  );
}

function Rooms({ token, me, onLogout }) {
  const [rooms, setRooms] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [copied, setCopied] = useState(null);

  useEffect(() => {
    let cancelled = false;
    request(token, "GET", "/api/rooms/")
      .then((r) => {
        if (cancelled) return;
        if (r.status === 401) return onLogout();
        if (r.ok) setRooms(r.data);
        else setError(errorText(r.data));
        setLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Network error. Is Django running?");
        setLoaded(true);
      });
    return () => { cancelled = true; };
  }, [token, onLogout]);

  async function act(method, path, body, after) {
    setError("");
    try {
      const r = await request(token, method, path, body);
      if (r.status === 401) return onLogout();
      if (!r.ok) {
        const msg = r.status === 404 ? "Invalid invite code." : errorText(r.data);
        return setError(msg);
      }
      after(r.data);
    } catch {
      setError("Network error. Is Django running?");
    }
  }

  function create(e) {
    e.preventDefault();
    act("POST", "/api/rooms/", { name: name.trim() }, (room) => {
      setRooms((prev) => [room, ...prev]);
      setName("");
    });
  }

  function join(e) {
    e.preventDefault();
    act("POST", "/api/rooms/join/", { invite_code: code.trim() }, (room) => {
      if (rooms.some((x) => x.id === room.id)) setError("You are already in this room.");
      else setRooms((prev) => [room, ...prev]);
      setCode("");
    });
  }

  async function remove(room) {
    if (!window.confirm(`Delete "${room.name}" for everyone? Messages are lost. This cannot be undone.`)) return;
    setError("");
    try {
      const r = await request(token, "DELETE", `/api/rooms/${room.id}/`);
      if (r.status === 401) return onLogout();
      if (!r.ok) return setError("Could not delete the room.");
      setRooms((prev) => prev.filter((x) => x.id !== room.id));
    } catch {
      setError("Network error. Is Django running?");
    }
  }

  async function copy(room) {
    try {
      await navigator.clipboard.writeText(room.invite_code);
      setCopied(room.id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setError("Copy failed. Select the code instead.");
    }
  }

  if (selected) {
    return <Chat token={token} me={me} room={selected} onBack={() => setSelected(null)} onLogout={onLogout} />;
  }

  return (
    <div style={s.page}>
      <div style={s.header}>
        <h1 style={s.title}>Rooms</h1>
        <button style={s.secondary} onClick={onLogout}>Log out</button>
      </div>

      <div style={{ ...s.card, marginTop: 20 }}>
        <div style={{ ...s.section, marginTop: 0 }}>Create a room</div>
        <form onSubmit={create} style={{ ...s.row, marginTop: 0 }}>
          <input aria-label="New room name" style={s.input} value={name}
            placeholder="Room name" maxLength={100}
            onChange={(e) => setName(e.target.value)} required />
          <button style={s.primary} type="submit">Create</button>
        </form>

        <div style={s.section}>Join with an invite code</div>
        <form onSubmit={join} style={{ ...s.row, marginTop: 0 }}>
          <input aria-label="Invite code" style={s.input} value={code}
            placeholder="Invite code" maxLength={32}
            onChange={(e) => setCode(e.target.value)} required />
          <button style={s.secondary} type="submit">Join</button>
        </form>

        {error && <div role="alert" style={s.error}>{error}</div>}
      </div>

      <div style={s.section}>Your rooms</div>
      {loaded && rooms.length === 0 && !error && (
        <p style={s.muted}>No rooms yet. Create one or join with a code.</p>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rooms.map((room) => (
          <div key={room.id} style={{ ...s.card, ...s.header }}>
            <div>
              <button style={{ ...s.link, fontSize: 16, fontWeight: 600 }} onClick={() => setSelected(room)}>
                {room.name}
              </button>
              <div style={s.code}>{room.invite_code}</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button style={s.tiny} onClick={() => copy(room)}>
                {copied === room.id ? "Copied" : "Copy code"}
              </button>
              {room.owner === me && (
                <button style={s.danger} onClick={() => remove(room)}>Delete</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("token"));
  const [me, setMe] = useState(() => sessionStorage.getItem("me"));

  function saveToken(t, u) {
    sessionStorage.setItem("token", t);
    sessionStorage.setItem("me", u);
    setToken(t);
    setMe(u);
  }

  const logout = useCallback(() => {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("me");
    setToken(null);
    setMe(null);
  }, []);

  return token ? <Rooms token={token} me={me} onLogout={logout} /> : <Auth onToken={saveToken} />;
}