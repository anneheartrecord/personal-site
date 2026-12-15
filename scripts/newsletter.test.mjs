import assert from "node:assert/strict";
import test from "node:test";
import aiNews from "../api/ai-news-subscribe.js";
import blog from "../api/blog-subscribe.js";

const email = "reader@example.com";

async function submit(handler, body, contentType = "application/json") {
  const request = { method: "POST", headers: { "content-type": contentType }, body };
  const response = {
    setHeader() {},
    end(text) { this.payload = JSON.parse(text); },
  };
  await handler(request, response);
  return response.statusCode;
}

test("signup uses only the server-selected form and never defaults to the other audience", async (t) => {
  const original = process.env;
  process.env = { KIT_FORM_ID: "10", KIT_API_KEY: "test" };
  t.after(() => { process.env = original; });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push([url, JSON.parse(options.body)]);
    return { ok: calls.length < 3 };
  });

  assert.equal(await submit(blog, { email }), 503);
  process.env.KIT_BLOG_FORM_ID = "10";
  assert.equal(await submit(blog, { email }), 503);
  process.env.KIT_BLOG_FORM_ID = "20";
  assert.equal(await submit(blog, { email: "invalid" }), 400);
  assert.equal(await submit(blog, "{"), 400);
  assert.equal(await submit(blog, { email, website: "bot" }), 200);
  assert.equal(await submit(blog, { email, junk: "x".repeat(17000) }), 413);
  assert.equal(calls.length, 0);

  assert.equal(await submit(blog, { email, channel: "ai-news", formId: "10" }), 200);
  assert.equal(await submit(aiNews, "email=reader%40example.com&source=home-ai-news", "application/x-www-form-urlencoded"), 200);
  assert.deepEqual(calls, [
    ["https://api.convertkit.com/v3/forms/20/subscribe", { api_key: "test", email }],
    ["https://api.convertkit.com/v3/forms/10/subscribe", { api_key: "test", email, fields: { source: "home-ai-news" } }],
  ]);
  assert.equal(await submit(blog, { email }), 502);
});
