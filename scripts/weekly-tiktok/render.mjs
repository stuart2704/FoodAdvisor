import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import path from "node:path";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { weeklyEdition } from "./schedule.mjs";

// Infrastructure only: record the approved video composition, do not recreate it.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const film = path.join(root, "artifacts/food-advisor-weekly-tiktok");
const out = path.resolve(process.env.TIKTOK_OUTPUT_DIR ?? path.join(root, "generated-artifacts/weekly-tiktok"));
const edition = process.env.TIKTOK_EDITION ?? weeklyEdition();
if (!/^\d{4}-\d{2}-\d{2}$/.test(edition) || Number.isNaN(Date.parse(`${edition}T00:00:00Z`)))
  throw new Error("Invalid weekly edition date.");
const toolchain = path.resolve(process.env.TIKTOK_TOOLCHAIN_DIR ?? film);
const tools = createRequire(path.join(toolchain, "package.json"));
const load = name => import(pathToFileURL(tools.resolve(name)).href);
const [{ createServer }, { default: react }, { default: tailwind }] = await Promise.all([
  load("vite"), load("@vitejs/plugin-react"), load("@tailwindcss/vite"),
]);
const playwright = await load("playwright");
const { chromium } = playwright.default ?? playwright;
const manifest = JSON.parse(await readFile(path.join(film, "public/render-manifest.json"), "utf8"));
const duration = Number(manifest.durationSeconds);
if (!(duration > 0 && duration <= 60)) throw new Error("Film duration must be between zero and sixty seconds.");
const audio = path.resolve(film, "public", manifest.audioPath);
if (!audio.startsWith(`${path.join(film, "public")}${path.sep}`)) throw new Error("Invalid film audio path.");
await stat(audio);
await mkdir(out, { recursive: true });
// Do not resolve package.json exports: several dependencies deliberately hide it.
const aliases = ["react", "react-dom", "framer-motion", "lucide-react", "clsx", "tailwind-merge", "tailwindcss"]
  .map(name => ({ find: name, replacement: path.join(toolchain, "node_modules", name) }));
const server = await createServer({
  configFile: false, root: film, base: "/", plugins: [react(), tailwind()],
  resolve: { alias: [{ find: "@", replacement: path.join(film, "src") }, ...aliases] },
  server: { host: "127.0.0.1", port: 0, fs: { allow: [root, toolchain] } },
  css: { postcss: { plugins: [] } },
});
let browser;
try {
  await server.listen();
  const port = server.httpServer.address().port;
  browser = await chromium.launch({
    ...(process.env.TIKTOK_CHROMIUM_PATH ? { executablePath: process.env.TIKTOK_CHROMIUM_PATH } : {}),
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
  });
  const context = await browser.newContext({
    viewport: { width: 1080, height: 1920 },
    recordVideo: { dir: path.join(out, "recording"), size: { width: 1080, height: 1920 } },
  });
  await context.addInitScript(() => {
    window.startRecording = async () => { window.__weeklyRenderStart = Date.now(); };
    window.stopRecording = () => { window.__weeklyRenderStop = Date.now(); };
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/?edition=${edition}&render=1`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__weeklyRenderStart > 0 || document.body.dataset.renderError, { timeout: 30_000 });
  const preloadError = await page.evaluate(() => document.body.dataset.renderError);
  if (preloadError) throw new Error(`Film preload failed: ${preloadError}`);
  const start = await page.evaluate(() => window.__weeklyRenderStart);
  await page.waitForFunction(() => window.__weeklyRenderStop > 0, { timeout: (duration + 20) * 1000 });
  if (errors.length) throw new Error(`Video page failed: ${errors.join("; ")}`);
  const measured = await page.evaluate(() => window.__replitVideoTotalDurationMs);
  if (Math.abs(measured / 1000 - duration) > .05) throw new Error("Render manifest and scene durations disagree.");
  const stop = await page.evaluate(() => window.__weeklyRenderStop);
  const video = page.video();
  await context.close();
  const recording = await video.path();
  const filename = `food-advisor-tiktok-${edition}.mp4`;
  const destination = path.join(out, filename);
  const ffmpeg = process.env.FFMPEG_PATH ?? "ffmpeg";
  // Playwright's recorder starts on its first compositor frame, not newPage().
  // Derive the preroll from media time; wall-clock navigation time can discard
  // real opening scenes when dependencies/fonts load before that first frame.
  const rawProbe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_format", "-of", "json", recording], { encoding: "utf8" }));
  const timeline = (stop - start) / 1000;
  // Small timer drift under software rendering can be normalized, but a stalled
  // browser must never be presented as a completed on-time film.
  if (timeline < duration - .5 || timeline > duration * 1.25)
    throw new Error(`Film playback stalled (${timeline.toFixed(3)}s for ${duration}s); export stopped.`);
  const offset = Math.max(0, Number(rawProbe.format.duration) - timeline);
  execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y",
    "-ss", offset.toFixed(3), "-i", recording, "-i", audio, "-t", String(duration),
    "-map", "0:v:0", "-map", "1:a:0", "-vf", `setpts=(PTS-STARTPTS)*${duration / timeline}`,
    "-c:v", "libx264", "-preset", "fast",
    "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac",
    "-b:a", "160k", "-movflags", "+faststart", destination], { timeout: 120_000 });
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", destination], { encoding: "utf8" }));
  const picture = probe.streams.find(s => s.codec_type === "video");
  const sound = probe.streams.find(s => s.codec_type === "audio");
  if (picture?.codec_name !== "h264" || picture.width !== 1080 || picture.height !== 1920
    || sound?.codec_name !== "aac" || Math.abs(Number(probe.format.duration) - duration) > .2
    || Math.abs(Number(picture.duration) - duration) > .2)
    throw new Error("Export verification failed; do not upload this recording.");
  const caption = "Explore Cardiff restaurant listings with The Food Advisor. Restaurant owners: ask about Food Advisor Pro and its package allowances. thefoodadvisor.co.uk\n\nAI-generated food inspiration, not a restaurant dish.\n#TheFoodAdvisor #CardiffFood #CardiffRestaurants";
  await writeFile(path.join(out, "caption.txt"), caption);
  await writeFile(path.join(out, "export.json"), JSON.stringify({
    edition, filename, durationSeconds: Number(probe.format.duration), width: picture.width,
    height: picture.height, videoCodec: picture.codec_name, audioCodec: sound.codec_name,
    capturedTimelineSeconds: timeline, preparedEditions: true, automaticTikTokPosting: false,
  }, null, 2));
  console.log(JSON.stringify({ edition, destination, verified: true }));
} finally {
  await browser?.close();
  await server.close();
}
