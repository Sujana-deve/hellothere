import { useEffect, useState } from "react";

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

const s = {
  page: { fontFamily: "system-ui, sans-serif", maxWidth: 420, margin: "48px auto", padding: "0 16px" },
  label: { display: "block", marginTop: 12, fontSize: 14 },
  input: { width: "100%", padding: 8, marginTop: 4, boxSizing: "border-box" },
  row: { display: "flex", gap: 8, marginTop: 8 },
  button: { marginTop: 16, padding: "8px 16px", cursor: "pointer" },
  small: { padding: "8px 16px", cursor: "pointer" },
  link: { background: "none", border: "none", color: "#2563eb", cursor: "pointer", textDecoration: "underline", padding: 0 },
  error: { color: "#b91c1c", whiteSpace: "pre-line", marginTop: 12, fontSize: 14 },
  card: { border: "1px solid #d4d4d8", borderRadius: 6, padding: 12, marginTop: 8 },
  muted: { color: "#52525b", fontSize: 13 },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center" },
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
      onToken(login.data.token);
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

function Rooms({ token, onLogout }) {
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
      setRooms((prev) => (prev.some((x) => x.id === room.id) ? prev : [room, ...prev]));
      setCode("");
    });
  }

  if (selected) {
    return (
      <div style={s.page}>
        <button style={s.link} onClick={() => setSelected(null)}>Back to rooms</button>
        <h1>{selected.name}</h1>
        <p style={s.muted}>Chat view is the next step.</p>
      </div>
    );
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

  function saveToken(t) {
    sessionStorage.setItem("token", t);
    setToken(t);
  }

  function logout() {
    sessionStorage.removeItem("token");
    setToken(null);
  }

  return token ? <Rooms token={token} onLogout={logout} /> : <Auth onToken={saveToken} />;
}