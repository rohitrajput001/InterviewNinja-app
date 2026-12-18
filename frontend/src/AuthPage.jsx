import { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function AuthPage({ onAuthenticated, initialMode = "login" }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState(initialMode);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");

    try {
      const response = await fetch(`/api/auth/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(isSignup
          ? { username, email, mobile, password }
          : { identifier, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not sign in.");
      onAuthenticated(data.user);
    } catch (requestError) {
      setError(requestError.message || "Could not sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    setError("");
    navigate(nextMode === "signup" ? "/signup" : "/login");
  }

  return (
    <main className="auth-page">
      <a className="auth-brand" href="/" aria-label="InterviewNinja home">
        <span className="auth-brand-mark">✳</span>
        Interview<span>Ninja</span>
      </a>
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-kicker"><span /> YOUR PERSONAL PRACTICE SPACE</div>
        <h1 id="auth-title">{isSignup ? "Create your account" : "Welcome back"}</h1>
        <p className="auth-intro">
          {isSignup
            ? "Save your resume profile and pick up interview practice whenever you're ready."
            : "Sign in to continue building confidence for your next interview."}
        </p>
        <div className="auth-tabs" role="tablist" aria-label="Account options">
          <button type="button" role="tab" aria-selected={!isSignup} onClick={() => changeMode("login")}>Log in</button>
          <button type="button" role="tab" aria-selected={isSignup} onClick={() => changeMode("signup")}>Sign up</button>
        </div>
        <form className="auth-form" onSubmit={submit}>
          {isSignup ? (
            <>
              <label>
                Username
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  minLength={3}
                  maxLength={32}
                  pattern="[A-Za-z0-9_]{3,32}"
                  title="Use 3–32 letters, numbers, or underscores."
                  required
                />
              </label>
              <label>
                Email address
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={254}
                  required
                />
              </label>
              <label>
                Mobile number
                <input
                  type="tel"
                  name="mobile"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="+14155552671"
                  value={mobile}
                  onChange={(event) => setMobile(event.target.value)}
                  pattern="\+[1-9][0-9]{7,14}"
                  title="Include the country code, for example +14155552671."
                  required
                />
                <small>Include your country code.</small>
              </label>
            </>
          ) : (
            <label>
              Username, email, or mobile
              <input
                type="text"
                name="identifier"
                autoComplete="username"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                required
              />
            </label>
          )}
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={isSignup ? 9 : undefined}
              maxLength={72}
              required
            />
            {isSignup && <small>At least 9 characters.</small>}
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? "Please wait…" : isSignup ? "Create account" : "Log in"}
            {!busy && <span aria-hidden="true">↗</span>}
          </button>
        </form>
        <p className="auth-privacy">Your sign-in is private to this local practice app.</p>
      </section>
      <footer className="auth-footer">INTERVIEWNINJA <span>·</span> PRACTICE WITH PURPOSE</footer>
    </main>
  );
}
