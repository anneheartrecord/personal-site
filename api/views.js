const VIEWS_HASH_KEY = "blog:views";
const MAX_BODY_BYTES = 2 * 1024;
const MAX_SLUG_LENGTH = 200;
// Blog ids are Astro glob-loader slugs: lowercase letters (incl. CJK), digits, dashes, underscores and nested-path slashes.
const SLUG_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}_\-/.]*$/u;

/** Send a JSON response from the serverless function.
 * @param {import("http").ServerResponse} response - Node response object.
 * @param {number} statusCode - HTTP status code.
 * @param {object} payload - JSON response payload.
 * @returns {void}
 */
const sendJson = (response, statusCode, payload) => {
  response.statusCode = statusCode;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(payload));
};

/** Read a bounded request body string.
 * @param {import("http").IncomingMessage & { body?: unknown }} request - Node request object.
 * @returns {Promise<string>} Request body text.
 */
const readBody = async (request) => {
  if (typeof request.body === "string") {
    return request.body;
  }

  if (request.body && typeof request.body === "object") {
    return JSON.stringify(request.body);
  }

  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body, "utf8") > MAX_BODY_BYTES) {
      throw new Error("request_body_too_large");
    }
  }
  return body;
};

/** Validate a blog post id sent by the client.
 * @param {unknown} slug - Raw slug field from the client.
 * @returns {string} The slug, or an empty string when it is not a plausible post id.
 */
const normalizeSlug = (slug) => {
  if (typeof slug !== "string") {
    return "";
  }
  const trimmed = slug.trim();
  if (!trimmed || trimmed.length > MAX_SLUG_LENGTH || trimmed.includes("..") || !SLUG_PATTERN.test(trimmed)) {
    return "";
  }
  return trimmed;
};

/** Read Upstash Redis REST credentials; the Vercel Marketplace integration may inject either naming scheme.
 * @returns {{ url: string, token: string } | null} Credentials, or null when no store is connected.
 */
const getRedisConfig = () => {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
};

/** Add one view to a post and return its new total.
 * @param {{ url: string, token: string }} redis - Upstash REST credentials.
 * @param {string} slug - Validated blog post id.
 * @returns {Promise<number>} View count after this view.
 */
const incrementViews = async (redis, slug) => {
  const redisResponse = await fetch(redis.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${redis.token}`,
      "Content-Type": "application/json; charset=utf-8",
    },
    body: JSON.stringify(["HINCRBY", VIEWS_HASH_KEY, slug, 1]),
  });

  if (!redisResponse.ok) {
    throw new Error(`redis_request_failed_${redisResponse.status}`);
  }

  const { result } = await redisResponse.json();
  const views = Number(result);
  if (!Number.isFinite(views)) {
    throw new Error("redis_bad_result");
  }
  return views;
};

/** Vercel serverless function for blog view counts: every POST is one view.
 * @param {import("http").IncomingMessage & { body?: unknown }} request - Incoming request.
 * @param {import("http").ServerResponse} response - Outgoing response.
 * @returns {Promise<void>} Resolves after the response is sent.
 */
export default async function handler(request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "method_not_allowed" });
    return;
  }

  const redis = getRedisConfig();
  if (!redis) {
    sendJson(response, 503, { error: "views_not_configured" });
    return;
  }

  try {
    const payload = JSON.parse(await readBody(request));
    const slug = normalizeSlug(payload.slug);

    if (!slug) {
      sendJson(response, 400, { error: "invalid_slug" });
      return;
    }

    const views = await incrementViews(redis, slug);
    sendJson(response, 200, { slug, views });
  } catch {
    sendJson(response, 500, { error: "views_failed" });
  }
}
