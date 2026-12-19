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
  page: { fontFamily: "system-ui, sans-serif", maxWidth: 420, margin: "48px auto", padding: "0 16px", textAlign: "left" },
  label: { display: "block", marginTop: 12, fontSize: 14 },
  input: { width: "100%", padding: 8, marginTop: 4, boxSizing: "border-box" },
  row: { display: "flex", gap: 8, marginTop: 8 },
  button: { marginTop: 16, padding: "8px 16px", cursor: "pointer" },
  small: { padding: "8px 16px", cursor: "pointer" },
  link: { background: "none", border: "none", color: "LinkText", cursor: "pointer", textDecoration: "underline", padding: 0 },
  error: { color: "#dc2626", whiteSpace: "pre-line", marginTop: 12, fontSize: 14 },
  card: { border: "1px solid GrayText", borderRadius: 6, padding: 12, marginTop: 8 },
  muted: { color: "GrayText", fontSize: 13 },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  log: { height: 380, overflowY: "auto", border: "1px solid GrayText", borderRadius: 6, padding: 8, marginTop: 12, textAlign: "left" },
  msg: { marginTop: 8, wordBreak: "break-word", whiteSpace: "pre-wrap" },
};

const STATUS = {
  connecting: "Connecting...",
  connected: "Connected",
  reconnecting: "Reconnecting...",
  failed: "Disconnected. Go back and reopen the room.",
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
    <div style={s.page}>
      <h1>{mode === "login" ? "Log in" : "Register"}</h1>
      <form onSubmit={submit}>
        <label style={s.label} htmlFor="username">Username</label>
        <input id="username" style={s.input} value={username} autoComplete="username"
          onChange={(e) => setUsername(e.target.value)} required />
        <label style={s.label} htmlFor="password">Password</label>
        <input id="password" type="password" style={s.input} value={password}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          onChange={(e) => setPassword(e.target.value)} required />
        {error && <div role="alert" style={s.error}>{error}</div>}
        <button style={s.button} type="submit" disabled={busy}>
          {mode === "login" ? "Log in" : "Register"}
        </button>
        <button type="button" style={{ ...s.link, marginLeft: 12 }}
          onClick={() => { setError(""); setMode(mode === "login" ? "register" : "login"); }}>
          {mode === "login" ? "Need an account?" : "Have an account?"}
        </button>
      </form>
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

  return (
    <div style={{ ...s.page, maxWidth: 640 }}>
      <div style={s.header}>
        <button style={s.link} onClick={onBack}>Back to rooms</button>
        <span style={s.muted} role="status">{STATUS[status]}</span>
      </div>
      <h1>{room.name}</h1>

      <div ref={listRef} style={s.log} role="log" aria-live="polite">
        {next && <button style={s.link} onClick={loadOlder}>Load older messages</button>}
        {messages.length === 0 && <p style={s.muted}>No messages yet.</p>}
        {messages.map((m) => {
          const mine = m.sender === me;
          return (
            <div key={m.id} style={{ ...s.msg, textAlign: mine ? "right" : "left" }}>
              <strong>{mine ? "You" : m.sender}</strong>{" "}
              <span style={s.muted}>{new Date(m.created_at).toLocaleTimeString()}</span>
              <div>{m.body}</div>
            </div>
          );
        })}
      </div>

      {notice && <div role="alert" style={s.error}>{notice}</div>}

      <form onSubmit={send} style={s.row}>
        <input aria-label="Message" style={{ ...s.input, marginTop: 0 }} value={text}
          placeholder="Message" maxLength={2000} disabled={status !== "connected"}
          onChange={(e) => setText(e.target.value)} />
        <button style={s.small} type="submit" disabled={status !== "connected"}>Send</button>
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

  if (selected) {
    return <Chat token={token} me={me} room={selected} onBack={() => setSelected(null)} onLogout={onLogout} />;
  }

  return (
    <div style={s.page}>
      <div style={s.header}>
        <h1>Rooms</h1>
        <button style={s.small} onClick={onLogout}>Log out</button>
      </div>

      <form onSubmit={create} style={s.row}>
        <input aria-label="New room name" style={{ ...s.input, marginTop: 0 }} value={name}
          placeholder="New room name" maxLength={100}
          onChange={(e) => setName(e.target.value)} required />
        <button style={s.small} type="submit">Create</button>
      </form>

      <form onSubmit={join} style={s.row}>
        <input aria-label="Invite code" style={{ ...s.input, marginTop: 0 }} value={code}
          placeholder="Invite code" maxLength={32}
          onChange={(e) => setCode(e.target.value)} required />
        <button style={s.small} type="submit">Join</button>
      </form>

      {error && <div role="alert" style={s.error}>{error}</div>}

      {loaded && rooms.length === 0 && !error && <p style={s.muted}>No rooms yet. Create one or join with a code.</p>}
      {rooms.map((room) => (
        <div key={room.id} style={s.card}>
          <button style={{ ...s.link, fontSize: 16 }} onClick={() => setSelected(room)}>{room.name}</button>
          <div style={s.muted}>Invite code: {room.invite_code}</div>
        </div>
      ))}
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