const { Pool } = require("pg");

let pool;
const users = new Map();
const profiles = new Map();
const interviewSessions = new Map();
const auditEvents = [];
const communityProfiles = new Map();
const communityPosts = new Map();
const communityLikes = new Set();
const communityComments = new Map();
const communityFollows = new Set();

function communityPairKey(left, right) {
  return `${left}\0${right}`;
}

function publicCommunityProfile(user, profile = {}) {
  return {
    username: user.username,
    displayName: profile.displayName || user.username,
    bio: profile.bio || "",
  };
}

function isPersistent() {
  return Boolean(pool);
}

async function initializeDataStore() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("DATABASE_URL is required in production for durable interview data.");
    }
    console.warn("[storage] DATABASE_URL is not set; using temporary in-memory storage for development.");
    return;
  }

  pool = new Pool({ connectionString, max: Number(process.env.DATABASE_POOL_SIZE) || 5 });
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS resume_profiles (
        id TEXT PRIMARY KEY,
        account TEXT NOT NULL,
        profile JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS resume_profiles_account_created_idx
        ON resume_profiles (account, created_at DESC);

      CREATE TABLE IF NOT EXISTS interview_sessions (
        id TEXT PRIMARY KEY,
        account TEXT NOT NULL,
        session JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS interview_sessions_account_updated_idx
        ON interview_sessions (account, updated_at DESC);

      CREATE TABLE IF NOT EXISTS audit_events (
        id BIGSERIAL PRIMARY KEY,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        event TEXT NOT NULL,
        details JSONB NOT NULL DEFAULT '{}'::jsonb
      );
      CREATE INDEX IF NOT EXISTS audit_events_created_idx
        ON audit_events (created_at DESC);

      CREATE TABLE IF NOT EXISTS app_users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        email TEXT NOT NULL,
        mobile TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS app_users_username_unique_idx
        ON app_users (LOWER(username));
      CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_unique_idx
        ON app_users (LOWER(email));
      CREATE UNIQUE INDEX IF NOT EXISTS app_users_mobile_unique_idx
        ON app_users (mobile);

      CREATE TABLE IF NOT EXISTS community_profiles (
        user_id TEXT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
        display_name VARCHAR(50) NOT NULL DEFAULT '',
        bio VARCHAR(160) NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS community_posts (
        id TEXT PRIMARY KEY,
        author_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
        content VARCHAR(2000) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS community_posts_created_idx
        ON community_posts (created_at DESC);
      CREATE INDEX IF NOT EXISTS community_posts_author_created_idx
        ON community_posts (author_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS community_likes (
        post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (post_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS community_comments (
        id TEXT PRIMARY KEY,
        post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
        author_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
        content VARCHAR(500) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS community_comments_post_created_idx
        ON community_comments (post_id, created_at);

      CREATE TABLE IF NOT EXISTS community_follows (
        follower_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
        followed_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (follower_id, followed_id),
        CHECK (follower_id <> followed_id)
      );
      CREATE INDEX IF NOT EXISTS community_follows_followed_idx
        ON community_follows (followed_id);
    `);
    await pool.query("SELECT 1");
    console.info("[storage] PostgreSQL is ready.");
  } catch (error) {
    await pool.end().catch(() => {});
    pool = undefined;
    throw new Error(`Could not initialize PostgreSQL storage: ${error.message}`);
  }
}

async function createUser(user) {
  if (!pool) {
    const duplicate = [...users.values()].some((record) =>
      record.username.toLowerCase() === user.username.toLowerCase() ||
      record.email.toLowerCase() === user.email.toLowerCase() ||
      record.mobile === user.mobile
    );
    if (duplicate) {
      const error = new Error("An account already uses one of these details.");
      error.code = "USER_EXISTS";
      throw error;
    }

    const record = { ...user, createdAt: new Date().toISOString() };
    users.set(record.id, record);
    return record;
  }

  const result = await pool.query(
    `INSERT INTO app_users (id, username, email, mobile, password_hash)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, username, email, mobile, password_hash, created_at`,
    [user.id, user.username, user.email, user.mobile, user.passwordHash]
  );
  const row = result.rows[0];
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    mobile: row.mobile,
    passwordHash: row.password_hash,
    createdAt: row.created_at.toISOString(),
  };
}

async function findUserByIdentifier(identifier) {
  const normalized = identifier.trim().toLowerCase();
  if (!pool) {
    return [...users.values()].find((user) =>
      user.username.toLowerCase() === normalized ||
      user.email.toLowerCase() === normalized ||
      user.mobile === identifier
    ) || null;
  }

  const result = await pool.query(
    `SELECT id, username, email, mobile, password_hash, created_at
     FROM app_users
     WHERE LOWER(username) = $1 OR LOWER(email) = $1 OR mobile = $2
     LIMIT 1`,
    [normalized, identifier]
  );
  const row = result.rows[0];
  return row ? {
    id: row.id,
    username: row.username,
    email: row.email,
    mobile: row.mobile,
    passwordHash: row.password_hash,
    createdAt: row.created_at.toISOString(),
  } : null;
}

async function saveResumeProfile(id, account, profile) {
  const record = { id, account, profile, createdAt: new Date().toISOString() };
  if (!pool) {
    profiles.set(id, record);
    return record;
  }
  await pool.query(
    "INSERT INTO resume_profiles (id, account, profile) VALUES ($1, $2, $3::jsonb)",
    [id, account, JSON.stringify(profile)]
  );
  return record;
}

async function listResumeProfiles(account) {
  if (!pool) {
    return [...profiles.values()]
      .filter((record) => record.account === account)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  }
  const result = await pool.query(
    "SELECT id, account, profile, created_at FROM resume_profiles WHERE account = $1 ORDER BY created_at DESC",
    [account]
  );
  return result.rows.map((row) => ({
    id: row.id,
    account: row.account,
    profile: row.profile,
    createdAt: row.created_at.toISOString(),
  }));
}

async function deleteResumeProfile(id, account) {
  if (!pool) {
    const record = profiles.get(id);
    if (!record || record.account !== account) return false;
    profiles.delete(id);
    return true;
  }
  const result = await pool.query(
    "DELETE FROM resume_profiles WHERE id = $1 AND account = $2",
    [id, account]
  );
  return result.rowCount > 0;
}

async function saveInterviewSession(id, account, session) {
  if (!pool) {
    interviewSessions.set(id, { account, session });
    return;
  }
  await pool.query(
    `INSERT INTO interview_sessions (id, account, session, created_at, updated_at)
     VALUES ($1, $2, $3::jsonb, to_timestamp($4 / 1000.0), NOW())
     ON CONFLICT (id) DO UPDATE SET
       account = EXCLUDED.account,
       session = EXCLUDED.session,
       updated_at = NOW()`,
    [id, account, JSON.stringify(session), session.createdAt]
  );
}

async function loadInterviewSession(id, account, isAdmin = false) {
  if (!pool) {
    const record = interviewSessions.get(id);
    if (!record || (!isAdmin && record.account !== account)) return null;
    return record.session;
  }
  const result = await pool.query(
    `SELECT session FROM interview_sessions
     WHERE id = $1 AND ($2::boolean OR account = $3)`,
    [id, isAdmin, account]
  );
  if (!result.rows[0]) return null;
  return { ...result.rows[0].session, busy: false };
}

async function deleteInterviewSession(id, account, isAdmin = false) {
  if (!pool) {
    const record = interviewSessions.get(id);
    if (!record || (!isAdmin && record.account !== account)) return false;
    interviewSessions.delete(id);
    return true;
  }
  const result = await pool.query(
    "DELETE FROM interview_sessions WHERE id = $1 AND ($2::boolean OR account = $3)",
    [id, isAdmin, account]
  );
  return result.rowCount > 0;
}

async function listInterviewSessions(account, isAdmin = false) {
  if (!pool) {
    return [...interviewSessions.entries()]
      .filter(([, record]) => isAdmin || record.account === account)
      .map(([id, record]) => ({ id, ...record.session }))
      .sort((left, right) => right.createdAt - left.createdAt);
  }
  const result = await pool.query(
    `SELECT id, session FROM interview_sessions
     WHERE $1::boolean OR account = $2
     ORDER BY updated_at DESC
     LIMIT 100`,
    [isAdmin, account]
  );
  return result.rows.map((row) => ({ id: row.id, ...row.session, busy: false }));
}

async function deleteAccountData(account) {
  if (!pool) {
    for (const [id, record] of profiles) {
      if (record.account === account) profiles.delete(id);
    }
    for (const [id, record] of interviewSessions) {
      if (record.account === account) interviewSessions.delete(id);
    }
    return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM interview_sessions WHERE account = $1", [account]);
    await client.query("DELETE FROM resume_profiles WHERE account = $1", [account]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function saveAuditEvent(record) {
  if (!pool) {
    auditEvents.push(record);
    if (auditEvents.length > 1000) auditEvents.shift();
    return;
  }
  await pool.query(
    "INSERT INTO audit_events (created_at, event, details) VALUES ($1, $2, $3::jsonb)",
    [record.timestamp, record.event, JSON.stringify(record)]
  );
}

async function listAuditEvents(limit = 200) {
  if (!pool) return auditEvents.slice(-limit).reverse();
  const result = await pool.query(
    "SELECT created_at, event, details FROM audit_events ORDER BY created_at DESC LIMIT $1",
    [Math.min(Math.max(Number(limit) || 200, 1), 1000)]
  );
  return result.rows.map((row) => ({
    timestamp: row.created_at.toISOString(),
    event: row.event,
    ...row.details,
  }));
}

async function createCommunityPost(id, authorId, content) {
  const createdAt = new Date().toISOString();
  if (!pool) {
    const user = users.get(authorId);
    if (!user) return null;
    const post = { id, authorId, content, createdAt };
    communityPosts.set(id, post);
    return {
      ...post,
      author: publicCommunityProfile(user, communityProfiles.get(authorId)),
      likesCount: 0,
      commentsCount: 0,
      likedByViewer: false,
    };
  }

  const result = await pool.query(
    `INSERT INTO community_posts (id, author_id, content)
     VALUES ($1, $2, $3)
     RETURNING id, author_id, content, created_at`,
    [id, authorId, content]
  );
  const row = result.rows[0];
  const userResult = await pool.query(
    `SELECT u.username, COALESCE(NULLIF(cp.display_name, ''), u.username) AS display_name,
            COALESCE(cp.bio, '') AS bio
     FROM app_users u LEFT JOIN community_profiles cp ON cp.user_id = u.id
     WHERE u.id = $1`,
    [authorId]
  );
  const author = userResult.rows[0];
  return {
    id: row.id,
    content: row.content,
    createdAt: row.created_at.toISOString(),
    author: { username: author.username, displayName: author.display_name, bio: author.bio },
    likesCount: 0,
    commentsCount: 0,
    likedByViewer: false,
  };
}

async function listCommunityPosts(viewerId, scope, limit = 50) {
  const boundedLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  if (!pool) {
    const followedIds = new Set(
      [...communityFollows]
        .filter((pair) => pair.startsWith(`${viewerId}\0`))
        .map((pair) => pair.slice(viewerId.length + 1))
    );
    return [...communityPosts.values()]
      .filter((post) => scope === "explore" || post.authorId === viewerId || followedIds.has(post.authorId))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, boundedLimit)
      .map((post) => {
        const user = users.get(post.authorId);
        const likes = [...communityLikes].filter((pair) => pair.endsWith(`\0${post.id}`));
        const commentsCount = [...communityComments.values()].filter((comment) => comment.postId === post.id).length;
        return {
          id: post.id,
          content: post.content,
          createdAt: post.createdAt,
          author: publicCommunityProfile(user, communityProfiles.get(post.authorId)),
          likesCount: likes.length,
          commentsCount,
          likedByViewer: communityLikes.has(communityPairKey(viewerId, post.id)),
        };
      });
  }

  const result = await pool.query(
    `SELECT p.id, p.content, p.created_at, u.username,
            COALESCE(NULLIF(cp.display_name, ''), u.username) AS display_name,
            COALESCE(cp.bio, '') AS bio,
            (SELECT COUNT(*) FROM community_likes l WHERE l.post_id = p.id)::int AS likes_count,
            (SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id)::int AS comments_count,
            EXISTS (
              SELECT 1 FROM community_likes l
              WHERE l.post_id = p.id AND l.user_id = $1
            ) AS liked_by_viewer
     FROM community_posts p
     JOIN app_users u ON u.id = p.author_id
     LEFT JOIN community_profiles cp ON cp.user_id = u.id
     WHERE $2::boolean OR p.author_id = $1 OR EXISTS (
       SELECT 1 FROM community_follows f
       WHERE f.follower_id = $1 AND f.followed_id = p.author_id
     )
     ORDER BY p.created_at DESC
     LIMIT $3`,
    [viewerId, scope === "explore", boundedLimit]
  );
  return result.rows.map((row) => ({
    id: row.id,
    content: row.content,
    createdAt: row.created_at.toISOString(),
    author: { username: row.username, displayName: row.display_name, bio: row.bio },
    likesCount: row.likes_count,
    commentsCount: row.comments_count,
    likedByViewer: row.liked_by_viewer,
  }));
}

async function findCommunityPost(postId) {
  if (!pool) return communityPosts.get(postId) || null;
  const result = await pool.query(
    "SELECT id, author_id, content, created_at FROM community_posts WHERE id = $1",
    [postId]
  );
  const row = result.rows[0];
  return row ? {
    id: row.id,
    authorId: row.author_id,
    content: row.content,
    createdAt: row.created_at.toISOString(),
  } : null;
}

async function deleteCommunityPost(postId, authorId) {
  if (!pool) {
    const post = communityPosts.get(postId);
    if (!post) return "missing";
    if (post.authorId !== authorId) return "forbidden";
    communityPosts.delete(postId);
    for (const pair of communityLikes) {
      if (pair.endsWith(`\0${postId}`)) communityLikes.delete(pair);
    }
    for (const [id, comment] of communityComments) {
      if (comment.postId === postId) communityComments.delete(id);
    }
    return "deleted";
  }
  const result = await pool.query(
    "DELETE FROM community_posts WHERE id = $1 AND author_id = $2 RETURNING id",
    [postId, authorId]
  );
  if (result.rowCount) return "deleted";
  const existing = await pool.query("SELECT id FROM community_posts WHERE id = $1", [postId]);
  return existing.rowCount ? "forbidden" : "missing";
}

async function setCommunityLike(postId, userId, liked) {
  if (!pool) {
    const key = communityPairKey(userId, postId);
    if (liked) communityLikes.add(key);
    else communityLikes.delete(key);
    return;
  }
  if (liked) {
    await pool.query(
      `INSERT INTO community_likes (post_id, user_id)
       VALUES ($1, $2) ON CONFLICT (post_id, user_id) DO NOTHING`,
      [postId, userId]
    );
  } else {
    await pool.query("DELETE FROM community_likes WHERE post_id = $1 AND user_id = $2", [postId, userId]);
  }
}

async function listCommunityComments(postId) {
  if (!pool) {
    return [...communityComments.values()]
      .filter((comment) => comment.postId === postId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
      .map((comment) => ({
        id: comment.id,
        content: comment.content,
        createdAt: comment.createdAt,
        author: publicCommunityProfile(users.get(comment.authorId), communityProfiles.get(comment.authorId)),
      }));
  }
  const result = await pool.query(
    `SELECT c.id, c.content, c.created_at, u.username,
            COALESCE(NULLIF(cp.display_name, ''), u.username) AS display_name,
            COALESCE(cp.bio, '') AS bio
     FROM community_comments c
     JOIN app_users u ON u.id = c.author_id
     LEFT JOIN community_profiles cp ON cp.user_id = u.id
     WHERE c.post_id = $1
     ORDER BY c.created_at`,
    [postId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    content: row.content,
    createdAt: row.created_at.toISOString(),
    author: { username: row.username, displayName: row.display_name, bio: row.bio },
  }));
}

async function createCommunityComment(id, postId, authorId, content) {
  const createdAt = new Date().toISOString();
  if (!pool) {
    const user = users.get(authorId);
    if (!user) return null;
    const comment = { id, postId, authorId, content, createdAt };
    communityComments.set(id, comment);
    return {
      id,
      content,
      createdAt,
      author: publicCommunityProfile(user, communityProfiles.get(authorId)),
    };
  }
  const result = await pool.query(
    `INSERT INTO community_comments (id, post_id, author_id, content)
     VALUES ($1, $2, $3, $4)
     RETURNING id, content, created_at`,
    [id, postId, authorId, content]
  );
  const userResult = await pool.query(
    `SELECT u.username, COALESCE(NULLIF(cp.display_name, ''), u.username) AS display_name,
            COALESCE(cp.bio, '') AS bio
     FROM app_users u LEFT JOIN community_profiles cp ON cp.user_id = u.id
     WHERE u.id = $1`,
    [authorId]
  );
  const row = result.rows[0];
  const author = userResult.rows[0];
  return {
    id: row.id,
    content: row.content,
    createdAt: row.created_at.toISOString(),
    author: { username: author.username, displayName: author.display_name, bio: author.bio },
  };
}

async function deleteCommunityComment(commentId, authorId) {
  if (!pool) {
    const comment = communityComments.get(commentId);
    if (!comment) return "missing";
    if (comment.authorId !== authorId) return "forbidden";
    communityComments.delete(commentId);
    return "deleted";
  }
  const result = await pool.query(
    "DELETE FROM community_comments WHERE id = $1 AND author_id = $2 RETURNING id",
    [commentId, authorId]
  );
  if (result.rowCount) return "deleted";
  const existing = await pool.query("SELECT id FROM community_comments WHERE id = $1", [commentId]);
  return existing.rowCount ? "forbidden" : "missing";
}

async function findCommunityUserByUsername(username) {
  const normalized = username.toLowerCase();
  if (!pool) {
    return [...users.values()].find((user) => user.username.toLowerCase() === normalized) || null;
  }
  const result = await pool.query(
    "SELECT id, username FROM app_users WHERE LOWER(username) = $1 LIMIT 1",
    [normalized]
  );
  return result.rows[0] ? { id: result.rows[0].id, username: result.rows[0].username } : null;
}

async function updateCommunityProfile(userId, displayName, bio) {
  if (!pool) {
    if (!users.has(userId)) return null;
    communityProfiles.set(userId, { displayName, bio });
    return getCommunityProfileById(userId, userId);
  }
  await pool.query(
    `INSERT INTO community_profiles (user_id, display_name, bio)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET
       display_name = EXCLUDED.display_name,
       bio = EXCLUDED.bio`,
    [userId, displayName, bio]
  );
  const userResult = await pool.query(
    "SELECT username FROM app_users WHERE id = $1",
    [userId]
  );
  if (!userResult.rowCount) return null;
  return getCommunityProfileById(userId, userId);
}

async function getCommunityProfileById(userId, viewerId) {
  if (!pool) {
    const user = users.get(userId);
    if (!user) return null;
    return buildCommunityProfile(user, communityProfiles.get(userId), viewerId);
  }
  return getCommunityProfileQuery("u.id = $1", [userId, viewerId]);
}

async function getCommunityProfileByUsername(username, viewerId) {
  if (!pool) {
    const user = [...users.values()].find((record) => record.username.toLowerCase() === username.toLowerCase());
    if (!user) return null;
    return buildCommunityProfile(user, communityProfiles.get(user.id), viewerId);
  }
  return getCommunityProfileQuery("LOWER(u.username) = LOWER($1)", [username, viewerId]);
}

function buildCommunityProfile(user, profile = {}, viewerId) {
  let followersCount = 0;
  let followingCount = 0;
  let postsCount = 0;
  for (const pair of communityFollows) {
    const [followerId, followedId] = pair.split("\0");
    if (followedId === user.id) followersCount += 1;
    if (followerId === user.id) followingCount += 1;
  }
  for (const post of communityPosts.values()) {
    if (post.authorId === user.id) postsCount += 1;
  }
  return {
    ...publicCommunityProfile(user, profile),
    followersCount,
    followingCount,
    postsCount,
    viewerFollows: communityFollows.has(communityPairKey(viewerId, user.id)),
  };
}

async function getCommunityProfileQuery(whereClause, values) {
  const result = await pool.query(
    `SELECT u.id, u.username,
            COALESCE(NULLIF(cp.display_name, ''), u.username) AS display_name,
            COALESCE(cp.bio, '') AS bio,
            (SELECT COUNT(*) FROM community_follows f WHERE f.followed_id = u.id)::int AS followers_count,
            (SELECT COUNT(*) FROM community_follows f WHERE f.follower_id = u.id)::int AS following_count,
            (SELECT COUNT(*) FROM community_posts p WHERE p.author_id = u.id)::int AS posts_count,
            EXISTS (
              SELECT 1 FROM community_follows f
              WHERE f.follower_id = $2 AND f.followed_id = u.id
            ) AS viewer_follows
     FROM app_users u
     LEFT JOIN community_profiles cp ON cp.user_id = u.id
     WHERE ${whereClause}
     LIMIT 1`,
    values
  );
  const row = result.rows[0];
  return row ? {
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    followersCount: row.followers_count,
    followingCount: row.following_count,
    postsCount: row.posts_count,
    viewerFollows: row.viewer_follows,
  } : null;
}

async function setCommunityFollow(followerId, followedId, following) {
  if (!pool) {
    const key = communityPairKey(followerId, followedId);
    if (following) communityFollows.add(key);
    else communityFollows.delete(key);
    return;
  }
  if (following) {
    await pool.query(
      `INSERT INTO community_follows (follower_id, followed_id)
       VALUES ($1, $2) ON CONFLICT (follower_id, followed_id) DO NOTHING`,
      [followerId, followedId]
    );
  } else {
    await pool.query(
      "DELETE FROM community_follows WHERE follower_id = $1 AND followed_id = $2",
      [followerId, followedId]
    );
  }
}

module.exports = {
  createUser,
  createCommunityComment,
  createCommunityPost,
  deleteAccountData,
  deleteCommunityComment,
  deleteCommunityPost,
  deleteInterviewSession,
  deleteResumeProfile,
  findCommunityPost,
  findCommunityUserByUsername,
  getCommunityProfileById,
  getCommunityProfileByUsername,
  initializeDataStore,
  isPersistent,
  listCommunityComments,
  listCommunityPosts,
  listAuditEvents,
  listInterviewSessions,
  listResumeProfiles,
  findUserByIdentifier,
  loadInterviewSession,
  setCommunityFollow,
  setCommunityLike,
  updateCommunityProfile,
  saveAuditEvent,
  saveInterviewSession,
  saveResumeProfile,
};
