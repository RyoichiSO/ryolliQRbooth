// shared bits for the share endpoints (the leading underscore keeps Vercel from
// exposing this file as its own route)
const KEEP_DAYS = 7;
const KEEP_MS = KEEP_DAYS * 24 * 60 * 60 * 1000;
const ID_RE = /^[A-Za-z0-9_-]{12}$/;

function json(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json").json(body);
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (typeof origin !== "string" || typeof host !== "string") return false;
  try {
    const o = new URL(origin);
    return (o.protocol === "https:" || o.protocol === "http:") && o.host.toLowerCase() === host.toLowerCase();
  } catch (_) {
    return false;
  }
}

// Vercel names this BLOB_READ_WRITE_TOKEN, or <PREFIX>_READ_WRITE_TOKEN if a custom prefix
// was chosen when the store was connected. Accept either.
function blobToken() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return process.env.BLOB_READ_WRITE_TOKEN;
  const k = Object.keys(process.env).find(n => /_READ_WRITE_TOKEN$/.test(n) && process.env[n]);
  return k ? process.env[k] : "";
}

module.exports = { blobToken, KEEP_DAYS, KEEP_MS, ID_RE, json, isSameOrigin };
