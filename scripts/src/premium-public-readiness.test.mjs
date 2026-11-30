import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initialState, validateState, READINESS_URL, probeReadiness, runCheck, slackSender, verifySlackSetup } from "./premium-public-readiness.mjs";
import { createGitHubStore } from "./premium-public-readiness-store.mjs";

const json = (body, status = 200, mime = "application/json") =>
  new Response(body, { status, headers: { "Content-Type": mime } });
const failed = async () => ({ ready: false, reason: "HTTP 503" });
const ready = async () => ({ ready: true, reason: "ready" });
const id = "2026-10-17T15:00:00.000Z";
function fixture(state = initialState()) {
  let durable = structuredClone(state);
  const messages = [];
  const writes = [];
  const store = {
    async load() { return structuredClone(durable); },
    async save(next) {
      validateState(next);
      durable = structuredClone(next);
      writes.push(structuredClone(next));
    },
  };
  return {
    store, messages, writes,
    state: () => structuredClone(durable),
    async run(probe = failed, notify = async text => { messages.push(text); return true; }) {
      return runCheck({ store, probe, notify, now: () => id });
    },
  };
}

test("probe uses only the verified read-only GET; redirects and caches are disabled", async () => {
  let calls = 0;
  const result = await probeReadiness(async (url, options) => {
    calls++;
    assert.equal(url, READINESS_URL);
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "manual");
    assert.equal(options.cache, "no-store");
    assert.equal(options.body, undefined);
    assert.ok(options.signal);
    return json('{"status":"ready"}', 200, "application/json; charset=utf-8");
  });
  assert.equal(calls, 1);
  assert.equal(result.ready, true);
});

for (const [label, body, status, mime] of [
  ["503 unavailable", '{"status":"unavailable"}', 503, "application/json"],
  ["redirect", "", 302, "text/html"],
  ["404", "", 404, "application/json"],
  ["204", null, 204, "application/json"],
  ["HTML fallback", "<html>ready</html>", 200, "text/html"],
  ["JSON served as HTML", '{"status":"ready"}', 200, "text/html"],
  ["HTML served as JSON", "<html>ready</html>", 200, "application/json"],
  ["wrong status", '{"status":"Ready"}', 200, "application/json"],
  ["extra fields", '{"status":"ready","error":"failed"}', 200, "application/json"],
  ["null", "null", 200, "application/json"],
  ["array", '["ready"]', 200, "application/json"],
  ["malformed JSON", "{", 200, "application/json"],
  ["oversized body", " ".repeat(4097), 200, "application/json"],
]) {
  test(`rejects ${label}`, async () => {
    assert.equal((await probeReadiness(async () => json(body, status, mime))).ready, false);
  });
}

test("DNS/connection/TLS failures are sanitized", async () => {
  const result = await probeReadiness(async () => { throw new Error("private detail"); });
  assert.equal(result.ready, false);
  assert.ok(!JSON.stringify(result).includes("private detail"));
});

test("timeout covers body reads as well as connection", async () => {
  const keepAlive = setTimeout(() => {}, 1000);
  try {
    const result = await probeReadiness(async (_url, { signal }) => {
      const stream = new ReadableStream({
        start(controller) {
          signal.addEventListener("abort", () => controller.error(new Error("aborted")), { once: true });
        },
      });
      return new Response(stream, { headers: { "Content-Type": "application/json" } });
    }, 10);
    assert.equal(result.ready, false);
  } finally { clearTimeout(keepAlive); }
});

test("three failures across independent runs alert once; continuing failure does not write or send", async () => {
  const f = fixture();
  await f.run(); await f.run();
  assert.equal(f.messages.length, 0);
  await f.run();
  assert.equal(f.messages.length, 1);
  assert.equal(f.state().incident.alert, "acknowledged");
  const writes = f.writes.length;
  for (let i = 0; i < 5; i++) await f.run();
  assert.equal(f.writes.length, writes);
  assert.equal(f.messages.length, 1);
  assert.match(f.messages[0], /HTTP 503/);
  assert.match(f.messages[0], /No|read-only/);
});

test("healthy run resets consecutive failures, and healthy idle runs do not write", async () => {
  const f = fixture();
  await f.run(); await f.run();
  await f.run(ready);
  assert.deepEqual(f.state(), initialState());
  const writes = f.writes.length;
  await f.run(ready);
  assert.equal(f.writes.length, writes);
  await f.run(); await f.run();
  assert.equal(f.messages.length, 0);
});

test("setup message is claimed durably, sent once and preserved across recovery", async () => {
  const f = fixture();
  let sent = 0;
  const notify = async text => {
    assert.equal(f.state().setupNotice, "claimed");
    assert.match(text, /setup test/);
    assert.match(text, /not an outage/);
    sent++;
    return true;
  };
  await verifySlackSetup({ store: f.store, notify });
  await verifySlackSetup({ store: f.store, notify });
  assert.equal(sent, 1);
  await f.run(); await f.run(); await f.run(); await f.run(ready);
  assert.equal(f.state().setupNotice, "acknowledged");
  await verifySlackSetup({ store: f.store, notify });
  assert.equal(sent, 1);
});

test("uncertain setup delivery fails visibly and is not retried", async () => {
  const f = fixture();
  let sent = 0;
  const notify = async () => { sent++; return false; };
  await assert.rejects(verifySlackSetup({ store: f.store, notify }), /not acknowledged/);
  await assert.rejects(verifySlackSetup({ store: f.store, notify }), /not be resent/);
  assert.equal(sent, 1);
  assert.equal(f.state().setupNotice, "unacknowledged");
});

test("acknowledged incident recovers once, then a new incident can notify", async () => {
  const f = fixture();
  await f.run(); await f.run(); await f.run();
  await f.run(ready); await f.run(ready);
  assert.equal(f.messages.length, 2);
  assert.match(f.messages[1], /RECOVERED/);
  assert.deepEqual(f.state(), initialState());
  await f.run(); await f.run(); await f.run();
  assert.equal(f.messages.length, 3);
});

test("claim is durable before Slack; uncertain send never retries or authorizes recovery", async () => {
  const f = fixture();
  await f.run(); await f.run();
  let attempts = 0;
  const notify = async () => {
    attempts++;
    assert.equal(f.state().incident.alert, "claimed");
    return false;
  };
  assert.equal((await f.run(failed, notify)).deliveryNeedsReview, true);
  await f.run(failed, notify);
  assert.equal(attempts, 1);
  assert.equal((await f.run(ready, notify)).deliveryNeedsReview, true);
  assert.equal(attempts, 1);
  assert.deepEqual(f.state(), initialState());
});

test("restart after alert claim or recovery claim cannot replay messages", async () => {
  for (const [alert, recovery] of [["claimed", null], ["acknowledged", "claimed"]]) {
    const f = fixture({
      ...initialState(), failures: 3, incident: { id, alert, recovery },
    });
    const result = await f.run(ready);
    assert.equal(result.deliveryNeedsReview, true);
    assert.equal(f.messages.length, 0);
  }
});

test("failed read/write coordination never sends an unclaimed notification", async () => {
  for (const operation of ["load", "save"]) {
    const f = fixture({ ...initialState(), failures: 2 });
    f.store[operation] = async () => { throw new Error("state unavailable"); };
    await assert.rejects(f.run());
    assert.equal(f.messages.length, 0);
  }
});

test("corrupt state or mismatched target is never silently reset", async () => {
  for (const state of [null, {}, { ...initialState(), url: "https://preview.replit.dev" },
    { ...initialState(), failures: -1 }, { ...initialState(), failures: 3 }]) {
    const f = fixture(state);
    await assert.rejects(f.run(), /invalid/);
    assert.equal(f.messages.length, 0);
    assert.equal(f.writes.length, 0);
  }
});

test("Slack uses a bounded single POST and requires exact provider acknowledgement", async () => {
  const webhook = "https://hooks.slack.com/services/test/test/test";
  for (const [status, body, expected] of [[200, "ok", true], [200, "error", false], [429, "retry", false], [302, "", false]]) {
    let calls = 0;
    const notify = slackSender(webhook, async (url, options) => {
      calls++;
      assert.equal(url, webhook);
      assert.equal(options.method, "POST");
      assert.equal(options.redirect, "manual");
      assert.deepEqual(JSON.parse(options.body), { text: "test" });
      return new Response(body, { status });
    });
    assert.equal(await notify("test"), expected);
    assert.equal(calls, 1);
  }
  assert.equal(await slackSender(webhook, async () => { throw new Error("lost ack"); })("test"), false);
  for (const url of ["https://example.com/services/a/b/c", "http://hooks.slack.com/services/a/b/c",
    `${webhook}?secret=x`, "https://hooks.slack.com@evil.test/services/a/b/c"]) {
    assert.throws(() => slackSender(url));
  }
});

test("GitHub state store uses compare-and-swap and fails on conflict", async () => {
  const calls = [];
  let conflict = false;
  const store = createGitHubStore({
    repository: "owner/repo", token: "fake",
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (options.method === "GET") return json(JSON.stringify({
        sha: "old-sha", encoding: "base64",
        content: Buffer.from(JSON.stringify(initialState())).toString("base64"),
      }));
      assert.equal(JSON.parse(options.body).sha, conflict ? "new-sha" : "old-sha");
      return conflict ? json("{}", 409) : json('{"content":{"sha":"new-sha"}}');
    },
  });
  assert.deepEqual(await store.load(), initialState());
  await store.save(initialState());
  conflict = true;
  await assert.rejects(store.save(initialState()), /unavailable/);
  assert.ok(calls.every(c => c.url.startsWith("https://api.github.com/repos/owner/repo/")));
  assert.equal(JSON.parse(calls[1].options.body).branch, "premium-readiness-monitor-state");
});

test("missing GitHub state fails closed instead of recreating deduplication", async () => {
  const store = createGitHubStore({
    repository: "owner/repo", token: "fake", fetchImpl: async () => json("{}", 404),
  });
  await assert.rejects(store.load(), /Initialize once/);
  await assert.rejects(store.save(initialState()), /Load monitor state/);
});

test("explicit initialization creates an isolated orphan branch; existing branch is untouched", async () => {
  const paths = [];
  const store = createGitHubStore({
    repository: "owner/repo", token: "fake",
    fetchImpl: async (url, options) => {
      const path = url.replace("https://api.github.com/repos/owner/repo", "");
      paths.push(path);
      if (options.method === "GET") return json("{}", 404);
      const body = JSON.parse(options.body);
      if (path === "/git/commits") assert.deepEqual(body.parents, []);
      return json(JSON.stringify(path === "/git/refs" ? { ref: body.ref } : { sha: "sha" }));
    },
  });
  await store.initialize(initialState());
  assert.deepEqual(paths, ["/git/ref/heads/premium-readiness-monitor-state", "/git/blobs", "/git/trees", "/git/commits", "/git/refs"]);
  let calls = 0;
  const existing = createGitHubStore({
    repository: "owner/repo", token: "fake",
    fetchImpl: async () => { calls++; return json('{"ref":"existing"}'); },
  });
  await existing.initialize(initialState());
  assert.equal(calls, 1);
});

test("workflow is scheduled externally, restricted to trusted default branch, with no application start", async () => {
  const yaml = await readFile(new URL("../../.github/workflows/premium-public-readiness.yml", import.meta.url), "utf8");
  assert.match(yaml, /cron: "4-59\/5 \* \* \* \*"/);
  assert.match(yaml, /cancel-in-progress: false/);
  assert.match(yaml, /github\.event\.repository\.default_branch/);
  assert.match(yaml, /persist-credentials: false/);
  assert.doesNotMatch(yaml, /pull_request|pnpm|api-server.*dev|checkout\/sessions/);
});
