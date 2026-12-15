const KIT_API_BASE_URL = "https://api.convertkit.com/v3";
const MAX_BODY_BYTES = 16 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sendJson = (response, statusCode, payload) => {
  response.statusCode = statusCode;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(payload));
};

const readBody = async (request) => {
  const body = request.body;
  const chunks = [];
  let size = 0;
  const append = (chunk) => {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_BODY_BYTES) throw new RangeError("request_body_too_large");
    chunks.push(bytes);
  };

  if (body == null) {
    for await (const chunk of request) append(chunk);
  } else if (typeof body === "object" && !Buffer.isBuffer(body)) {
    append(JSON.stringify(body));
    return body;
  } else {
    append(body);
  }

  const text = Buffer.concat(chunks).toString("utf8");
  if (request.headers["content-type"]?.startsWith("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  return JSON.parse(text);
};

// Form membership determines the audience. Never use a client-provided form ID.
export function createSubscribeHandler(channel) {
  if (!["ai-news", "blog"].includes(channel)) throw new Error("invalid_channel");
  const blog = channel === "blog";
  return async function handler(request, response) {
    if (request.method !== "POST") {
      response.setHeader("Allow", "POST");
      return sendJson(response, 405, { error: "method_not_allowed" });
    }

    let payload;
    try {
      payload = await readBody(request);
    } catch (error) {
      return sendJson(response, error instanceof RangeError ? 413 : 400, { error: "invalid_body" });
    }
    if (payload?.website) return sendJson(response, 200, { ok: true });

    const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
      return sendJson(response, 400, { error: "invalid_email" });
    }

    const aiFormId = process.env.KIT_FORM_ID?.trim();
    const formId = blog ? process.env.KIT_BLOG_FORM_ID?.trim() : aiFormId;
    const apiKey = process.env.KIT_API_KEY;
    if (!apiKey || !/^[1-9]\d*$/.test(formId ?? "") || (blog && (!aiFormId || formId === aiFormId))) {
      return sendJson(response, 503, { error: "subscription_not_configured" });
    }

    const subscription = { api_key: apiKey, email };
    // Kit custom fields are shared across forms. Preserve existing AI News attribution.
    if (!blog) {
      const source = typeof payload.source === "string" ? payload.source : "";
      subscription.fields = { source: source.replace(/[^\w-]/g, "").slice(0, 40) || "ai-news" };
    }
    try {
      const result = await fetch(`${KIT_API_BASE_URL}/forms/${formId}/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(subscription),
        signal: AbortSignal.timeout(8000),
      });
      if (result.ok) return sendJson(response, 200, { ok: true });
    } catch {
      // Keep subscriber data and provider details out of errors.
    }
    return sendJson(response, 502, { error: "subscription_failed" });
  };
}
