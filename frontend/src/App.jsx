import { useRef, useState } from "react";
import InterviewChat from "./InterviewChat.jsx";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function Icon({ name, size = 20 }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  if (name === "sparkle") {
    return <svg {...common}><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></svg>;
  }
  if (name === "file") {
    return <svg {...common}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></svg>;
  }
  if (name === "shield") {
    return <svg {...common}><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></svg>;
  }
  if (name === "arrow") {
    return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
  }
  if (name === "close") {
    return <svg {...common}><path d="m18 6-12 12M6 6l12 12" /></svg>;
  }
  if (name === "check") {
    return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
  }
  return <svg {...common}><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M5 17v3h14v-3" /></svg>;
}

function formatFileSize(bytes) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function App() {
  const fileInputRef = useRef(null);
  const [activeView, setActiveView] = useState("resume");
  const [file, setFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [keywords, setKeywords] = useState(null);
  const [preferredRole, setPreferredRole] = useState("");
  const [error, setError] = useState("");

  function selectFile(candidate) {
    if (isUploading) return;
    setError("");
    setKeywords(null);

    if (!candidate) {
      setFile(null);
      return;
    }
    if (!candidate.name.toLowerCase().endsWith(".pdf")) {
      setFile(null);
      setError("Please choose a PDF file.");
      return;
    }
    if (candidate.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("This file is larger than 5 MB. Choose a smaller PDF.");
      return;
    }

    setFile(candidate);
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    selectFile(event.dataTransfer.files?.[0]);
  }

  function clearFile() {
    if (isUploading) return;
    setFile(null);
    setKeywords(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!file || isUploading) return;

    const formData = new FormData();
    formData.append("resume", file);
    setIsUploading(true);
    setError("");
    setKeywords(null);

    try {
      const response = await fetch("/api/resumes/keywords", {
        method: "POST",
        body: formData,
      });
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok) {
        const message =
          data && typeof data.error === "string"
            ? data.error
            : "We couldn’t analyze this resume. Please try again.";
        throw new Error(message);
      }
      if (
        !data ||
        !Array.isArray(data.keywords) ||
        !data.keywords.every(
          (item) =>
            item &&
            typeof item.keyword === "string" &&
            Number.isInteger(item.count) &&
            item.count > 0
        )
      ) {
        throw new Error("The server returned an invalid keyword list.");
      }

      setKeywords(data.keywords);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Something went wrong while uploading your resume."
      );
    } finally {
      setIsUploading(false);
    }
  }

  if (activeView === "interview") {
    return <InterviewChat keywords={keywords || []} role={preferredRole.trim()} onBack={() => setActiveView("resume")} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Point Extractor home">
          <span className="brand-mark"><Icon name="sparkle" size={21} /></span>
          <span>Point Extractor</span>
        </a>
        <div className="topbar-note"><span className="live-dot" /> Resume keyword studio</div>
        <nav className="topbar-actions" aria-label="Main navigation">
          <button
            className="topbar-link"
            type="button"
            onClick={() => setActiveView("interview")}
            disabled={!keywords?.length || !preferredRole.trim()}
            title={keywords?.length && preferredRole.trim() ? "Start an interview based on your resume and preferred role" : "Analyze a resume and enter your preferred role to start an interview"}
          >Technical interview <Icon name="arrow" size={15} /></button>
          <a className="topbar-link" href="#how-it-works">How it works</a>
        </nav>
      </header>

      <main className="page-content">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> A sharper way to be seen</div>
            <h1>Your experience,<br /><span>in focus.</span></h1>
            <p className="hero-description">
              Find the skills and strengths already in your story. Upload your resume and choose your preferred SDE role to start a scored technical interview.
            </p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="art-paper">
              <div className="paper-top"><span /><span /><span /></div>
              <div className="paper-avatar" />
              <div className="paper-name" />
              <div className="paper-title" />
              <div className="paper-rule" />
              <div className="paper-line line-wide" />
              <div className="paper-line" />
              <div className="paper-line line-short" />
              <div className="paper-tags"><i /><i /><i /></div>
            </div>
            <div className="art-sparkle sparkle-a"><Icon name="sparkle" size={22} /></div>
            <div className="art-sparkle sparkle-b"><Icon name="sparkle" size={16} /></div>
            <div className="art-pill">A little more you <span>✦</span></div>
          </div>
        </section>

        <section className="workspace" aria-label="Resume keyword extraction">
          <form className="upload-card" onSubmit={handleSubmit}>
            <div className="card-heading">
              <div>
                <div className="section-kicker">01 <span>·</span> Add your resume</div>
                <h2>Start with your story</h2>
              </div>
              <div className="pdf-badge">PDF <span>↗</span></div>
            </div>

            <label className="role-field" htmlFor="preferred-role">
              <span>Preferred SDE role</span>
              <input
                id="preferred-role"
                type="text"
                value={preferredRole}
                maxLength={100}
                placeholder="e.g. Backend Engineer"
                onChange={(event) => setPreferredRole(event.target.value)}
              />
            </label>

            <div
              className={`dropzone${isDragging ? " is-dragging" : ""}${file ? " has-file" : ""}`}
              onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false);
              }}
              onDrop={handleDrop}
            >
              <input
                ref={fileInputRef}
                className="visually-hidden"
                id="resume-file"
                type="file"
                accept="application/pdf,.pdf"
                disabled={isUploading}
                onChange={(event) => selectFile(event.target.files?.[0])}
              />
              {file ? (
                <div className="selected-file">
                  <div className="file-icon"><Icon name="file" size={23} /></div>
                  <div className="file-details">
                    <strong title={file.name}>{file.name}</strong>
                    <span>{formatFileSize(file.size)} <i /> Ready to analyze</span>
                  </div>
                  <button className="icon-button" type="button" onClick={clearFile} disabled={isUploading} aria-label="Remove selected file">
                    <Icon name="close" size={18} />
                  </button>
                </div>
              ) : (
                <label className="dropzone-prompt" htmlFor="resume-file">
                  <span className="upload-icon"><Icon name="upload" size={23} /></span>
                  <span className="dropzone-title">Drop your resume here</span>
                  <span className="dropzone-subtitle">or <span className="browse-link">browse files</span> from your device</span>
                  <span className="file-limit">PDF only <i /> Up to 5 MB</span>
                </label>
              )}
            </div>

            {error && <div className="error-message" role="alert">{error}</div>}

            <div className="upload-footer">
              <div className="privacy-note"><Icon name="shield" size={17} /><span>Private by design<br /><small>Your file is processed in memory and not saved.</small></span></div>
                <button className="analyze-button" type="submit" disabled={!file || isUploading}>
                {isUploading ? <><span className="spinner" /> Reading resume</> : <>Find my keywords <Icon name="arrow" size={17} /></>}
              </button>
            </div>
          </form>

          <aside className="guide-card" id="how-it-works">
            <div className="guide-icon"><Icon name="sparkle" size={20} /></div>
            <div className="section-kicker">A thoughtful first pass</div>
            <h2>More signal.<br />Less guesswork.</h2>
            <p>We’ll scan your resume, then use its skills and your preferred SDE role to shape a five-question interview scored against a clear 20-point rubric.</p>
            <div className="guide-divider" />
            <div className="guide-steps">
              <div><span>1</span><p><strong>Upload a PDF</strong><small>One file, up to 5 MB</small></p></div>
              <div><span>2</span><p><strong>We read the text</strong><small>No file is stored</small></p></div>
            <div><span>3</span><p><strong>See your keywords</strong><small>Ranked by frequency</small></p></div>
            </div>
          </aside>
        </section>

        <section className={`results-card${keywords ? " results-ready" : ""}`} aria-live="polite">
          <div className="results-heading">
            <div>
              <div className="section-kicker">02 <span>·</span> Your keyword snapshot</div>
              <h2>{keywords ? "The words that stand out" : "Your strengths, made visible"}</h2>
            </div>
            {keywords && <span className="result-count">{keywords.length} {keywords.length === 1 ? "keyword" : "keywords"} found</span>}
          </div>

          {isUploading ? (
            <div className="results-empty"><div className="loading-orbit"><Icon name="sparkle" size={22} /></div><p>Finding the signal in your story…</p></div>
          ) : keywords === null ? (
            <div className="results-empty"><div className="empty-mark"><Icon name="sparkle" size={22} /></div><p>Your keyword snapshot will appear here after your resume is analyzed.</p></div>
          ) : keywords.length === 0 ? (
            <div className="results-empty"><div className="empty-mark"><Icon name="file" size={21} /></div><p>We couldn’t find any keywords in this resume. Try a PDF with selectable text.</p></div>
          ) : (
            <div className="keyword-list">
              {keywords.map((item, index) => (
                <div className="keyword-chip" key={`${item.keyword}-${index}`}>
                  <span className="keyword-rank">{String(index + 1).padStart(2, "0")}</span>
                  <span className="keyword-name">{item.keyword}</span>
                  <span className="keyword-frequency">{item.count}<small>×</small></span>
                </div>
              ))}
            </div>
          )}
          <div className="results-footnote"><span className="footnote-dot" /> A useful starting point, shaped by the words you use most.</div>
        </section>

        <footer className="page-footer"><span>Point Extractor <span className="brand-period">·</span> your experience, thoughtfully gathered</span><span>PDF resumes up to 5 MB</span></footer>
      </main>
    </div>
  );
}
