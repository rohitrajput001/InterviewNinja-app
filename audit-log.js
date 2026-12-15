function logAuditEvent(event, details = {}) {
  const record = {
    timestamp: new Date().toISOString(),
    event,
    ...details,
  };

  console.info(`[audit] ${JSON.stringify(record)}`);
}

module.exports = { logAuditEvent };
