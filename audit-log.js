const { saveAuditEvent } = require("./data-store");

const records = [];

function logAuditEvent(event, details = {}) {
  const record = {
    timestamp: new Date().toISOString(),
    event,
    ...details,
  };

  console.info(`[audit] ${JSON.stringify(record)}`);
  records.push(record);
  if (records.length > 500) records.shift();
  saveAuditEvent(record).catch((error) => {
    console.error("[audit] Could not persist audit event.", {
      code: typeof error?.code === "string" ? error.code : undefined,
      message: error instanceof Error ? error.message : "Unknown storage error",
    });
  });
}

function getAuditEvents() { return records.slice().reverse(); }

module.exports = { logAuditEvent, getAuditEvents };
