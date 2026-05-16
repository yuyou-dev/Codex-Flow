import { spawn } from "node:child_process";
import { constants } from "node:fs";
import { access, copyFile, mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, extname, isAbsolute, relative, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { Artifact, WrapperCommandResponse } from "@workflow-studio/workflow-core";
import { PRIVATE_CODEX_HOME_DIR, REPO_ROOT, ensureRuntimeDirs, runNodeDir, runtimeUrlForPath } from "./runtime.js";

export const CODEX_IMAGE_PROVIDER = "codex-cli";
export const CODEX_IMAGE_RUNTIME = "codex-cli";
export const CODEX_IMAGE_MODEL = "gpt-image-2";

const IMAGE_SUFFIXES = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const DEFAULT_CODEX_IMAGE_TIMEOUT_MS = 30 * 60 * 1000;
const CODEX_HOME_FILES = ["auth.json", "config.toml", "installation_id", "version.json"];

type ProcessResult = {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
};

export function isCodexImageCommand(command: string): boolean {
  return command === "text2image" || command === "image2image" || command === "image_upscale";
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  }
  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }
  return [];
}

function timeoutMs(): number {
  const raw = Number(process.env.CODEX_IMAGE_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_CODEX_IMAGE_TIMEOUT_MS;
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function copyIfPresent(source: string, target: string): Promise<void> {
  if (!(await exists(source)) || (await exists(target))) {
    return;
  }
  await copyFile(source, target);
}

async function prepareCodexHome(runId: string, nodeId: string): Promise<string> {
  const codexHome = resolve(PRIVATE_CODEX_HOME_DIR, runId, nodeId);
  await mkdir(codexHome, { recursive: true });
  await Promise.all(["sessions", "generated_images", "log", "tmp", "memories"].map((child) => mkdir(resolve(codexHome, child), { recursive: true })));

  const sourceHome = resolve(process.env.CODEX_HOME ?? resolve(homedir(), ".codex"));
  await Promise.all(CODEX_HOME_FILES.map((filename) => copyIfPresent(resolve(sourceHome, filename), resolve(codexHome, filename))));
  return codexHome;
}

function mimeTypeForImage(path: string): string {
  const extension = extname(path).toLowerCase();
  if (extension === ".png") {
    return "image/png";
  }
  if (extension === ".webp") {
    return "image/webp";
  }
  return "image/jpeg";
}

async function artifactForImage(path: string): Promise<Artifact> {
  return {
    assetId: randomUUID(),
    kind: "image",
    filename: basename(path),
    localPath: path,
    previewUrl: runtimeUrlForPath(path),
    mimeType: mimeTypeForImage(path),
    source: "result",
  };
}

function outputPathFor(runId: string, nodeId: string): string {
  return resolve(runNodeDir(runId, nodeId), "codex-image.png");
}

function messagePathFor(runId: string, nodeId: string): string {
  return resolve(runNodeDir(runId, nodeId), "codex-last-message.txt");
}

function logsPathFor(runId: string, nodeId: string, stream: "stdout" | "stderr"): string {
  return resolve(runNodeDir(runId, nodeId), `codex-${stream}.txt`);
}

async function removeIfPresent(path: string): Promise<void> {
  await unlink(path).catch((error) => {
    const code = error && typeof error === "object" && "code" in error ? (error as { code?: unknown }).code : undefined;
    if (code === "ENOENT") {
      return;
    }
    throw error;
  });
}

function promptForCommand(command: string, params: Record<string, unknown>, outputPath: string): string {
  const ratio = asString(params.ratio) || "16:9";
  const prompt = asString(params.prompt);
  const output = relative(REPO_ROOT, outputPath).split("\\").join("/");
  const imageGoal = command === "image_upscale"
    ? `Use ${CODEX_IMAGE_MODEL} to create one high-quality image matching the attached source aspect ratio.`
    : `Use ${CODEX_IMAGE_MODEL} to create one high-quality ${ratio} image.`;
  const base = [
    "$imagegen",
    imageGoal,
    `Output requirement: save or copy the selected final PNG into ${output}.`,
    "Final-raster rule: the saved PNG must be a direct selected gpt-image-2/imagegen raster result.",
    "Do not repair, redraw, composite, post-process, or create the final image through SVG, HTML, browser screenshots, ImageMagick, ffmpeg filters, PIL/ImageDraw, or placeholder files.",
    "Forbidden: OpenAI Images API, SDK image scripts, OPENAI_API_KEY image generation, Dreamina image generation, mock images, SVG placeholders, and non-CLI fallbacks.",
    "",
  ];

  if (command === "image2image") {
    return [
      ...base,
      "Use the attached image inputs as source/reference material. Preserve the user's requested subject and apply only the requested edit direction.",
      "Edit prompt:",
      prompt || "Create a refined, production-quality variation of the attached image inputs.",
      "",
    ].join("\n");
  }

  if (command === "image_upscale") {
    return [
      ...base,
      "Use the attached image as the source. Produce a cleaner, sharper, higher-quality version without changing the core composition or identity.",
      "Enhancement prompt:",
      prompt || "Upscale and enhance the attached image while preserving its content.",
      "",
    ].join("\n");
  }

  return [
    ...base,
    "Generation prompt:",
    prompt,
    "",
  ].join("\n");
}

function imageInputsForCommand(command: string, params: Record<string, unknown>): string[] {
  if (command === "image2image") {
    return asStringArray(params.images);
  }
  if (command === "image_upscale") {
    return asStringArray(params.image);
  }
  return [];
}

function runProcess(command: string, args: string[], input: string, env: NodeJS.ProcessEnv, cwd: string): Promise<ProcessResult> {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutMs());

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolvePromise({
        stdout,
        stderr: [stderr, error instanceof Error ? error.message : String(error)].filter(Boolean).join("\n"),
        exitCode: null,
        timedOut,
      });
    });
    child.on("close", (exitCode) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolvePromise({ stdout, stderr, exitCode, timedOut });
    });

    child.stdin.write(input);
    child.stdin.end();
  });
}

async function collectFiles(root: string): Promise<string[]> {
  if (!(await exists(root))) {
    return [];
  }
  const entries = await readdir(root, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const absolutePath = resolve(root, entry.name);
    if (entry.isDirectory()) {
      return collectFiles(absolutePath);
    }
    return absolutePath;
  }));
  return nested.flat();
}

function isImageFile(path: string): boolean {
  return IMAGE_SUFFIXES.has(extname(path).toLowerCase());
}

function isRelativeToPath(path: string, root: string): boolean {
  const relation = relative(resolve(root), resolve(path));
  return relation === "" || (!relation.startsWith("..") && !isAbsolute(relation));
}

function imagePathsFromText(text: string, cwd: string): string[] {
  const paths = new Map<string, string>();
  const imagePattern = /(?<path>(?:\/|\.{0,2}\/|[A-Za-z0-9_.-]+\/)[^\s'"<>]+?\.(?:png|jpg|jpeg|webp))/gi;
  for (const match of text.matchAll(imagePattern)) {
    const raw = match.groups?.path?.replace(/[).,;:]+$/, "");
    if (!raw) {
      continue;
    }
    const candidate = resolve(cwd, raw);
    paths.set(candidate, candidate);
  }
  return [...paths.values()];
}

async function latestGeneratedImage(codexHome: string, startedAtMs: number): Promise<string | null> {
  const generatedRoot = resolve(codexHome, "generated_images");
  const candidates = await Promise.all((await collectFiles(generatedRoot))
    .filter(isImageFile)
    .map(async (path) => ({ path, stats: await stat(path) })));
  const valid = candidates.filter((candidate) => candidate.stats.mtimeMs >= startedAtMs);
  valid.sort((left, right) => right.stats.mtimeMs - left.stats.mtimeMs);
  return valid[0]?.path ?? null;
}

async function recoverGeneratedImage({
  codexHome,
  outputPath,
  startedAtMs,
  text,
  imageInputs,
}: {
  codexHome: string;
  outputPath: string;
  startedAtMs: number;
  text: string;
  imageInputs: string[];
}): Promise<string | null> {
  const outputStats = await stat(outputPath).catch(() => null);
  if (outputStats && outputStats.size > 0) {
    return null;
  }

  const generatedRoot = resolve(codexHome, "generated_images");
  const inputPaths = new Set(imageInputs.map((path) => resolve(path)));
  for (const candidate of imagePathsFromText(text, REPO_ROOT)) {
    if (!isImageFile(candidate) || !isRelativeToPath(candidate, generatedRoot) || inputPaths.has(resolve(candidate))) {
      continue;
    }
    const candidateStats = await stat(candidate).catch(() => null);
    if (!candidateStats || candidateStats.mtimeMs < startedAtMs) {
      continue;
    }
    await copyFile(candidate, outputPath);
    return candidate;
  }

  const latest = await latestGeneratedImage(codexHome, startedAtMs);
  if (!latest || inputPaths.has(resolve(latest))) {
    return null;
  }
  await copyFile(latest, outputPath);
  return latest;
}

function lineMentionsOutput(line: string, outputPath: string): boolean {
  const outputName = basename(outputPath);
  const relativeOutput = relative(REPO_ROOT, outputPath).split("\\").join("/");
  return line.includes(outputPath) || line.includes(relativeOutput) || line.includes(outputName);
}

function disallowedProcessingReason(text: string, outputPath: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    if (!lineMentionsOutput(line, outputPath)) {
      continue;
    }
    const lower = line.toLowerCase();
    if (lower.includes("ffmpeg") || lower.includes("imagemagick") || lower.includes("magick ") || lower.includes("convert ")) {
      return "disallowed post-generation image processing command was reported";
    }
    if (lower.includes("imagedraw") || lower.includes("draw.text") || lower.includes("browser screenshot") || lower.includes("page.screenshot")) {
      return "disallowed manual rasterization or text drawing was reported";
    }
  }
  return null;
}

async function quarantineRejectedOutput(outputPath: string): Promise<string | null> {
  if (!(await exists(outputPath))) {
    return null;
  }
  const rejectedPath = `${outputPath}.rejected-${Date.now()}`;
  await rename(outputPath, rejectedPath);
  return rejectedPath;
}

export async function runCodexImageNode(
  command: string,
  params: Record<string, unknown>,
  options: { runId?: string; nodeId?: string } = {},
): Promise<WrapperCommandResponse> {
  ensureRuntimeDirs();
  const runId = options.runId ?? randomUUID();
  const nodeId = options.nodeId ?? command;
  const nodeDirectory = runNodeDir(runId, nodeId);
  await mkdir(nodeDirectory, { recursive: true });

  const outputPath = outputPathFor(runId, nodeId);
  const outputMessagePath = messagePathFor(runId, nodeId);
  const stdoutPath = logsPathFor(runId, nodeId, "stdout");
  const stderrPath = logsPathFor(runId, nodeId, "stderr");
  const codexHome = await prepareCodexHome(runId, nodeId);
  const imageInputs = imageInputsForCommand(command, params);
  const prompt = promptForCommand(command, params, outputPath);
  const cliArgs = [
    "exec",
    "-C",
    REPO_ROOT,
    "--skip-git-repo-check",
    "-s",
    "workspace-write",
    "-o",
    outputMessagePath,
    ...imageInputs.flatMap((imagePath) => ["-i", imagePath]),
    "-",
  ];

  await Promise.all([outputPath, outputMessagePath, stdoutPath, stderrPath].map(removeIfPresent));
  const startedAtMs = Date.now();
  const result = await runProcess("codex", cliArgs, prompt, { ...process.env, CODEX_HOME: codexHome }, REPO_ROOT);
  await Promise.all([
    mkdir(nodeDirectory, { recursive: true }),
    writeFile(stdoutPath, result.stdout, "utf8"),
    writeFile(stderrPath, result.stderr, "utf8"),
  ]);

  const messageText = (await readFile(outputMessagePath, "utf8").catch(() => ""));
  const combinedText = [result.stdout, result.stderr, messageText].filter(Boolean).join("\n");
  const processingReason = disallowedProcessingReason(combinedText, outputPath);
  const rejectedOutput = processingReason ? await quarantineRejectedOutput(outputPath) : null;
  const recoveredFrom = await recoverGeneratedImage({
    codexHome,
    outputPath,
    startedAtMs,
    text: combinedText,
    imageInputs,
  });

  const outputStats = await stat(outputPath).catch(() => null);
  if (!outputStats || outputStats.size <= 0) {
    return {
      ok: false,
      command,
      cliArgs: ["codex", ...cliArgs],
      error: result.timedOut
        ? `Codex image generation timed out after ${Math.round(timeoutMs() / 1000)} seconds.`
        : result.stderr || result.stdout || "Codex image generation did not produce an output image.",
      details: [
        `provider=${CODEX_IMAGE_PROVIDER}`,
        `model=${CODEX_IMAGE_MODEL}`,
        `codex_home=${codexHome}`,
        `output=${outputPath}`,
        `stdout_log=${stdoutPath}`,
        `stderr_log=${stderrPath}`,
        processingReason ? `processing_rejection=${processingReason}` : "",
        rejectedOutput ? `rejected_output=${rejectedOutput}` : "",
      ].filter(Boolean),
      data: {
        provider: CODEX_IMAGE_PROVIDER,
        runtime: CODEX_IMAGE_RUNTIME,
        model: CODEX_IMAGE_MODEL,
        exit_code: result.exitCode,
        output_path: outputPath,
      },
    };
  }

  const artifact = await artifactForImage(outputPath);
  return {
    ok: true,
    command,
    cliArgs: ["codex", ...cliArgs],
    artifacts: [artifact],
    data: {
      provider: CODEX_IMAGE_PROVIDER,
      runtime: CODEX_IMAGE_RUNTIME,
      model: CODEX_IMAGE_MODEL,
      output_path: outputPath,
      recovered_from: recoveredFrom,
      rejected_output: rejectedOutput,
      processing_rejection: processingReason,
      exit_code: result.exitCode,
      stdout_log: stdoutPath,
      stderr_log: stderrPath,
      message_log: outputMessagePath,
    },
  };
}
