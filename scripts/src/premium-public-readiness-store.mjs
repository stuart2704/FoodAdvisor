const BRANCH = "premium-readiness-monitor-state";
const FILE = "premium-readiness.json";

// A dedicated GitHub branch is independent of the monitored API, its database,
// App Storage, deployment filesystem and runner caches. SHA writes fail closed.
export function createGitHubStore({ repository, token, fetchImpl = fetch }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository ?? "") || !token) {
    throw new Error("GitHub repository and job token are required.");
  }
  const base = `https://api.github.com/repos/${repository}`;
  let sha;
  async function api(path, method = "GET", body) {
    let response;
    try {
      response = await fetchImpl(`${base}${path}`, {
        method,
        redirect: "error",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("GitHub request failed");
      return await response.json();
    } catch {
      throw new Error("GitHub monitor state unavailable; no notification sent or retried.");
    }
  }
  const encode = (state) => Buffer.from(`${JSON.stringify(state, null, 2)}\n`).toString("base64");
  return {
    async load() {
      const file = await api(`/contents/${FILE}?ref=${BRANCH}`);
      if (!file || file.encoding !== "base64" || typeof file.sha !== "string") {
        throw new Error("Missing monitor state. Initialize once from the trusted default branch.");
      }
      sha = file.sha;
      try {
        return JSON.parse(Buffer.from(file.content, "base64").toString("utf8"));
      } catch {
        throw new Error("Corrupt monitor state; operator review required.");
      }
    },
    async save(state) {
      if (!sha) throw new Error("Load monitor state before saving.");
      const updated = await api(`/contents/${FILE}`, "PUT", {
        message: "Update external Premium readiness incident",
        branch: BRANCH,
        sha,
        content: encode(state),
      });
      if (!updated?.content?.sha) throw new Error("Monitor state write not acknowledged.");
      sha = updated.content.sha;
    },
    async initialize(state) {
      // An existing branch, even with a missing/corrupt file, must never reset
      // deduplication. Such cases require explicit operator investigation.
      if (await api(`/git/ref/heads/${BRANCH}`)) return;
      const blob = await api("/git/blobs", "POST", { content: encode(state), encoding: "base64" });
      if (!blob?.sha) throw new Error("Could not initialize state blob.");
      const tree = await api("/git/trees", "POST", {
        tree: [{ path: FILE, mode: "100644", type: "blob", sha: blob.sha }],
      });
      if (!tree?.sha) throw new Error("Could not initialize state tree.");
      const commit = await api("/git/commits", "POST", {
        message: "Initialize external Premium readiness incident state",
        tree: tree.sha,
        parents: [],
      });
      if (!commit?.sha) throw new Error("Could not initialize state commit.");
      const ref = await api("/git/refs", "POST", {
        ref: `refs/heads/${BRANCH}`,
        sha: commit.sha,
      });
      if (!ref?.ref) throw new Error("State branch initialization not acknowledged.");
    },
  };
}
