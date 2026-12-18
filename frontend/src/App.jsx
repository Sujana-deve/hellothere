import { useState } from "react";

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

function errorText(data) {
  const lines = Object.entries(data).map(([k, v]) => `${k}: ${[].concat(v).join(" ")}`);
  return lines.join("\n") || "Request failed";
}

const s = {
  page: { fontFamily: "system-ui, sans-serif", maxWidth: 360, margin: "64px auto", padding: "0 16px" },
  label: { display: "block", marginTop: 12, fontSize: 14 },
  input: { width: "100%", padding: 8, marginTop: 4, boxSizing: "border-box" },
  button: { marginTop: 16, padding: "8px 16px", cursor: "pointer" },
  link: { marginLeft: 12, background: "none", border: "none", color: "#2563eb", cursor: "pointer", textDecoration: "underline" },
  error: { color: "#b91c1c", whiteSpace: "pre-line", marginTop: 12, fontSize: 14 },
};

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem("token"));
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
        const reg = await post("/api/auth/register/", { username, password });
        if (!reg.ok) return setError(errorText(reg.data));
      }
      const login = await post("/api/auth/login/", { username, password });
      if (!login.ok) return setError(errorText(login.data));
      sessionStorage.setItem("token", login.data.token);
      setToken(login.data.token);
      setPassword("");
    } catch {
      setError("Network error. Is Django running?");
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    sessionStorage.removeItem("token");
    setToken(null);
  }

  if (token) {
    return (
      <div style={s.page}>
        <p>Logged in.</p>
        <button style={s.button} onClick={logout}>Log out</button>
      </div>
    );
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
        <button type="button" style={s.link}
          onClick={() => { setError(""); setMode(mode === "login" ? "register" : "login"); }}>
          {mode === "login" ? "Need an account?" : "Have an account?"}
        </button>
      </form>
    </div>
  );
}