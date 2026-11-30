import { pathToFileURL } from "node:url";
import { createGitHubStore } from "./premium-public-readiness-store.mjs";

// Verified using deployment metadata, not a preview hostname.
export const READINESS_URL = "https://www.thefoodadvisor.co.uk/api/premium/readiness";
export const FAILURE_THRESHOLD = 3;
const MAX_BODY_BYTES = 4096;

export function initialState() {
  return { version: 1, url: READINESS_URL, failures: 0, incident: null, setupNotice: null };
}

export function validateState(state) {
  if (
    !state || state.version !== 1 || state.url !== READINESS_URL ||
    !Number.isInteger(state.failures) || state.failures < 0 ||
    state.failures > FAILURE_THRESHOLD ||
    ![undefined, null, "claimed", "acknowledged", "unacknowledged"].includes(state.setupNotice) ||
    !(state.incident === null || (
      typeof state.incident === "object" &&
      typeof state.incident.id === "string" &&
      Number.isFinite(Date.parse(state.incident.id)) &&
      ["claimed", "acknowledged", "unacknowledged"].includes(state.incident.alert) &&
      [null, "claimed", "acknowledged", "unacknowledged"].includes(state.incident.recovery)
    )) ||
    (state.incident !== null && state.failures !== FAILURE_THRESHOLD) ||
    (state.incident === null && state.failures === FAILURE_THRESHOLD)
  ) throw new Error("Monitor state is invalid; do not reset it during an incident.");
  return state;
}

// Commission the actual configured channel once, without inventing an outage.
// The durable claim also prevents a manual initialization rerun from resending.
export async function verifySlackSetup({ store, notify }) {
  const state = validateState(await store.load());
  if (state.setupNotice === "acknowledged") return;
  if (state.setupNotice) throw new Error("Setup delivery needs review; it will not be resent automatically.");
  state.setupNotice = "claimed";
  await store.save(state);
  const acknowledged = await notify(
    `The Food Advisor: external Premium readiness monitor setup test.\n${READINESS_URL}\n` +
    "Slack delivery is being verified. This is not an outage alert and no payment or checkout was attempted.",
  );
  state.setupNotice = acknowledged ? "acknowledged" : "unacknowledged";
  await store.save(state);
  if (!acknowledged) throw new Error("Slack setup delivery was not acknowledged; operator review required.");
}

async function boundedText(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Empty response");
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) throw new Error("Oversized response");
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString("utf8");
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function probeReadiness(fetchImpl = fetch, timeoutMs = 20_000) {
  try {
    const response = await fetchImpl(READINESS_URL, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      headers: { Accept: "application/json", "Cache-Control": "no-cache, no-store" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return { ready: false, reason: `HTTP ${response.status}` };
    }
    const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (mime !== "application/json") {
      await response.body?.cancel();
      return { ready: false, reason: "Expected application/json, not an HTML fallback" };
    }
    const body = JSON.parse(await boundedText(response));
    if (!body || Array.isArray(body) || Object.keys(body).length !== 1 || body.status !== "ready") {
      return { ready: false, reason: "Unexpected readiness status or response shape" };
    }
    return { ready: true, reason: "ready" };
  } catch {
    // Do not log arbitrary response bodies, network errors or request credentials.
    return { ready: false, reason: "Network, timeout, oversized body or invalid JSON" };
  }
}

export function slackSender(webhook, fetchImpl = fetch) {
  const url = new URL(webhook);
  if (url.protocol !== "https:" || url.hostname !== "hooks.slack.com" ||
      url.port || url.username || url.password || url.search || url.hash ||
      !/^\/services\/[^/]+\/[^/]+\/[^/]+$/.test(url.pathname)) {
    throw new Error("Configure the approved Slack incoming webhook in GitHub Secrets.");
  }
  return async (text) => {
    try {
      const response = await fetchImpl(webhook, {
        method: "POST",
        redirect: "manual",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(15_000),
      });
      return response.status === 200 && (await boundedText(response)).trim() === "ok";
    } catch {
      return false;
    }
  };
}

// State is persisted BEFORE sending. A lost Slack acknowledgement must never
// cause an automatic resend; recovery only follows an acknowledged activation.
export async function runCheck({ store, probe = probeReadiness, notify, now = () => new Date().toISOString() }) {
  let state = validateState(await store.load());
  const result = await probe();
  let deliveryFailed = false;
  if (!result.ready) {
    if (state.incident) {
      return { ...result, active: true, deliveryNeedsReview: state.incident.alert !== "acknowledged" };
    }
    state.failures++;
    if (state.failures < FAILURE_THRESHOLD) {
      await store.save(state);
      return { ...result, active: false };
    }
    state.incident = { id: now(), alert: "claimed", recovery: null };
    await store.save(state);
    const acknowledged = await notify(
      `The Food Advisor: published Premium readiness FAILED after ${FAILURE_THRESHOLD} consecutive checks.\n` +
      `${READINESS_URL}\nReason: ${result.reason}\nIncident: ${state.incident.id}\n` +
      "Do not direct owners to checkout. This monitor only performs a read-only GET.",
    );
    state.incident.alert = acknowledged ? "acknowledged" : "unacknowledged";
    await store.save(state);
    deliveryFailed = !acknowledged;
  } else {
    // Keep an explicit failure in the external run history when an earlier
    // attempt was interrupted or unacknowledged, even if the URL recovered.
    deliveryFailed = state.incident !== null && (
      state.incident.alert !== "acknowledged" ||
      ["claimed", "unacknowledged"].includes(state.incident.recovery)
    );
    if (state.incident?.alert === "acknowledged" && state.incident.recovery === null) {
      state.incident.recovery = "claimed";
      await store.save(state);
      const acknowledged = await notify(
        `The Food Advisor: published Premium readiness RECOVERED.\n${READINESS_URL}\n` +
        `Incident: ${state.incident.id}\nHTTP 200 and exactly {"status":"ready"} verified. No checkout was attempted.`,
      );
      state.incident.recovery = acknowledged ? "acknowledged" : "unacknowledged";
      await store.save(state);
      deliveryFailed = !acknowledged;
    }
    if (state.failures !== 0 || state.incident !== null) {
      await store.save({ ...state, failures: 0, incident: null });
    }
  }
  return { ...result, active: !result.ready && state.incident !== null, deliveryNeedsReview: deliveryFailed };
}

async function main() {
  // Validate configuration before changing incident state.
  if (!process.env.PREMIUM_READINESS_SLACK_WEBHOOK) {
    throw new Error("Missing GitHub secret PREMIUM_READINESS_SLACK_WEBHOOK; monitoring is not active.");
  }
  const notify = slackSender(process.env.PREMIUM_READINESS_SLACK_WEBHOOK);
  const store = createGitHubStore({
    repository: process.env.GITHUB_REPOSITORY,
    token: process.env.GITHUB_TOKEN,
  });
  if (process.env.INITIALIZE_MONITOR === "true") {
    await store.initialize(initialState());
    console.log("External monitor state initialized (existing state is never overwritten).");
    await verifySlackSetup({ store, notify });
    console.log("Slack setup test acknowledged; no payment or checkout was attempted.");
  }
  const result = await runCheck({ store, notify });
  console.log(JSON.stringify(result));
  if (!result.ready || result.deliveryNeedsReview) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error("External Premium monitor failed. Inspect configuration, state and Slack delivery; no automatic notification retry.");
    process.exitCode = 1;
  });
}
