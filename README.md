# InterviewNinja

InterviewNinja is a React and Express application for resume analysis, interview practice, and a learning community.

## Run locally

Use Node.js 22 or newer. From the project folder, run the following commands.

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Open <http://127.0.0.1:5173>. The API runs on port 3000 by default. For a production build served locally, run `npm start` and open <http://127.0.0.1:3000>.

In VS Code, open the Run and Debug panel and select **InterviewNinja full stack**. Stop any existing development servers before launching the debugger to avoid port conflicts.

The app uses the environment settings described in `.env.example`. Without a database, local data is temporary. AI scoring requires a configured model provider.

## Deploy to Netlify

The repository includes `netlify.toml` and `netlify/functions/api.js`. Netlify builds the frontend into `frontend/dist` and deploys the Express API as a function.

1. Put the project in a Git repository, excluding `.env` and `node_modules`.
2. In Netlify, select **Add new project** and import the repository.
3. Use the repository root as the base directory. The included configuration sets the build command to `npm run build`, publish directory to `frontend/dist`, and functions directory to `netlify/functions`.
4. Supply the application’s production environment values in the Netlify project settings. The existing application expects `DATABASE_URL` and `JWT_SECRET` in production, and uses `CORS_ORIGINS` and the AI provider settings from `.env.example`.
5. Deploy the project. Visit `/ping` to check the API and open `/login` or `/interview` to check browser routing.

For a local checkout without a Git remote, Netlify CLI can also build and deploy the project from its root using `npx netlify deploy --build`, then `npx netlify deploy --build --prod` when ready to publish. Uploading only `frontend/dist` publishes the static frontend and omits the API function.

Netlify functions have request-size and execution-time limits. Large PDFs and slow model responses may exceed the platform’s limits. The in-memory store is temporary across function instances, so use the application’s database integration for durable data.

## Checks

```powershell
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

If Chromium is already installed locally, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` can point to its executable for the browser checks.

Public routes include `/`, `/login`, and `/signup`. The interview, community, and profile pages require a session.
