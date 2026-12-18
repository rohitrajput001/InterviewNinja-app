import { useEffect, useRef, useState } from "react";
import axios from "axios";
import InterviewChat from "./InterviewChat.jsx";

const fields = ["Software Engineering", "Data Science & AI", "Product Management", "UI/UX Design", "Finance & Accounting", "Consulting", "Marketing", "Sales", "Operations", "Healthcare", "Mechanical Engineering", "Electrical Engineering", "Civil Engineering", "Law", "Human Resources", "Other"];
const modes = ["Full Mixed Loop", "Technical / Domain Deep-Dive", "Problem-Solving Sprint", "Behavioral & Leadership", "Rapid-Fire Warmup"];
const MAX_FILE_SIZE = 5 * 1024 * 1024;

export function InterviewWorkspace({ account, onLogout }) {
  const input = useRef(null);
  const [file, setFile] = useState(null), [drag, setDrag] = useState(false), [busy, setBusy] = useState(false);
  const [keywords, setKeywords] = useState(null), [profile, setProfile] = useState(null), [profileId, setProfileId] = useState(""), [error, setError] = useState("");
  const [role, setRole] = useState(""), [field, setField] = useState(""), [jd, setJd] = useState(""), [mode, setMode] = useState(modes[0]), [intensity, setIntensity] = useState("Balanced"), [dark, setDark] = useState(true), [studio, setStudio] = useState(false);
  const [adminLogs, setAdminLogs] = useState([]), [adminError, setAdminError] = useState("");
  const canPractice = !account || account.role === "candidate";
  useEffect(() => {
    let active = true;
    async function loadAdminLogs() {
      if (account?.role !== "admin") return;
      try {
        const response = await axios.get("/api/admin/logs", { withCredentials: true });
        if (active) setAdminLogs(response.data.logs || []);
      } catch (loadError) {
        if (active) setAdminError(loadError.response?.data?.error || loadError.message || "Admin logs are unavailable.");
      }
    }

    loadAdminLogs();
    return () => { active = false; };
  }, [account]);
  async function logout() {
    try {
      await onLogout();
      setStudio(false); setFile(null); setKeywords(null); setProfile(null); setProfileId("");
      sessionStorage.removeItem("folio-interview-session");
      if (input.current) input.current.value = "";
    } catch (logoutError) {
      setError(logoutError.response?.data?.error || "Could not sign out. Please try again.");
    }
  }
  function choose(f) { setError(""); if (!f) return; if (!/\.pdf$/i.test(f.name) || f.type && f.type !== "application/pdf") return setError("Choose a PDF resume."); if (f.size > MAX_FILE_SIZE) return setError("PDFs must be 5 MB or smaller."); setFile(f); setKeywords(null); setProfile(null); }
  async function analyze(e) { e.preventDefault(); if (!file || busy) return; setBusy(true); setError(""); const fd = new FormData(); fd.append("resume", file); try { const r = await fetch("/api/resumes/keywords", { method: "POST", body: fd }); const d = await r.json(); if (!r.ok) throw Error(d.error || "Resume analysis failed."); setKeywords(d.keywords || []); setProfile(d.profile || { domain: "Generalist", seniority: "Not detected", education: "Not detected", experience: "Review your resume" }); setProfileId(d.profileId || ""); setField((v) => v || d.profile?.domain || "Software Engineering"); setRole((v) => v || (d.profile?.domain === "Software Engineering" ? "Software Engineer" : d.profile?.domain || "Candidate")); } catch (err) { setError(err.message || "Could not analyze the PDF."); } finally { setBusy(false); } }
  async function clearResumeData() {
    setError("");
    try {
      if (profileId) {
        const response = await fetch(`/api/resumes/profiles/${encodeURIComponent(profileId)}`, { method: "DELETE" });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.error || "Could not delete the saved resume profile.");
        }
      }
      setFile(null); setKeywords(null); setProfile(null); setProfileId("");
      if (input.current) input.current.value = "";
    } catch (deleteError) {
      setError(deleteError.message || "Could not delete the saved resume profile.");
    }
  }
  async function deleteAccountData() {
    const confirmed = window.confirm("Delete all saved resume profiles and interview sessions for this account? This cannot be undone.");
    if (!confirmed) return;
    setError("");
    try {
      const response = await fetch("/api/account/data", { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not delete account data.");
      }
      setFile(null); setKeywords(null); setProfile(null); setProfileId("");
      if (input.current) input.current.value = "";
    } catch (deleteError) {
      setError(deleteError.message || "Could not delete account data.");
    }
  }
  if (studio) return <InterviewChat keywords={keywords || []} role={role || field} options={{ field, jd, mode, intensity, profile, profileId }} onBack={() => setStudio(false)} />;
  return <div className={`ninja ${dark ? "dark" : "light"}`}>
    <header className="n-top"><a className="n-brand" href="/"><span className="n-mark">✳</span> Interview<span>Ninja</span></a><div className="n-right"><span className="n-status"><i/> PRIVATE PRACTICE STUDIO</span><span className="n-account">{account.username}</span><button className="n-signout" onClick={logout}>Sign out</button><button className="n-theme" onClick={() => setDark(!dark)} aria-label="Toggle color theme">{dark ? "☼" : "☾"}</button></div></header>
    <main className="n-main"><section className="n-hero"><div><p className="n-eyebrow">CAREER PRACTICE, BUILT AROUND YOU</p><h1>Walk in ready.<br/><em>Show what you know.</em></h1><p className="n-lede">A thoughtful AI interview coach that understands your experience, your next move, and the work behind your resume.</p><div className="n-trust"><span>✦ Cross-domain coaching</span><span>◈ Five-question sessions</span><span>⌁ Actionable feedback</span></div></div><div className="n-orbit" aria-hidden="true"><div className="n-ring r1"/><div className="n-ring r2"/><div className="n-orbit-card"><small>YOUR NEXT INTERVIEW</small><strong>Clarity<br/>meets confidence.</strong><div className="n-bars"><i/><i/><i/><i/><i/></div><span>PERSONALIZED PRACTICE <b>↗</b></span></div><b className="n-orbit-dot">✳</b></div></section>
    <div className="n-columns"><section className="n-panel"><div className="n-panel-head"><div><span className="n-step">01 / YOUR PROFILE</span><h2>Start with your story</h2></div><span className="n-pdf">PDF · 5 MB MAX</span></div>
    <form onSubmit={analyze}><label className="n-upload" onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);choose(e.dataTransfer.files?.[0])}} data-drag={drag}>
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={e=>choose(e.target.files?.[0])}/><span className="n-upload-icon">↥</span><strong>{file ? file.name : "Drop your resume PDF here"}</strong><small>{file ? `${(file.size/1024).toFixed(0)} KB · ready to parse` : <>or <button type="button" onClick={()=>input.current?.click()}>browse files</button> · PDF only</>}</small>      <span className="n-local">⌑ PDF is parsed in memory; extracted profile signals are saved to your account</span>
    </label><button className="n-primary" disabled={!canPractice||!file||busy}>{busy ? <><i className="n-spinner"/> Parsing resume…</> : keywords ? "Resume analyzed ✓" : "Analyze my resume　↗"}</button>{!canPractice && <p className="n-caption">This account is read-only. Candidate accounts can upload resumes and practice interviews.</p>}{error&&<p className="n-error" role="alert">{error}</p>}</form>
    {profile && <div className="n-profile"><div className="n-panel-head"><div><span className="n-step">PROFILE SIGNALS</span><h3>Confirm your starting point</h3></div><span className="n-detected">● DETECTED</span></div><div className="n-profile-grid"><div><small>Likely field</small><b>{profile.domain}</b></div><div><small>Experience level</small><b>{profile.seniority}</b></div><div><small>Academic background</small><b>{profile.education}</b></div><div><small>Experience excerpt</small><b>{profile.experience}</b></div></div><small className="n-caption">Automated signals can be incomplete. Edit your target below to steer your session.</small></div>}
    </section>
    <aside className="n-panel n-calibrate"><div className="n-panel-head"><div><span className="n-step">02 / CALIBRATION</span><h2>Choose your next move</h2></div><span className="n-ai">✳ AI COACH</span></div><label className="n-label">TARGET FIELD<select value={field} onChange={e=>setField(e.target.value)}>{fields.map(x=><option key={x}>{x}</option>)}</select></label><label className="n-label">JOB ROLE<input value={role} onChange={e=>setRole(e.target.value)} placeholder="e.g. Product Analyst" maxLength={100}/></label><label className="n-label">JOB DESCRIPTION <span className="n-optional">OPTIONAL</span><textarea value={jd} onChange={e=>setJd(e.target.value)} maxLength={5000} placeholder="Paste a job description to focus questions on role requirements…" rows={3}/></label><div className="n-two"><label className="n-label">INTERVIEW MODE<select value={mode} onChange={e=>setMode(e.target.value)}>{modes.map(x=><option key={x}>{x}</option>)}</select></label><label className="n-label">INTENSITY<select value={intensity} onChange={e=>setIntensity(e.target.value)}>{["Warm-up","Balanced","Challenging"].map(x=><option key={x}>{x}</option>)}</select></label></div><button className="n-primary n-start" disabled={!canPractice||!keywords?.length||!role.trim()} onClick={()=>setStudio(true)}>Enter interview studio <span>↗</span></button><p className="n-disclaimer">AI coaching is for practice and education; scores are guidance, not hiring decisions.</p></aside></div>
    <section className="n-bottom"><div><span className="n-step">YOUR RESUME, IN SIGNALS</span><h3>{keywords ? `${keywords.length} strengths surfaced` : "A clearer view of your experience"}</h3><p>Skills and themes extracted from your PDF give each question a more personal starting point.</p></div><div className="n-tags">{keywords?.length ? keywords.slice(0,14).map(k=><span key={k.keyword}>{k.keyword}<small> {k.count}×</small></span>) : <span className="n-placeholder">Your skill tags appear after analysis</span>}</div></section>
    {account?.role === "admin" && <section className="n-bottom n-admin"><div><span className="n-step">ADMIN DIAGNOSTICS</span><h3>Recent account and system events</h3><p>Audit records exclude access codes, resume contents, and original filenames.</p>{adminError && <p className="n-error" role="alert">{adminError}</p>}</div><div className="n-admin-logs">{adminLogs.slice(0, 20).map((log, index) => <div key={`${log.timestamp}-${index}`}><strong>{log.event}</strong><span>{log.account || "system"} · {new Date(log.timestamp).toLocaleString()}</span><small>{log.result || log.detectedDomain || log.errorCode || ""}</small></div>)}</div></section>}
    <footer className="n-footer"><span>INTERVIEWNINJA <i>·</i> PRACTICE WITH PURPOSE</span><span>Profile signals and session history are stored to your account. <button type="button" onClick={clearResumeData}>Delete saved resume profile</button> <button type="button" onClick={deleteAccountData}>Delete all my saved data</button></span></footer></main></div>;
}
