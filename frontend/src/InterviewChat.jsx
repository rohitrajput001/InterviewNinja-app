import { useEffect, useRef, useState } from "react";

const SESSION_STORAGE_KEY = "folio-interview-session";
const scoreCriteria = [
  { key: "communication", label: "Communication", maximum: 3 },
  { key: "bruteForce", label: "Brute force", maximum: 4 },
  { key: "optimized", label: "Optimized approach", maximum: 5 },
  { key: "edgeCases", label: "Edge cases", maximum: 2 },
  { key: "complexity", label: "Complexity", maximum: 2 },
  { key: "code", label: "Code", maximum: 4 },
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

async function requestInterviewSession(keywords, role) {
  const response = await fetch("/api/interview/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ keywords, role }),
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

export default function InterviewChat({ onBack, keywords = [], role = "" }) {
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState([]);
  const [scoreSummary, setScoreSummary] = useState({
    scores: [],
    totalScoreScoredByUser: 0,
    totalScoreWhichCanBeScored: 20,
    currentQuestionIndex: 0,
    questionCount: 5,
    complete: false,
  });
  const [draft, setDraft] = useState("");
  const [isStarting, setIsStarting] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const [requestCount, setRequestCount] = useState(0);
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
              data.role === role &&
              keywordSignature(data.keywords) === keywordSignature(keywords)
            ) return data;
            fetch(`/api/interview/sessions/${encodeURIComponent(savedSessionId)}`, { method: "DELETE" }).catch(() => {});
          }
        } catch {
          // Start a fresh session below if the saved session is no longer available.
        }
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }

      return requestInterviewSession(keywords, role);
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

  async function createSession() {
    setIsStarting(true);
    setError("");
    setMessages([]);
    setSessionId("");

    try {
      const data = await requestInterviewSession(keywords, role);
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
    const message = draft.trim();
    if (message.length > 4000) return;
    await submitAnswer({ message });
  }

  async function skipQuestion() {
    await submitAnswer({ skip: true });
  }

  async function startFreshInterview() {
    if (sessionId) {
      fetch(`/api/interview/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }).catch(() => {});
    }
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
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); onBack(); }} aria-label="Back to Folio home">
          <span className="brand-mark"><span className="brand-spark">✳</span></span>
          <span>Point Extractor<span className="brand-period">.</span></span>
        </a>
        <div className="topbar-note"><span className="live-dot" /> Technical interview · {role}</div>
        <button className="topbar-link" type="button" onClick={onBack}>Resume studio <span aria-hidden="true">↗</span></button>
      </header>

      <main className="interview-page">
        <section className="interview-intro">
          <div className="eyebrow"><span className="eyebrow-line" /> Practice, with purpose</div>
          <div className="interview-title-row">
            <div>
              <h1>Think it through.<br /><span>Say it with confidence.</span></h1>
              <p>Work through five SDE coding questions, one at a time. Each answer gets a score and constructive feedback against the same 20-point rubric.</p>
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
              <div className="rail-kicker">Resume keyword focus</div>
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
                  <div key={criterion.key}><span>{criterion.label}</span><strong>{criterion.maximum}</strong></div>
                ))}
              </div>
              <div className="rail-context-divider" />
              <div className="rail-kicker">A better conversation</div>
              <div className="context-point"><span>01</span><p><strong>One question at a time</strong><small>Room to think before moving on.</small></p></div>
              <div className="context-point"><span>02</span><p><strong>Scores stay in view</strong><small>Each answer gets a category-by-category breakdown.</small></p></div>
              <div className="context-point"><span>03</span><p><strong>Private to this session</strong><small>Transcript is held in server memory.</small></p></div>
            </div>
          </aside>

          <div className="chat-panel">
            <div className="chat-panel-header">
              <div className="chat-title-group">
                <Mark>F</Mark>
                <div><strong>Technical interviewer</strong><span><i className="live-dot" /> {isStarting ? "Starting session" : scoreSummary.complete ? "Interview complete" : "Interview in progress"}</span></div>
              </div>
              <div className="score-progress" aria-live="polite">
                <span>Overall score</span>
                <strong>{scoreSummary.totalScoreScoredByUser} / {scoreSummary.totalScoreWhichCanBeScored}</strong>
                <small>{scoreSummary.complete ? "All questions scored" : `Question ${scoreSummary.currentQuestionIndex + 1} of ${scoreSummary.questionCount}`}</small>
              </div>
              <div className="chat-header-actions">
                {requestCount > 0 && <span className="turn-count">{requestCount} {requestCount === 1 ? "answer" : "answers"}</span>}
                <button className="new-interview-button" type="button" onClick={startFreshInterview} disabled={isStarting || isSending}>New interview <span aria-hidden="true">↻</span></button>
              </div>
            </div>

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
                              {criterion.label}<strong>{message.score.scores[criterion.key]} / {criterion.maximum}</strong>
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

            <form className="chat-composer" onSubmit={sendMessage}>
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
                <button className="send-button" type="submit" disabled={!draft.trim() || !sessionId || isStarting || isSending} aria-label="Send answer">
                  {isSending ? <span className="chat-loader" /> : <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12 20 4l-5 16-3-6-8-2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="m12 14 4-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>}
                </button>
              </div>
              <div className={`character-count${draft.length > 3600 ? " near-limit" : ""}`}>{draft.length.toLocaleString()} / 4,000</div>
            </form>
          </div>
        </section>

        <footer className="interview-footer"><span>Take a breath. Take your time.</span><span>Interview context stays active for this session.</span></footer>
      </main>
    </div>
  );
}
