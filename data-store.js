const { Pool } = require("pg");

let pool;
const profiles = new Map();
const interviewSessions = new Map();
const auditEvents = [];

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
    `);
    await pool.query("SELECT 1");
    console.info("[storage] PostgreSQL is ready.");
  } catch (error) {
    await pool.end().catch(() => {});
    pool = undefined;
    throw new Error(`Could not initialize PostgreSQL storage: ${error.message}`);
  }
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

module.exports = {
  deleteAccountData,
  deleteInterviewSession,
  deleteResumeProfile,
  initializeDataStore,
  isPersistent,
  listAuditEvents,
  listInterviewSessions,
  listResumeProfiles,
  loadInterviewSession,
  saveAuditEvent,
  saveInterviewSession,
  saveResumeProfile,
};
