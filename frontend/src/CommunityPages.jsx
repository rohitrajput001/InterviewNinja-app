import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import "./community.css";

const api = axios.create({ withCredentials: true });

const toolkit = [
  "Pytest",
  "Jest",
  "Node test runner",
  "k6 load testing",
  "static typing",
  "Git & GitHub",
  "React",
  "Vite",
  "React Router",
  "Bootstrap",
  "Axios",
];

const projectPoints = [
  "Built a MERN app with explore, likes, comments, follows, and profiles, behind a protected-route React client.",
  "Hardened the REST API with JWT auth, bcrypt hashing, Helmet, CORS allow-listing, rate limiting, and health/readiness probes.",
  "Verified with backend and frontend test suites plus a k6 load test on the posts endpoints.",
];

function Brand({ light = false }) {
  return <Link className={`site-brand${light ? " site-brand-light" : ""}`} to="/" aria-label="InterviewNinja home">
    <span aria-hidden="true">✳</span> InterviewNinja
  </Link>;
}

function PublicNav() {
  return <header className="site-nav">
    <Brand />
    <nav aria-label="Main navigation">
      <Link to="/design-preview">Design directions</Link>
      <Link to="/login">Log in</Link>
      <Link className="site-nav-cta" to="/signup">Create account <span aria-hidden="true">↗</span></Link>
    </nav>
  </header>;
}

export function HomePage() {
  return <main className="home-page">
    <PublicNav />
    <section className="home-hero">
      <div className="home-hero-copy">
        <p className="eyebrow"><span /> PRACTICE WITH PURPOSE</p>
        <h1>Make room for<br /><em>your next answer.</em></h1>
        <p className="home-lede">A calmer place to prepare for interviews, sharpen your story, and learn alongside other people doing the work.</p>
        <div className="home-actions">
          <Link className="button button-dark" to="/signup">Start practicing <span aria-hidden="true">↗</span></Link>
          <Link className="text-link" to="/login">I have an account <span aria-hidden="true">→</span></Link>
        </div>
        <p className="home-note">Private practice. Human progress.</p>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="hero-art-ring hero-art-ring-one" />
        <div className="hero-art-ring hero-art-ring-two" />
        <div className="hero-note-card">
          <span className="hero-note-index">01 — YOUR STORY</span>
          <span className="hero-note-line" />
          <span className="hero-note-line short" />
          <span className="hero-note-mark">✳</span>
        </div>
        <span className="hero-orbit-label">A little more ready</span>
      </div>
    </section>
    <section className="home-principles" aria-label="How InterviewNinja helps">
      <article><span>01</span><h2>Start with what you know</h2><p>Bring your experience into practice and shape a session around the role ahead.</p></article>
      <article><span>02</span><h2>Practice at your pace</h2><p>Build clarity one thoughtful question at a time, without the pressure of a real interview.</p></article>
      <article><span>03</span><h2>Keep growing together</h2><p>Share lessons and encouragement with a community of people preparing for their next step.</p></article>
    </section>
    <section className="home-join">
      <div><p className="eyebrow">YOUR NEXT STEP, ON YOUR TERMS</p><h2>Confidence is something you can practice.</h2></div>
      <Link className="button button-outline" to="/signup">Find your footing <span aria-hidden="true">↗</span></Link>
    </section>
    <footer className="site-footer"><Brand /><span>INTERVIEWNINJA <i>·</i> PRACTICE WITH PURPOSE</span><Link to="/design-preview">Explore design directions</Link></footer>
  </main>;
}

export function DesignPreview() {
  return <main className="preview-page">
    <PublicNav />
    <section className="preview-intro">
      <p className="eyebrow"><span /> TWO ORIGINAL DIRECTIONS</p>
      <h1>One practice space.<br /><em>Two ways to enter.</em></h1>
      <p>These are locally designed InterviewNinja concepts: one begins with focused, guided practice; the other puts shared learning at the center.</p>
    </section>
    <section className="direction direction-studio" aria-labelledby="studio-led-title">
      <div className="direction-copy">
        <p className="eyebrow">DIRECTION 01 / FOCUSED PREPARATION</p>
        <h2 id="studio-led-title">Studio-led</h2>
        <p>A quiet, considered starting point for shaping your story, setting an interview goal, and moving into practice when you feel ready.</p>
        <Link className="text-link" to="/signup">Try the practice space <span aria-hidden="true">→</span></Link>
      </div>
      <div className="direction-art studio-art" aria-label="Decorative illustration of a guided practice workspace">
        <div className="studio-art-window"><span>YOUR PRACTICE PLAN</span><strong>Find your<br />clear answer.</strong><i /><i /><i /><b>READY WHEN YOU ARE ↗</b></div>
        <span className="studio-art-label">A place to focus</span>
      </div>
    </section>
    <section className="direction direction-community" aria-labelledby="community-led-title">
      <div className="direction-art community-art" aria-label="Decorative illustration of connected conversation shapes">
        <div className="community-orbit orbit-a" /><div className="community-orbit orbit-b" />
        <span className="community-shape shape-a" /><span className="community-shape shape-b" /><span className="community-shape shape-c" />
        <div className="community-art-caption">LEARN OUT LOUD<br /><b>At your own pace.</b></div>
      </div>
      <div className="direction-copy">
        <p className="eyebrow">DIRECTION 02 / SHARED MOMENTUM</p>
        <h2 id="community-led-title">Community-led</h2>
        <p>A welcoming front door for sharing useful reflections, finding encouragement, and learning from real conversations.</p>
        <Link className="text-link" to="/signup">Join the conversation <span aria-hidden="true">→</span></Link>
      </div>
    </section>
    <section className="toolkit-section" aria-labelledby="toolkit-title">
      <div className="toolkit-heading"><p className="eyebrow">TOOLS &amp; TECHNOLOGIES</p><h2 id="toolkit-title">A practical toolkit.</h2><p>Tools and technologies in your toolkit.</p></div>
      <ul className="toolkit-list">{toolkit.map((item, index) => <li key={item}><span>{String(index + 1).padStart(2, "0")}</span>{item}</li>)}</ul>
    </section>
    <section className="project-highlight">
      <div><p className="eyebrow">SEPARATE PROJECT SHOWCASE</p><h2>MERN social app</h2><p className="project-stack-note">Project summary supplied by you; separate from InterviewNinja’s current React, Express, and PostgreSQL stack.</p></div>
      <ul className="project-points">{projectPoints.map((point) => <li key={point}>{point}</li>)}</ul>
    </section>
    <footer className="site-footer"><Brand /><span>INTERVIEWNINJA <i>·</i> ORIGINAL DESIGN DIRECTIONS</span><Link to="/">Back to homepage</Link></footer>
  </main>;
}

function getErrorMessage(error, fallback) {
  return error.response?.data?.error || error.message || fallback;
}

function CommunityHeader({ account, onLogout }) {
  const [logoutError, setLogoutError] = useState("");

  async function signOut() {
    setLogoutError("");
    try {
      await onLogout();
    } catch (error) {
      setLogoutError(getErrorMessage(error, "Could not sign out. Please try again."));
    }
  }

  return <header className="community-nav">
    <Brand />
    <nav aria-label="Member navigation">
      <Link to="/community" aria-current="page">Community</Link>
      <Link to="/interview">Interview practice</Link>
      <Link className="community-profile-link" to={`/profile/${encodeURIComponent(account.username)}`} aria-label={`View ${account.username}'s profile`}>
        <span className="avatar avatar-small">{account.username.slice(0, 1).toUpperCase()}</span><span>{account.username}</span>
      </Link>
      <button type="button" className="quiet-button" onClick={signOut}>Sign out</button>
    </nav>
    {logoutError && <p className="community-error" role="alert">{logoutError}</p>}
  </header>;
}

function PostCard({ post, account, following, followBusy, likeBusy, onFollow, onLike, onComment }) {
  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState([]);
  const [commentsVisible, setCommentsVisible] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentError, setCommentError] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const ownPost = post.author.username === account.username;

  async function toggleComments() {
    if (commentsVisible) {
      setCommentsVisible(false);
      return;
    }
    setCommentsVisible(true);
    if (comments.length || commentsLoading) return;
    setCommentsLoading(true);
    setCommentError("");
    try {
      const { data } = await api.get(`/api/community/posts/${encodeURIComponent(post.id)}/comments`);
      setComments(data.comments || []);
    } catch (error) {
      setCommentError(getErrorMessage(error, "Comments could not be loaded."));
    } finally {
      setCommentsLoading(false);
    }
  }

  async function submitComment(event) {
    event.preventDefault();
    if (!commentText.trim() || commentBusy) return;
    setCommentBusy(true);
    setCommentError("");
    try {
      const { data } = await api.post(`/api/community/posts/${encodeURIComponent(post.id)}/comments`, { content: commentText });
      setComments((current) => [...current, data.comment]);
      setCommentsVisible(true);
      setCommentText("");
      onComment(post.id);
    } catch (error) {
      setCommentError(getErrorMessage(error, "Your comment could not be sent."));
    } finally {
      setCommentBusy(false);
    }
  }

  return <article className="post-card">
    <header className="post-author">
      <span className="avatar">{post.author.displayName?.slice(0, 1).toUpperCase() || post.author.username.slice(0, 1).toUpperCase()}</span>
      <div className="post-author-copy">
        <Link to={`/profile/${encodeURIComponent(post.author.username)}`} aria-label={`View ${post.author.username}'s profile`}>
          {post.author.displayName || post.author.username}
        </Link>
        <span>@{post.author.username} <i>·</i> {new Date(post.createdAt).toLocaleDateString()}</span>
      </div>
      {!ownPost && <button className={`follow-button${following ? " is-following" : ""}`} type="button" disabled={followBusy} onClick={() => onFollow(post.author.username)}>
        {following ? `Following ${post.author.username}` : `Follow ${post.author.username}`}
      </button>}
    </header>
    <p className="post-content">{post.content}</p>
    <div className="post-actions">
      <button type="button" className="post-action" onClick={() => onLike(post.id)} disabled={likeBusy} aria-label={post.likedByViewer ? "Unlike post" : "Like post"}>
        <span aria-hidden="true">{post.likedByViewer ? "♥" : "♡"}</span> {post.likedByViewer ? "Unlike post" : "Like post"} <span className="action-count">{post.likesCount}</span>
      </button>
      <button type="button" className="post-action" onClick={toggleComments} aria-expanded={commentsVisible}>
        <span aria-hidden="true">↳</span> {commentsVisible ? "Hide comments" : "View comments"} <span className="action-count">{post.commentsCount}</span>
      </button>
    </div>
    {commentsVisible && <div className="post-comments" aria-label="Post comments">
      {commentsLoading && <p className="inline-status" role="status">Loading comments…</p>}
      {!commentsLoading && comments.length === 0 && <p className="inline-status">No comments yet. Start the conversation.</p>}
      {comments.map((comment) => <div className="comment-row" key={comment.id}>
        <span className="comment-author">{comment.author.displayName || comment.author.username}</span>
        <p>{comment.content}</p>
      </div>)}
    </div>}
    <form className="comment-form" onSubmit={submitComment}>
      <label className="visually-hidden" htmlFor={`comment-${post.id}`}>Write a comment</label>
      <input id={`comment-${post.id}`} value={commentText} maxLength={500} onChange={(event) => setCommentText(event.target.value)} placeholder="Write a comment…" />
      <button type="submit" disabled={commentBusy || !commentText.trim()}>{commentBusy ? "Sending…" : "Send comment"}</button>
    </form>
    {commentError && <p className="community-error compact-error" role="alert">{commentError}</p>}
  </article>;
}

export function CommunityPage({ account, onLogout }) {
  const [scope, setScope] = useState("explore");
  const [posts, setPosts] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [following, setFollowing] = useState({});
  const [busyFollows, setBusyFollows] = useState({});
  const [busyLikes, setBusyLikes] = useState({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setPosts([]);
    setFollowing({});
    api.get("/api/community/feed", { params: { scope } })
      .then(({ data }) => {
        if (!active) return;
        const feedPosts = data.posts || [];
        setPosts(feedPosts);
        const authors = [...new Set(feedPosts
          .map((post) => post.author.username)
          .filter((username) => username.toLowerCase() !== account.username.toLowerCase()))];
        Promise.all(authors.map(async (username) => {
          const response = await api.get(`/api/community/users/${encodeURIComponent(username)}`);
          return [username, Boolean(response.data.profile.viewerFollows)];
        })).then((statuses) => {
          if (active) setFollowing(Object.fromEntries(statuses));
        }).catch(() => {
          if (active) setError("Posts loaded, but follow status could not be refreshed. Please reload to try again.");
        });
      })
      .catch((requestError) => { if (active) setError(getErrorMessage(requestError, "The community feed could not be loaded.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [scope]);

  async function publishPost(event) {
    event.preventDefault();
    if (!draft.trim() || publishing) return;
    setPublishing(true);
    setError("");
    try {
      const { data } = await api.post("/api/community/posts", { content: draft });
      setPosts((current) => [data.post, ...current.filter((post) => post.id !== data.post.id)]);
      setDraft("");
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Your post could not be published."));
    } finally {
      setPublishing(false);
    }
  }

  async function toggleLike(postId) {
    if (busyLikes[postId]) return;
    const post = posts.find((item) => item.id === postId);
    if (!post) return;
    setBusyLikes((current) => ({ ...current, [postId]: true }));
    setError("");
    try {
      await api.request({
        method: post.likedByViewer ? "DELETE" : "PUT",
        url: `/api/community/posts/${encodeURIComponent(postId)}/like`,
      });
      setPosts((current) => current.map((item) => item.id === postId ? {
        ...item,
        likedByViewer: !item.likedByViewer,
        likesCount: Math.max(0, item.likesCount + (item.likedByViewer ? -1 : 1)),
      } : item));
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Your reaction could not be saved."));
    } finally {
      setBusyLikes((current) => ({ ...current, [postId]: false }));
    }
  }

  async function toggleFollow(username) {
    const isFollowing = Boolean(following[username]);
    if (busyFollows[username]) return;
    setBusyFollows((current) => ({ ...current, [username]: true }));
    setError("");
    try {
      await api.request({
        method: isFollowing ? "DELETE" : "PUT",
        url: `/api/community/users/${encodeURIComponent(username)}/follow`,
      });
      setFollowing((current) => ({ ...current, [username]: !isFollowing }));
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Your follow preference could not be saved."));
    } finally {
      setBusyFollows((current) => ({ ...current, [username]: false }));
    }
  }

  function commentAdded(postId) {
    setPosts((current) => current.map((post) => post.id === postId ? { ...post, commentsCount: post.commentsCount + 1 } : post));
  }

  return <main className="member-page">
    <CommunityHeader account={account} onLogout={onLogout} />
    <section className="community-intro">
      <p className="eyebrow"><span /> THE INTERVIEWNINJA COMMUNITY</p>
      <h1>Progress grows<br /><em>when we share.</em></h1>
      <p>A thoughtful space for interview reflections, useful lessons, and encouragement. Bring your own experience; learn at your own pace.</p>
    </section>
    <div className="community-layout">
      <section className="feed-column" aria-label="Community feed">
        <form className="composer-card" onSubmit={publishPost}>
          <label htmlFor="community-post">Share a thought</label>
          <textarea id="community-post" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} placeholder="What have you learned while preparing?" rows={4} />
          <div className="composer-footer"><span>{draft.length}/2000</span><button className="button button-dark" type="submit" disabled={publishing || !draft.trim()}>{publishing ? "Publishing…" : "Publish post"} <span aria-hidden="true">↗</span></button></div>
        </form>
        <div className="feed-toolbar">
          <div><p className="eyebrow">CONVERSATIONS</p><h2>Your community, in motion.</h2></div>
          <div className="feed-tabs" role="group" aria-label="Choose feed">
            <button type="button" aria-pressed={scope === "explore"} onClick={() => setScope("explore")}>Explore</button>
            <button type="button" aria-pressed={scope === "following"} onClick={() => setScope("following")}>Following</button>
          </div>
        </div>
        {error && <p className="community-error" role="alert">{error}</p>}
        {loading && <p className="feed-state" role="status">Loading community posts…</p>}
        {!loading && !error && posts.length === 0 && <section className="feed-empty"><span aria-hidden="true">✳</span><h3>No posts here yet.</h3><p>This feed is waiting for its first conversation. Share a reflection or explore again later.</p></section>}
        {!loading && posts.map((post) => <PostCard
          key={post.id}
          post={post}
          account={account}
          following={Boolean(following[post.author.username])}
          followBusy={Boolean(busyFollows[post.author.username])}
          likeBusy={Boolean(busyLikes[post.id])}
          onFollow={toggleFollow}
          onLike={toggleLike}
          onComment={commentAdded}
        />)}
      </section>
      <aside className="community-aside">
        <div className="aside-card">
          <p className="eyebrow">YOUR PRACTICE</p><h2>Keep building<br />your story.</h2>
          <p>Interview practice and community learning sit side by side. Pick up where your preparation needs you.</p>
          <Link className="text-link" to="/interview">Open interview practice <span aria-hidden="true">→</span></Link>
        </div>
        <div className="aside-card aside-note"><span>✳</span><p>Good preparation is more than an answer. It's the confidence to make your experience understood.</p></div>
      </aside>
    </div>
    <footer className="member-footer"><Brand /><span>Your profile keeps contact details private.</span></footer>
  </main>;
}

export function ProfilePage({ username, account, onLogout }) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const isOwnProfile = account.username.toLowerCase() === username.toLowerCase();

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get(`/api/community/users/${encodeURIComponent(username)}`);
      setProfile(data.profile);
      setDisplayName(data.profile.displayName || "");
      setBio(data.profile.bio || "");
      setFollowing(Boolean(data.profile.viewerFollows));
    } catch (requestError) {
      setError(getErrorMessage(requestError, "This profile could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const { data } = await api.put("/api/community/me/profile", { displayName, bio });
      setProfile((current) => ({ ...current, ...data.profile }));
      setEditing(false);
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Your profile could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function toggleFollow() {
    setFollowBusy(true);
    setError("");
    try {
      await api.request({
        method: following ? "DELETE" : "PUT",
        url: `/api/community/users/${encodeURIComponent(username)}/follow`,
      });
      setFollowing((current) => !current);
      setProfile((current) => ({ ...current, viewerFollows: !following, followersCount: current.followersCount + (following ? -1 : 1) }));
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Your follow preference could not be saved."));
    } finally {
      setFollowBusy(false);
    }
  }

  return <main className="member-page profile-page">
    <CommunityHeader account={account} onLogout={onLogout} />
    <div className="profile-content">
      <button className="back-link" type="button" onClick={() => navigate("/community")}>← Back to community</button>
      {loading && <p className="feed-state" role="status">Loading profile…</p>}
      {error && <p className="community-error" role="alert">{error}</p>}
      {!loading && profile && <section className="profile-card">
        <div className="profile-card-top"><span className="avatar avatar-large">{(profile.displayName || profile.username).slice(0, 1).toUpperCase()}</span>
          <div><p className="eyebrow">COMMUNITY PROFILE</p><h1>{profile.displayName || profile.username}</h1><p className="profile-handle">@{profile.username}</p></div>
          {isOwnProfile
            ? <button className="button button-outline" type="button" onClick={() => setEditing((current) => !current)}>{editing ? "Cancel editing" : "Edit profile"}</button>
            : <button className={`follow-button${following ? " is-following" : ""}`} type="button" onClick={toggleFollow} disabled={followBusy}>{following ? `Following ${profile.username}` : `Follow ${profile.username}`}</button>}
        </div>
        {editing && isOwnProfile
          ? <form className="profile-edit-form" onSubmit={saveProfile}>
            <label>Display name<input value={displayName} maxLength={50} onChange={(event) => setDisplayName(event.target.value)} /></label>
            <label>Bio<textarea value={bio} maxLength={160} rows={3} onChange={(event) => setBio(event.target.value)} /></label>
            <button className="button button-dark" type="submit" disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>
          </form>
          : <p className="profile-bio">{profile.bio || "This member hasn't added a bio yet."}</p>}
        <dl className="profile-stats">
          <div><dt>Posts</dt><dd>{profile.postsCount}</dd></div><div><dt>Followers</dt><dd>{profile.followersCount}</dd></div><div><dt>Following</dt><dd>{profile.followingCount}</dd></div>
        </dl>
        <p className="profile-privacy">Email address and mobile number are private and are not displayed on community profiles.</p>
      </section>}
    </div>
    <footer className="member-footer"><Brand /><span>InterviewNinja <i>·</i> practice with purpose</span></footer>
  </main>;
}
