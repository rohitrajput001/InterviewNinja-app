# InterviewNinja

InterviewNinja is a personal, localhost-only resume analysis, interview practice, and learning community app.

## Run locally

Use Node.js 22 or newer. Install dependencies, create `.env` from `.env.example` only if you do not already have a `.env`, and add your AI provider key:

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Open <http://127.0.0.1:5173>. The API runs on <http://127.0.0.1:3000>. For a built frontend served by the API, use `npm start`.

## Accounts and authentication

Sign up with a 3–32 character username, email address, mobile number in international format (for example `+14155552671`), and a password of at least 9 characters. Login accepts the username, email, or mobile number. Passwords are bcrypt-hashed; authenticated API requests use a 24-hour JWT in an HttpOnly, SameSite=Strict cookie. Use the Sign out button to clear the session.

When `DATABASE_URL` is configured, account records are stored in PostgreSQL. Without it, the app uses temporary in-memory storage, so accounts and app data are lost when the server stops.

## Pages and Community

- `/` is the public InterviewNinja homepage. `/design-preview` keeps both the Studio-led and Community-led homepage directions available for comparison.
- `/login` and `/signup` manage the account session. `/interview`, `/community`, and `/profile/:username` require sign-in; API requests also enforce authentication.
- Community members can publish text posts, browse Explore or Following feeds, like and comment on posts, follow other members, and edit a public display name and bio.
- Public profiles do not expose account email addresses or mobile numbers. Community posts and profiles use the existing PostgreSQL store when configured; without it, data is temporary in memory.
- The Toolkit and MERN social-app text on the homepage are separate user-provided portfolio content. They are not claims about the tools or persistence used by InterviewNinja itself.

## Local security settings

- Both the Express API and Vite development server bind to `127.0.0.1`.
- Helmet security headers, an exact-origin CORS allowlist, and request rate limits are enabled.
- `CORS_ORIGINS` is a comma-separated list of trusted origins. Its default allows the local app URLs; the Playwright configuration adds its test-only local origin.
- In local development, `JWT_SECRET` may be left unset; the app generates an ephemeral secret and sessions expire when the server restarts. Set a private value of at least 32 bytes to keep sessions valid across restarts. Production mode requires this setting and uses Secure cookies.
- The project is configured for local use, not public hosting. Do not expose it through a public tunnel or deploy it without reviewing the authentication, HTTPS, persistence, and origin settings.

## Checks

```powershell
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```
