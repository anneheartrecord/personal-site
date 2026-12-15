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

const channels = ["blog", "ai-news"];

async function subscribe(formId, email, channel, source) {
  const subscription = { api_key: process.env.KIT_API_KEY, email };
  // Kit fields belong to the contact. Preserve AI News attribution on blog signups.
  if (channel === "ai-news") {
    const label = typeof source === "string" ? source : "";
    subscription.fields = { source: label.replace(/[^\w-]/g, "").slice(0, 40) || "ai-news" };
  }
  try {
    const result = await fetch(`${KIT_API_BASE_URL}/forms/${formId}/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(subscription),
      signal: AbortSignal.timeout(8000),
    });
    return result.ok;
  } catch {
    return false;
  }
}

// Legacy single-topic routes stay locked to their original form.
export function createSubscribeHandler(channel) {
  const unified = channel === "newsletter";
  if (!unified && !channels.includes(channel)) throw new Error("invalid_channel");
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

    const selected = unified ? channels.filter((name) => payload[name] === "1") : [channel];
    if (!selected.length) {
      return sendJson(response, 400, { error: "select_topic" });
    }

    const forms = {
      blog: process.env.KIT_BLOG_FORM_ID?.trim(),
      "ai-news": process.env.KIT_FORM_ID?.trim(),
    };
    const valid = (id) => /^[1-9]\d*$/.test(id ?? "");
    if (!process.env.KIT_API_KEY || !valid(forms["ai-news"]) ||
        (selected.includes("blog") && (!valid(forms.blog) || forms.blog === forms["ai-news"]))) {
      return sendJson(response, 503, { error: "subscription_not_configured" });
    }

    // Both forms can create the same Kit contact. Avoid racing the two writes.
    const accepted = [];
    for (const topic of selected) {
      if (await subscribe(forms[topic], email, topic, payload.source)) accepted.push(topic);
    }
    if (accepted.length !== selected.length) {
      return sendJson(response, 502, { error: "subscription_failed", accepted });
    }
    return sendJson(response, 200, { ok: true });
  };
}
