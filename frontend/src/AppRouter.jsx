import { useEffect, useState } from "react";
import axios from "axios";
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import AuthPage from "./AuthPage.jsx";
import { CommunityPage, DesignPreview, HomePage, ProfilePage } from "./CommunityPages.jsx";
import { InterviewWorkspace } from "./App.jsx";

function ProtectedRoute({ account, loading, sessionError, children }) {
  if (loading) return <main className="auth-page"><p className="auth-loading">Checking your session…</p></main>;
  if (sessionError) return <main className="auth-page">
    <a className="auth-brand" href="/" aria-label="InterviewNinja home">Interview<span>Ninja</span></a>
    <section className="auth-card" aria-labelledby="session-error-title">
      <h1 id="session-error-title">Session check unavailable</h1>
      <p className="auth-error" role="alert">{sessionError}</p>
      <button className="auth-submit" type="button" onClick={() => window.location.reload()}>Retry session check</button>
    </section>
  </main>;
  return account ? children : <Navigate to="/login" replace />;
}

function AuthRoute({ account, mode, onAuthenticated }) {
  if (account) return <Navigate to="/community" replace />;
  return <AuthPage initialMode={mode} onAuthenticated={onAuthenticated} />;
}

function ProfileRoute({ account, loading, sessionError, onLogout }) {
  const { username } = useParams();
  return <ProtectedRoute account={account} loading={loading} sessionError={sessionError}>
    <ProfilePage username={username} account={account} onLogout={onLogout} />
  </ProtectedRoute>;
}

function AppRoutes() {
  const navigate = useNavigate();
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState("");

  useEffect(() => {
    let active = true;
    axios.get("/api/me", { withCredentials: true })
      .then(({ data }) => {
        if (!active) return;
        setAccount(data);
        setSessionError("");
      })
      .catch((error) => {
        if (!active) return;
        setAccount(null);
        setSessionError(error.response?.status === 401
          ? ""
          : "Could not verify your session. Check your connection and try again.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function authenticated(user) {
    setAccount(user);
    navigate("/community", { replace: true });
  }

  async function logout() {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      keepalive: true,
    });
    if (!response.ok) throw new Error("Could not sign out. Please try again.");
    setAccount(null);
    navigate("/login", { replace: true });
  }

  return <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/design-preview" element={<DesignPreview />} />
    <Route path="/login" element={<AuthRoute account={account} mode="login" onAuthenticated={authenticated} />} />
    <Route path="/signup" element={<AuthRoute account={account} mode="signup" onAuthenticated={authenticated} />} />
    <Route path="/community" element={<ProtectedRoute account={account} loading={loading} sessionError={sessionError}><CommunityPage account={account} onLogout={logout} /></ProtectedRoute>} />
    <Route path="/interview" element={<ProtectedRoute account={account} loading={loading} sessionError={sessionError}><InterviewWorkspace account={account} onLogout={logout} /></ProtectedRoute>} />
    <Route path="/profile/:username" element={<ProfileRoute account={account} loading={loading} sessionError={sessionError} onLogout={logout} />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

export default function AppRouter() {
  return <BrowserRouter><AppRoutes /></BrowserRouter>;
}
