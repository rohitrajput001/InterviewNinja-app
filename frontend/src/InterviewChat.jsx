import { useEffect, useRef, useState } from "react";

const SESSION_STORAGE_KEY = "folio-interview-session";
const scoreCriteria = [
  { key: "communication", label: "Communication & clarity" },
  { key: "strategy", label: "Approach & depth" },
  { key: "robustness", label: "Risks & robustness" },
  { key: "impact", label: "Efficiency & impact" },
  { key: "execution", label: "Execution & craft" },
];

function Mark({ children, tone = "green" }) {
  return <span className={`chat-avatar ${tone}`} aria-hidden="true">{children}</span>;
}

async function responseData(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "The interview service is unavailable. Please try again.");
  }
  return data;
}

function keywordSignature(items = []) {
  return JSON.stringify(
    items.map((item) => ({
      keyword: String(item.keyword || "").trim().toLowerCase(),
      count: Number(item.count) || 1,
    }))
  );
}

async function requestInterviewSession(keywords, role, options = {}) {
  const response = await fetch("/api/interview/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      keywords,
      role,
      field: options.field,
      jd: options.jd,
      mode: options.mode,
      intensity: options.intensity,
      profile: options.profile,
      profileId: options.profileId,
    }),
  });
  const data = await responseData(response);
  if (
    typeof data.sessionId !== "string" ||
    !Array.isArray(data.messages) ||
    !Array.isArray(data.keywords)
  ) {
    throw new Error("The interview service returned an invalid session.");
  }

  sessionStorage.setItem(SESSION_STORAGE_KEY, data.sessionId);
  return data;
}

export default function InterviewChat({ onBack, keywords = [], role = "", options = {} }) {
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState([]);
  const [scoreSummary, setScoreSummary] = useState({
    scores: [],
    totalScoreScoredByUser: 0,
    totalScoreWhichCanBeScored: 20,
    currentQuestionIndex: 0,
    questionCount: 5,
    questionTypes: [],
    hintUsage: {},
    rubricWeights: {
      communication: 4,
      strategy: 4,
      robustness: 4,
      impact: 4,
      execution: 4,
    },
    complete: false,
  });
  const [draft, setDraft] = useState("");
  const [isStarting, setIsStarting] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const [requestCount, setRequestCount] = useState(0);
  const [hintBusy, setHintBusy] = useState(false);
  const [codeDraft, setCodeDraft] = useState("");
  const [approachNotes, setApproachNotes] = useState("");
  const [language, setLanguage] = useState("JavaScript");
  const [timed, setTimed] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(30 * 60);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const messageEndRef = useRef(null);
  const textareaRef = useRef(null);
  const initializationPromiseRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function restoreOrStart() {
      const savedSessionId = sessionStorage.getItem(SESSION_STORAGE_KEY);

      if (savedSessionId) {
        try {
          const response = await fetch(`/api/interview/sessions/${encodeURIComponent(savedSessionId)}`);
          if (response.ok) {
            const data = await responseData(response);
            if (
              data.role === role && data.field === options.field && data.mode === options.mode &&
              keywordSignature(data.keywords) === keywordSignature(keywords)
            ) return data;
          }
        } catch {
          // Start a fresh session below if the saved session is no longer available.
        }
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }

      return requestInterviewSession(keywords, role, options);
    }

    if (!initializationPromiseRef.current) {
      initializationPromiseRef.current = restoreOrStart();
    }

    initializationPromiseRef.current
      .then((data) => {
        if (cancelled) return;
        setSessionId(data.sessionId);
        setMessages(data.messages);
        setScoreSummary(data);
        setRequestCount(data.scores.filter((score) => !score.skipped).length);
      })
      .catch((startError) => {
        if (!cancelled) {
          setError(startError instanceof Error ? startError.message : "Could not start the interview.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsStarting(false);
      });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending, isStarting]);

  useEffect(() => {
    if (!timed || scoreSummary.complete || isStarting || secondsRemaining <= 0) return undefined;
    const timer = window.setInterval(() => setSecondsRemaining((remaining) => Math.max(remaining - 1, 0)), 1000);
    return () => window.clearInterval(timer);
  }, [timed, scoreSummary.complete, isStarting, secondsRemaining]);

  const currentQuestionType = scoreSummary.questionTypes?.[scoreSummary.currentQuestionIndex];
  const isCodingQuestion = currentQuestionType === "coding";
  const currentHints = scoreSummary.hintUsage?.[scoreSummary.currentQuestionIndex] || [];
  const maxFor = (key) => scoreSummary.rubricWeights?.[key] ?? 4;
  const composedDraft = [draft.trim(), approachNotes.trim(), codeDraft.trim() ? `Code (${language}):\n${codeDraft.trim()}` : ""].filter(Boolean).join("\n\n");

  async function requestHint(tier) {
    if (!sessionId || hintBusy || scoreSummary.complete || currentHints.includes(tier)) return;
    setHintBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/interview/sessions/${encodeURIComponent(sessionId)}/hints`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier }),
      });
      const data = await responseData(response);
      setMessages((current) => [...current, { role: "assistant", content: `Hint ${tier}/3: ${data.hint}`, hintTier: tier }]);
      setScoreSummary((current) => ({
        ...current,
        hintUsage: { ...current.hintUsage, [current.currentQuestionIndex]: data.hintUsage },
      }));
    } catch (hintError) {
      setError(hintError instanceof Error ? hintError.message : "The hint could not be loaded.");
    } finally {
      setHintBusy(false);
    }
  }

  async function toggleHistory() {
    const nextOpen = !historyOpen;
    setHistoryOpen(nextOpen);
    if (!nextOpen) return;
    setHistoryError("");
    try {
      const response = await fetch("/api/interview/history");
      const data = await responseData(response);
      setHistory(data.sessions || []);
    } catch (historyLoadError) {
      setHistoryError(historyLoadError instanceof Error ? historyLoadError.message : "Could not load interview history.");
    }
  }

  async function restoreHistorySession(id) {
    setIsStarting(true);
    setError("");
    try {
      const response = await fetch(`/api/interview/sessions/${encodeURIComponent(id)}`);
      const data = await responseData(response);
      sessionStorage.setItem(SESSION_STORAGE_KEY, id);
      setSessionId(id);
      setMessages(data.messages);
      setScoreSummary(data);
      setRequestCount(data.scores.filter((score) => !score.skipped).length);
      setHistoryOpen(false);
    } catch (restoreError) {
      setError(restoreError instanceof Error ? restoreError.message : "Could not restore that interview.");
    } finally {
      setIsStarting(false);
    }
  }

  function downloadScorecard(format) {
    const report = {
      role,
      field: options.field,
      mode: options.mode,
      score: scoreSummary.totalScoreScoredByUser,
      possible: 100,
      scores: scoreSummary.scores,
      rubricTotals: scoreCriteria.map((criterion) => ({
        dimension: criterion.label,
        score: scoreSummary.scores.reduce((sum, item) => sum + (item.scores?.[criterion.key] || 0), 0),
        possible: scoreSummary.scores.length * maxFor(criterion.key),
      })),
    };
    const body = format === "json"
      ? JSON.stringify(report, null, 2)
      : `# InterviewNinja scorecard\n\n- Role: ${report.role}\n- Field: ${report.field}\n- Mode: ${report.mode}\n- Readiness score: ${report.score}/${report.possible}\n\n## Rubric dimensions\n${report.rubricTotals.map((item) => `- ${item.dimension}: ${item.score}/${item.possible}`).join("\n")}\n\n## Question results\n${report.scores.map((item) => `- ${item.questionTitle}: ${item.total}/20${item.skipped ? " (skipped)" : ""}`).join("\n")}\n`;
    const blob = new Blob([body], { type: format === "json" ? "application/json" : "text/markdown" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `interviewninja-scorecard.${format === "json" ? "json" : "md"}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function createSession() {
    setIsStarting(true);
    setError("");
    setMessages([]);
    setSessionId("");
    setScoreSummary({
      scores: [],
      totalScoreScoredByUser: 0,
      totalScoreWhichCanBeScored: 20,
      currentQuestionIndex: 0,
      questionCount: 5,
      questionTypes: [],
      hintUsage: {},
      rubricWeights: {
        communication: 4,
        strategy: 4,
        robustness: 4,
        impact: 4,
        execution: 4,
      },
      complete: false,
    });

    try {
      const data = await requestInterviewSession(keywords, role, options);
      setSessionId(data.sessionId);
      setMessages(data.messages);
      setScoreSummary(data);
      setRequestCount(0);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "Could not start the interview.");
    } finally {
      setIsStarting(false);
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    const message = composedDraft;
    if (message.length > 4000) return;
    await submitAnswer({ message });
  }

  async function skipQuestion() {
    await submitAnswer({ skip: true });
  }

  async function startFreshInterview() {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    await createSession();
  }

  async function submitAnswer({ message = "", skip = false }) {
    if ((!skip && !message) || !sessionId || isSending || scoreSummary.complete) return;

    setIsSending(true);
    setError("");
    try {
      const response = await fetch(
        `/api/interview/sessions/${encodeURIComponent(sessionId)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, skip }),
        }
      );
      const data = await responseData(response);
      setMessages(data.messages);
      setScoreSummary(data);
      setDraft("");
      setApproachNotes("");
      setCodeDraft("");
      setRequestCount(data.scores.filter((score) => !score.skipped).length);
      textareaRef.current?.focus();
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Your response could not be sent.");
    } finally {
      setIsSending(false);
    }
  }

  function handleComposerKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <div className="app-shell interview-shell">
      <header className="topbar">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); onBack(); }} aria-label="Back to InterviewNinja home">
          <span className="brand-mark"><span className="brand-spark">✳</span></span>
          <span>InterviewNinja<span className="brand-period">.</span></span>
        </a>
        <div className="topbar-note"><span className="live-dot" /> Career interview · {role}</div>
        <button className="topbar-link" type="button" onClick={onBack}>Resume studio <span aria-hidden="true">↗</span></button>
      </header>

      <main className="interview-page">
        <section className="interview-intro">
          <div className="eyebrow"><span className="eyebrow-line" /> Practice, with purpose</div>
          <div className="interview-title-row">
            <div>
              <h1>Think it through.<br /><span>Say it with confidence.</span></h1>
              <p>Work through five tailored {options.field || "career"} questions, one at a time. Each answer gets a score and constructive feedback against a clear 20-point rubric.</p>
            </div>
            <div className="interview-intro-mark" aria-hidden="true"><span>Q</span><i>↗</i></div>
          </div>
        </section>

        <section className="interview-workspace" aria-label="Technical interview chat">
          <aside className="interview-rail">
            <div className="rail-card rail-profile">
              <div className="interviewer-orbit"><span className="interviewer-monogram">F</span><i /><b /></div>
              <div className="rail-kicker">Your interviewer</div>
              <h2>Focused on how<br />you think.</h2>
              <p>Answer in your own words. Ask for a hint, talk through your approach, or take a moment to think.</p>
              <div className="rail-status"><span className="live-dot" /> Ready when you are</div>
            </div>

            <div className="rail-card rail-context">
              <div className="rail-kicker">{options.field || "Career"} · {options.mode || "Full Mixed Loop"}</div>
              <p className="resume-context-note">Preferred role: <strong>{role}</strong>. Resume keywords provide context for your feedback.</p>
              <div className="resume-keyword-chips">
                {keywords.slice(0, 8).map((item) => (
                  <span key={item.keyword}>{item.keyword}</span>
                ))}
              </div>
              <div className="rail-context-divider" />
              <div className="rail-kicker">Scoring · 20 points per question</div>
              <div className="rubric-list">
                {scoreCriteria.map((criterion) => (
                  <div key={criterion.key}><span>{criterion.label}</span><strong>{maxFor(criterion.key)}</strong></div>
                ))}
              </div>
              <div className="rail-context-divider" />
              <div className="rail-kicker">A better conversation</div>
              <div className="context-point"><span>01</span><p><strong>One question at a time</strong><small>Room to think before moving on.</small></p></div>
              <div className="context-point"><span>02</span><p><strong>Scores stay in view</strong><small>Each answer gets a category-by-category breakdown.</small></p></div>
              <div className="context-point"><span>03</span><p><strong>Private to your account</strong><small>Session history uses the configured server storage.</small></p></div>
            </div>
          </aside>

          <div className="chat-panel">
            <div className="chat-panel-header">
              <div className="chat-title-group">
                <Mark>F</Mark>
                <div><strong>{options.field || "Career"} interviewer</strong><span><i className="live-dot" /> {isStarting ? "Starting session" : scoreSummary.complete ? "Interview complete" : "Interview in progress"}</span></div>
              </div>
              <div className="score-progress" aria-live="polite">
                <span>Overall score</span>
                <strong>{scoreSummary.totalScoreScoredByUser} / {scoreSummary.totalScoreWhichCanBeScored}</strong>
                <small>{scoreSummary.complete ? "All questions scored" : `Question ${scoreSummary.currentQuestionIndex + 1} of ${scoreSummary.questionCount}`}</small>
              </div>
              <div className="chat-header-actions">
                {requestCount > 0 && <span className="turn-count">{requestCount} {requestCount === 1 ? "answer" : "answers"}</span>}
                <button className="new-interview-button" type="button" onClick={toggleHistory}>History</button>
                <button className="new-interview-button" type="button" onClick={startFreshInterview} disabled={isStarting || isSending}>New interview <span aria-hidden="true">↻</span></button>
              </div>
            </div>

            <div className="studio-controls">
              <div className="question-stepper" aria-label="Interview progress">
                {Array.from({ length: scoreSummary.questionCount }, (_, index) => (
                  <span key={index} className={index < scoreSummary.currentQuestionIndex ? "done" : index === scoreSummary.currentQuestionIndex && !scoreSummary.complete ? "active" : ""} title={`Question ${index + 1}`} />
                ))}
              </div>
              <span className="question-type-badge">{scoreSummary.complete ? "Session complete" : (currentQuestionType || "Question").replace("-", " ")}</span>
              <label className="timer-toggle"><input type="checkbox" checked={timed} onChange={(event) => setTimed(event.target.checked)} /> Timer</label>
              {timed && <span className={secondsRemaining < 300 ? "timer-warning" : "timer-value"}>{Math.floor(secondsRemaining / 60).toString().padStart(2, "0")}:{(secondsRemaining % 60).toString().padStart(2, "0")}</span>}
            </div>

            {historyOpen && <section className="history-panel" aria-label="Interview history">
              <div><strong>Recent interviews</strong><button type="button" onClick={() => setHistoryOpen(false)} aria-label="Close history">×</button></div>
              {historyError && <p role="alert">{historyError}</p>}
              {history.length === 0 && !historyError ? <small>No saved sessions yet.</small> : history.map((item) => (
                <button key={item.sessionId} type="button" onClick={() => restoreHistorySession(item.sessionId)}>
                  <span><strong>{item.role}</strong><small>{item.field} · {new Date(item.createdAt).toLocaleDateString()}</small></span>
                  <b>{item.totalScoreScoredByUser}/100</b>
                </button>
              ))}
            </section>}

            <div className="chat-transcript" role="log" aria-live="polite" aria-relevant="additions text">
              {isStarting && messages.length === 0 ? (
                <div className="chat-state"><span className="chat-loader" /><strong>Getting your interview ready</strong><p>Putting the first question together…</p></div>
              ) : messages.map((message, index) => (
                <article className={`chat-message ${message.role === "user" ? "from-user" : "from-interviewer"}`} key={`${index}-${message.role}`}>
                  {message.role !== "user" && <Mark>F</Mark>}
                  <div className="chat-message-body">
                    <div className="message-meta"><strong>{message.role === "user" ? "You" : "Interviewer"}</strong>{index === 0 && message.role === "assistant" && <span className="opening-tag">Opening question</span>}</div>
                    <p>{message.content}</p>
                    {message.score && (
                      <div className="answer-score">
                        <div className="answer-score-heading">
                          <strong>{message.score.questionTitle}</strong>
                          <span>{message.score.total} / 20</span>
                        </div>
                        <div className="answer-score-grid">
                          {scoreCriteria.map((criterion) => (
                            <span key={criterion.key}>
                              {criterion.label}<strong>{message.score.scores[criterion.key]} / {maxFor(criterion.key)}</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  {message.role === "user" && <Mark tone="user-mark">Y</Mark>}
                </article>
              ))}
              {isSending && <div className="chat-message from-interviewer"><Mark>F</Mark><div className="typing-bubble" aria-label="Interviewer is typing"><i /><i /><i /></div></div>}
              <div ref={messageEndRef} />
            </div>

            {error && <div className="chat-error" role="alert"><span>!</span><p>{error}</p><button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button></div>}

            {!scoreSummary.complete && <div className="hint-controls" aria-label="Progressive hints">
              <span>Need a nudge?</span>
              {[1, 2, 3].map((tier) => <button key={tier} type="button" onClick={() => requestHint(tier)} disabled={!sessionId || hintBusy || currentHints.includes(tier) || isStarting || isSending}>{["Concept", "Structure", "Edge case"][tier - 1]} {currentHints.includes(tier) ? "✓" : ""}</button>)}
              {hintBusy && <small>Preparing hint…</small>}
            </div>}

            <form className="chat-composer" onSubmit={sendMessage}>
              {isCodingQuestion && !scoreSummary.complete && <div className="code-workspace">
                <div className="code-workspace-heading"><strong>Code workspace</strong><label className="visually-hidden" htmlFor="code-language">Programming language</label><select id="code-language" value={language} onChange={(event) => setLanguage(event.target.value)}>{["JavaScript", "TypeScript", "Python", "Java", "C++", "Go"].map((item) => <option key={item}>{item}</option>)}</select></div>
                <label className="visually-hidden" htmlFor="code-answer">Your code</label>
                <textarea id="code-answer" className="code-editor" value={codeDraft} onChange={(event) => setCodeDraft(event.target.value)} placeholder="// Write your solution here; code is submitted for AI review, not executed." rows={7} maxLength={3000} />
                <label className="approach-label" htmlFor="approach-notes">Approach & think-aloud notes</label>
                <textarea id="approach-notes" className="approach-editor" value={approachNotes} onChange={(event) => setApproachNotes(event.target.value)} placeholder="Explain brute force, optimization, edge cases, and complexity…" rows={2} maxLength={2000} />
              </div>}
              <label className="visually-hidden" htmlFor="interview-reply">Your answer</label>
              <textarea
                ref={textareaRef}
                id="interview-reply"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder={isStarting ? "Preparing your first question…" : scoreSummary.complete ? "Interview complete" : "Share your approach, complexity, and code…"}
                maxLength={4000}
                rows={2}
                disabled={!sessionId || isStarting || isSending || scoreSummary.complete}
              />
              <div className="composer-footer">
                <span><kbd>Enter</kbd> to send <i /> <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line</span>
                {!scoreSummary.complete && (
                  <button className="skip-question-button" type="button" onClick={skipQuestion} disabled={!sessionId || isStarting || isSending}>
                    Skip question
                  </button>
                )}
                <button className="send-button" type="submit" disabled={!composedDraft || composedDraft.length > 4000 || !sessionId || isStarting || isSending} aria-label="Send answer">
                  {isSending ? <span className="chat-loader" /> : <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12 20 4l-5 16-3-6-8-2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="m12 14 4-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>}
                </button>
              </div>
              <div className={`character-count${composedDraft.length > 3600 ? " near-limit" : ""}`}>{composedDraft.length.toLocaleString()} / 4,000</div>
            </form>

            {scoreSummary.complete && <section className="career-scorecard">
              <div><span className="rail-kicker">CAREER READINESS</span><strong>{scoreSummary.totalScoreScoredByUser}<small>/100</small></strong><p>Practice score for {role} · {options.field}</p></div>
              <div className="scorecard-rubric">{scoreCriteria.map((criterion) => {
                const total = scoreSummary.scores.reduce((sum, item) => sum + (item.scores?.[criterion.key] || 0), 0);
                const maximum = scoreSummary.scores.length * maxFor(criterion.key);
                return <div key={criterion.key}><span>{criterion.label}</span><b>{total}/{maximum}</b><i><em style={{ width: `${maximum ? total / maximum * 100 : 0}%` }} /></i></div>;
              })}</div>
              <svg className="scorecard-radar" viewBox="0 0 160 160" role="img" aria-label="Rubric dimension radar chart">
                <polygon points="80,14 142.7,59.6 118.8,133.4 41.2,133.4 17.3,59.6" />
                <polygon className="scorecard-radar-value" points={scoreCriteria.map((criterion, index) => {
                  const angle = (Math.PI * 2 * index) / scoreCriteria.length - Math.PI / 2;
                  const maximum = maxFor(criterion.key);
                  const total = scoreSummary.scores.reduce((sum, item) => sum + (item.scores?.[criterion.key] || 0), 0);
                  const ratio = maximum && scoreSummary.scores.length ? total / (maximum * scoreSummary.scores.length) : 0;
                  const radius = 62 * Math.max(0, Math.min(1, ratio));
                  return `${80 + Math.cos(angle) * radius},${80 + Math.sin(angle) * radius}`;
                }).join(" ")} />
              </svg>
              <div className="scorecard-actions"><button type="button" onClick={() => downloadScorecard("md")}>Export Markdown</button><button type="button" onClick={() => downloadScorecard("json")}>Export JSON</button></div>
            </section>}
          </div>
        </section>

        <footer className="interview-footer"><span>Take a breath. Take your time.</span><span>Interview context stays active for this session.</span></footer>
      </main>
    </div>
  );
}
