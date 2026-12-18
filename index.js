require("dotenv").config();

const express = require("express");
const multer = require("multer");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { PDFParse } = require("pdf-parse");
const interviewBackend = require("./backend");
const { createAuthMiddleware, createAuthRouter, getJwtSecret } = require("./auth");
const { createCommunityRouter } = require("./community-api");
const { logAuditEvent } = require("./audit-log");
const config = require("./config");
const dataStore = require("./data-store");
const {
  deleteAccountData,
  deleteResumeProfile,
  initializeDataStore,
  listAuditEvents,
  listResumeProfiles,
  saveResumeProfile,
} = require("./data-store");

const app = express();
const port = config.port;
const maxResumeSize = config.maxResumeBytes;
const frontendBuildDirectory = path.join(__dirname, "frontend", "dist");
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS ||
    "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:3000,http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);
const jwtSecret = getJwtSecret();

app.use(helmet());
app.use((request, response, next) => {
  const origin = request.get("Origin");
  if (origin && !allowedOrigins.has(origin)) {
    return response.status(403).json({ error: "This origin is not allowed." });
  }
  return next();
});
app.use(cors({
  origin(origin, callback) {
    callback(null, origin && allowedOrigins.has(origin) ? origin : false);
  },
  credentials: true,
}));
app.use(express.json({ limit: "100kb" }));
app.get("/ping", (_request, response) => response.json({ status: "ok", message: "Server is live" }));
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many requests. Try again later." },
}));
app.use("/api/auth", createAuthRouter({
  store: dataStore,
  secret: jwtSecret,
  secureCookies: process.env.NODE_ENV === "production",
}));
app.use("/api", createAuthMiddleware(jwtSecret));
app.use("/api/community", createCommunityRouter(dataStore));
app.get("/api/me", (request, response) => {
  response.json({ ...request.user, account: request.user.username });
});
app.get("/api/admin/logs", async (request, response) => {
  if (request.user?.role !== "admin") return response.status(403).json({ error: "Admin access required." });
  try {
    response.json({ logs: await listAuditEvents() });
  } catch (error) {
    console.error("[admin] Could not load audit events.", error);
    response.status(503).json({ error: "Audit logs are temporarily unavailable." });
  }
});
app.get("/api/resumes/profiles", async (request, response) => {
  try {
    const account = request.user?.username || "local-dev";
    return response.json({ profiles: await listResumeProfiles(account) });
  } catch (error) {
    console.error("[resume] Could not load saved profiles.", error);
    return response.status(503).json({ error: "Saved resume profiles are temporarily unavailable." });
  }
});
app.delete("/api/resumes/profiles/:profileId", async (request, response) => {
  try {
    const account = request.user?.username || "local-dev";
    const deleted = await deleteResumeProfile(request.params.profileId, account);
    if (!deleted) return response.status(404).json({ error: "Resume profile not found." });
    logAuditEvent("resume_profile_deleted", { account });
    return response.status(204).end();
  } catch (error) {
    console.error("[resume] Could not delete saved profile.", error);
    return response.status(503).json({ error: "Resume profile could not be deleted." });
  }
});
app.delete("/api/account/data", async (request, response) => {
  try {
    const account = request.user?.username || "local-dev";
    await deleteAccountData(account);
    await interviewBackend.deleteOwnedSessions(account);
    logAuditEvent("account_data_deleted", { account });
    return response.status(204).end();
  } catch (error) {
    console.error("[account] Could not delete account data.", error);
    return response.status(503).json({ error: "Account data could not be deleted." });
  }
});
app.use(express.static(frontendBuildDirectory));
app.use("/api/interview", interviewBackend);

class UnsupportedFileTypeError extends Error {}

const uploadResume = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxResumeSize, files: 1, fields: 0, parts: 1 },
  fileFilter: (_request, file, callback) => {
    const isPdf =
      file.mimetype === "application/pdf" ||
      path.extname(file.originalname).toLowerCase() === ".pdf";

    if (!isPdf) {
      return callback(new UnsupportedFileTypeError("Upload a PDF resume."));
    }

    callback(null, true);
  },
}).single("resume");

function sendResumeUploadResult(request, response, status, message, success = false, details = {}) {
  logAuditEvent("resume_upload", {
    account: request.user?.username || "unknown",
    result: success ? "success" : "failure",
    status,
    ...details,
  });
  return response.status(status).json(message);
}

const stopWords = new Set(
  "a an and are as at be been being by for from had has have he her hers him his i in into is it its me my of on or our ours she that the their theirs them they this to was we were which who will with you your yours about across after all also am any because before between both but can could did do does during each few further here how if more most no nor not only other own same so some such than then there these those through too under until up very what when where while why work worked working using via"
    .split(" ")
);

const resumeBoilerplate = new Set(
  "resume résumé cv curriculum vitae profile summary objective experience experienced responsibilities responsibility achievements achievement education skills skill employment references project projects professional career company role position candidate results duties"
    .split(" ")
);

const recognizedKeywords = [
  "javascript", "typescript", "node.js", "nodejs", "python", "java", "c++", "c#", "go", "rust", "php", "ruby", "swift", "kotlin", "sql",
  "html", "css", "react", "angular", "vue", "next.js", "express", "django", "flask", "fastapi", "spring boot", ".net", "asp.net",
  "aws", "azure", "google cloud", "gcp", "docker", "kubernetes", "terraform", "jenkins", "github actions", "git", "linux",
  "postgresql", "mysql", "mongodb", "redis", "snowflake", "databricks", "apache spark", "kafka", "tableau", "power bi",
  "machine learning", "deep learning", "natural language processing", "nlp", "generative ai", "large language models", "llm", "pandas", "numpy", "pytorch", "tensorflow", "scikit-learn",
  "data analysis", "data analytics", "project management", "product management", "agile", "scrum", "leadership", "communication", "stakeholder management", "sales", "marketing", "strategy", "budgeting", "customer service"
];

const keywordLabels = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  "node.js": "Node.js",
  nodejs: "Node.js",
  "c++": "C++",
  "c#": "C#",
  php: "PHP",
  sql: "SQL",
  html: "HTML",
  css: "CSS",
  "next.js": "Next.js",
  "spring boot": "Spring Boot",
  ".net": ".NET",
  "asp.net": "ASP.NET",
  aws: "AWS",
  gcp: "GCP",
  "google cloud": "Google Cloud",
  "github actions": "GitHub Actions",
  "power bi": "Power BI",
  nlp: "NLP",
  llm: "LLM",
  "generative ai": "Generative AI",
  "large language models": "Large Language Models",
  "scikit-learn": "scikit-learn",
  "apache spark": "Apache Spark",
};

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countPhrase(text, phrase) {
  const pattern = escapeRegExp(phrase).replace(/\s+/g, "\\s+");
  const matcher = new RegExp(`(^|[^\\p{L}\\p{N}])${pattern}(?=$|[^\\p{L}\\p{N}])`, "giu");
  return [...text.matchAll(matcher)].length;
}

function extractKeywords(text) {
  const normalizedText = text.normalize("NFKC").toLowerCase();
  const frequencies = new Map();
  const coveredTerms = new Set();

  for (const phrase of recognizedKeywords) {
    const count = countPhrase(normalizedText, phrase);
    if (count > 0) {
      const label = keywordLabels[phrase] || phrase.replace(/\b\w/g, (letter) => letter.toUpperCase());
      frequencies.set(label, (frequencies.get(label) || 0) + count);
      for (const term of phrase.split(/\s+/)) coveredTerms.add(term.replace(/[^\p{L}\p{N}+#.]/gu, ""));
    }
  }

  const words = normalizedText.match(/[\p{L}][\p{L}\p{N}+#.-]{2,}/gu) || [];
  for (const word of words) {
    if (stopWords.has(word) || resumeBoilerplate.has(word) || coveredTerms.has(word)) continue;
    frequencies.set(word, (frequencies.get(word) || 0) + 1);
  }

  return [...frequencies.entries()]
    .sort(([wordA, countA], [wordB, countB]) => countB - countA || wordA.localeCompare(wordB))
    .slice(0, 25)
    .map(([keyword, count]) => ({ keyword, count }));
}

async function parseResume(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    return await parser.getText();
  } finally {
    await parser.destroy();
  }
}

app.get("/", (_request, response) => {
  response.type("html").send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Resume keyword extractor</title>
    <style>
      body { font: 16px system-ui, sans-serif; max-width: 44rem; margin: 10vh auto; padding: 0 1.25rem; color: #172033; background: #f6f8fb; }
      main { border: 1px solid #dbe2ea; border-radius: 16px; padding: 2rem; background: #fff; box-shadow: 0 12px 32px rgb(23 32 51 / 8%); }
      h1 { margin: 0 0 .5rem; }
      p { line-height: 1.5; }
      label { display: block; margin: 1.5rem 0 .5rem; font-weight: 600; }
      input { display: block; width: 100%; box-sizing: border-box; padding: .8rem; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; }
      button { margin-top: 1rem; padding: .75rem 1rem; border: 0; border-radius: 8px; background: #2457d6; color: white; font: inherit; font-weight: 600; cursor: pointer; }
      button:disabled { opacity: .6; cursor: wait; }
      #status { min-height: 1.5rem; }
      #status.error { color: #b42318; }
      #status.success { color: #147d4a; }
      #keywords { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: .5rem; padding: 0; list-style: none; }
      #keywords li { display: flex; justify-content: space-between; gap: 1rem; padding: .65rem .8rem; border: 1px solid #dbe2ea; border-radius: 8px; }
      #keywords li span:last-child { color: #526078; }
      .hint { color: #526078; font-size: .9rem; }
    </style>
  </head>
  <body>
    <main>
      <h1>Resume keyword extractor</h1>
      <p>Upload a PDF resume to extract its most frequent skills and keywords.</p>
      <form id="resume-form">
        <label for="resume">Choose a PDF resume</label>
        <input id="resume" name="resume" type="file" accept=".pdf,application/pdf" required>
        <p class="hint">Maximum file size: 5 MB. Scanned image-only PDFs are not supported.</p>
        <button id="submit-button" type="submit">Extract keywords</button>
      </form>
      <p id="status" role="status" aria-live="polite"></p>
      <section id="results" aria-labelledby="results-heading" hidden>
        <h2 id="results-heading">Extracted keywords</h2>
        <ul id="keywords"></ul>
      </section>
    </main>
    <script>
      const form = document.querySelector("#resume-form");
      const fileInput = document.querySelector("#resume");
      const submitButton = document.querySelector("#submit-button");
      const status = document.querySelector("#status");
      const results = document.querySelector("#results");
      const keywordList = document.querySelector("#keywords");

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const file = fileInput.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append("resume", file);
        submitButton.disabled = true;
        status.className = "";
        status.textContent = "Analyzing resume…";
        results.hidden = true;
        keywordList.replaceChildren();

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
            throw new Error(data.error || "Resume analysis failed.");
          }
          if (
            !Array.isArray(data.keywords) ||
            !data.keywords.every(
              (item) =>
                typeof item.keyword === "string" &&
                typeof item.count === "number"
            )
          ) {
            throw new Error("The server returned an invalid keyword list.");
          }

          for (const item of data.keywords) {
            const row = document.createElement("li");
            const name = document.createElement("span");
            const count = document.createElement("span");
            name.textContent = item.keyword;
            count.textContent = String(item.count);
            row.append(name, count);
            keywordList.append(row);
          }
          results.hidden = false;
          status.className = "success";
          status.textContent = "Found " + data.keywords.length + " keywords.";
        } catch (error) {
          status.className = "error";
          status.textContent =
            error instanceof Error ? error.message : "Resume analysis failed.";
        } finally {
          submitButton.disabled = false;
        }
      });
    </script>
  </body>
</html>`);
});

app.get("/ping", (_request, response) => {
  response.status(200).json({ status: "ok", message: "Server is live" });
});

app.post("/api/resumes/keywords", (request, response) => {
  if (request.user?.role && request.user.role !== "candidate") {
    return response.status(403).json({ error: "Candidate access is required to upload a resume." });
  }
  uploadResume(request, response, (uploadError) => {
    if (uploadError) {
      if (uploadError instanceof multer.MulterError) {
        const status = uploadError.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return sendResumeUploadResult(request, response, status, { error: uploadError.message });
      }

      if (uploadError instanceof UnsupportedFileTypeError) {
        return sendResumeUploadResult(request, response, 415, { error: uploadError.message });
      }

      return sendResumeUploadResult(request, response, 500, { error: "Resume upload failed." });
    }

    if (!request.file) {
      return sendResumeUploadResult(
        request,
        response,
        400,
        { error: 'Attach one PDF in the "resume" field.' }
      );
    }

    const pdfHeader = Buffer.from("%PDF-");
    if (!request.file.buffer.subarray(0, 1024).includes(pdfHeader)) {
      return sendResumeUploadResult(
        request,
        response,
        415,
        { error: "The uploaded file does not appear to be a PDF." }
      );
    }

    const parseStartedAt = Date.now();
    parseResume(request.file.buffer)
      .then(async (parsed) => {
        const text = parsed.text.trim();
        if (!text) {
          return sendResumeUploadResult(request, response, 422, {
            error: "No readable text was found. Image-only or scanned PDFs need OCR.",
          });
        }

        const keywords = extractKeywords(text);
        const domainSignals = [
          ["Software Engineering", /software|developer|engineer|javascript|python|java|react|api|cloud|database/i],
          ["Data Science & AI", /data scientist|machine learning|analytics|statistic|pytorch|tensorflow|model/i],
          ["Product Management", /product manager|product management|roadmap|product strategy|prd/i],
          ["Design", /ux|ui\/ux|user research|figma|interaction design|product design/i],
          ["Finance & Accounting", /accountant|finance|financial model|valuation|audit|accounting/i],
          ["Marketing & Sales", /marketing|campaign|sales|revenue|customer acquisition|seo/i],
          ["Healthcare", /clinical|patient|healthcare|nursing|medical|public health/i],
          ["Core Engineering", /mechanical|electrical|civil engineer|manufacturing|autocad|solidworks/i],
          ["Consulting & Operations", /consultant|operations|supply chain|process improvement|logistics/i],
          ["Law & HR", /attorney|legal|human resources|recruiter|talent acquisition/i],
        ];
        const domain = domainSignals.map(([name, pattern]) => ({ name, score: (text.match(new RegExp(pattern.source, "gi")) || []).length }))
          .sort((a, b) => b.score - a.score)[0];
        const profile = { domain: domain?.score ? domain.name : "Generalist", seniority: /senior|lead|principal|director|years of experience/i.test(text) ? "Experienced" : "Early career", education: (text.match(/(?:bachelor|master|ph\.d\.|doctorate|b\.s\.|m\.s\.|mba|degree)[^\n]{0,80}/i) || [])[0] || "Not detected", experience: (text.match(/(?:experience|projects?)\s*[:\n][\s\S]{0,400}/i) || [])[0]?.slice(0, 400) || "Review resume for project details" };
        const account = request.user?.username || "local-dev";
        const profileId = randomUUID();
        try {
          await saveResumeProfile(profileId, account, { keywords, profile });
        } catch (error) {
          console.error("[resume] Could not persist extracted profile.", error);
          return response.status(503).json({ error: "Resume analysis succeeded, but the profile could not be saved." });
        }
        return sendResumeUploadResult(
          request,
          response,
          200,
          { profileId, keywords, profile },
          true,
          { keywordCount: keywords.length, detectedDomain: profile.domain, parseLatencyMs: Date.now() - parseStartedAt }
        );
      })
      .catch((error) => {
        sendResumeUploadResult(request, response, 422, {
          error: "Unable to parse this PDF. Check that it is valid and not password-protected.",
        }, false, { parseLatencyMs: Date.now() - parseStartedAt, errorCode: error?.name || "PDF_PARSE_ERROR" });
      });
  });
});

initializeDataStore()
  .then(() => {
    app.listen(port, "127.0.0.1", () => {
      console.log(`Server is listening on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("[startup] Application could not start.", error);
    process.exitCode = 1;
  });
