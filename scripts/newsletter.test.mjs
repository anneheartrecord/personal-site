import assert from "node:assert/strict";
import test from "node:test";
import aiNews from "../api/ai-news-subscribe.js";
import blog from "../api/blog-subscribe.js";
import newsletter from "../api/newsletter-subscribe.js";

const email = "reader@example.com";

async function requestSignup(handler, body, contentType = "application/json") {
  const request = { method: "POST", headers: { "content-type": contentType }, body };
  const response = {
    setHeader() {},
    end(text) { this.payload = JSON.parse(text); },
  };
  await handler(request, response);
  return { status: response.statusCode, payload: response.payload };
}

async function submit(...args) {
  return (await requestSignup(...args)).status;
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

test("shared form subscribes only to explicit choices and reports partial success", async (t) => {
  const original = process.env;
  process.env = { KIT_FORM_ID: "10", KIT_BLOG_FORM_ID: "20", KIT_API_KEY: "test" };
  t.after(() => { process.env = original; });
  const requests = [];
  let failing;
  t.mock.method(globalThis, "fetch", async (url) => {
    const id = new URL(url).pathname.split("/")[3];
    requests.push(id);
    return { ok: id !== failing };
  });

  const both = { email, blog: "1", "ai-news": "1" };
  assert.equal(await submit(newsletter, { email, formId: "99", channel: "blog" }), 400);
  assert.equal(await submit(newsletter, { email, blog: "0", "ai-news": "false" }), 400);
  assert.equal(await submit(newsletter, { ...both, website: "spam" }), 200);
  assert.equal(await submit(newsletter, { ...both, email: "invalid" }), 400);
  assert.deepEqual(requests, []);

  assert.equal(await submit(newsletter, { email, blog: "1" }), 200);
  assert.deepEqual(requests.splice(0), ["20"]);
  assert.equal(await submit(newsletter, { email, "ai-news": "1" }), 200);
  assert.deepEqual(requests.splice(0), ["10"]);
  assert.equal(await submit(newsletter, "email=reader%40example.com&blog=1&ai-news=1", "application/x-www-form-urlencoded"), 200);
  assert.deepEqual(requests.splice(0), ["20", "10"]);

  for (const [id, accepted] of [["10", "blog"], ["20", "ai-news"]]) {
    failing = id;
    assert.deepEqual(await requestSignup(newsletter, both), {
      status: 502, payload: { error: "subscription_failed", accepted: [accepted] },
    });
    assert.deepEqual(requests.splice(0), ["20", "10"]);
  }
  process.env.KIT_BLOG_FORM_ID = "10";
  assert.equal(await submit(newsletter, both), 503);
  assert.deepEqual(requests, []);
});
