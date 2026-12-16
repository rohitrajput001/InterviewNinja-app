function parseInteger(name, fallback, minimum, maximum) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}.`);
  }
  return value;
}

function parseBoolean(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error(`${name} must be "true" or "false".`);
}

function parseRubricWeights() {
  const fallback = {
    communication: 4,
    strategy: 4,
    robustness: 4,
    impact: 4,
    execution: 4,
  };
  if (!process.env.RUBRIC_WEIGHTS?.trim()) return fallback;

  let weights;
  try {
    weights = JSON.parse(process.env.RUBRIC_WEIGHTS);
  } catch {
    throw new Error("RUBRIC_WEIGHTS must be a JSON object.");
  }
  const keys = Object.keys(fallback);
  if (
    !weights ||
    typeof weights !== "object" ||
    Array.isArray(weights) ||
    keys.some((key) => !Number.isInteger(weights[key]) || weights[key] < 0 || weights[key] > 20) ||
    Object.keys(weights).some((key) => !keys.includes(key)) ||
    keys.reduce((total, key) => total + weights[key], 0) !== 20
  ) {
    throw new Error("RUBRIC_WEIGHTS must define the five rubric dimensions as non-negative integers totaling 20.");
  }
  return Object.freeze({ ...weights });
}

const config = Object.freeze({
  port: parseInteger("PORT", 3000, 1, 65535),
  maxResumeBytes: parseInteger("MAX_RESUME_BYTES", 5 * 1024 * 1024, 1024, 25 * 1024 * 1024),
  aiRateLimitPerMinute: parseInteger("AI_RATE_LIMIT_PER_MINUTE", 30, 1, 1000),
  featureFlags: Object.freeze({
    followUps: parseBoolean("FEATURE_FOLLOW_UPS", true),
    hints: parseBoolean("FEATURE_HINTS", true),
  }),
  rubricWeights: parseRubricWeights(),
});

module.exports = config;
