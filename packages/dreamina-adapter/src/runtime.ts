import { mkdirSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = fileURLToPath(new URL(".", import.meta.url));
const PACKAGE_DIR = resolve(currentDir, "..");

export const REPO_ROOT = resolve(currentDir, "../../..");
export const ADAPTER_NAME = "dreamina";
export const RUNTIME_DIR = resolve(REPO_ROOT, ".runtime");
export const PRIVATE_RUNTIME_DIR = resolve(REPO_ROOT, ".runtime-private");
export const UPLOADS_DIR = resolve(RUNTIME_DIR, "uploads");
export const RUNS_DIR = resolve(RUNTIME_DIR, "runs");
export const PRIVATE_CODEX_HOME_DIR = resolve(PRIVATE_RUNTIME_DIR, "codex-home");
export const LOGS_DIR = resolve(REPO_ROOT, "logs");
export const DREAMINA_SCRIPTS_DIR = resolve(PACKAGE_DIR, "scripts");
const SAFE_RUNTIME_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,191}$/;

export function ensureRuntimeDirs(): void {
  [RUNTIME_DIR, PRIVATE_RUNTIME_DIR, PRIVATE_CODEX_HOME_DIR, UPLOADS_DIR, RUNS_DIR, LOGS_DIR].forEach((directory) => {
    mkdirSync(directory, { recursive: true });
  });
}

function assertInsideDirectory(root: string, absolutePath: string, label: string): void {
  const relation = relative(root, absolutePath);
  if (relation === "" || (!relation.startsWith("..") && !isAbsolute(relation))) {
    return;
  }
  throw new Error(`${label} must stay inside ${root}.`);
}

export function normalizeRuntimeSegment(value: string, label: string): string {
  const normalized = value.trim();
  if (!SAFE_RUNTIME_SEGMENT.test(normalized)) {
    throw new Error(`Invalid ${label}: use only letters, numbers, dots, underscores, and hyphens.`);
  }
  return normalized;
}

export function runtimeUrlForPath(absolutePath: string): string {
  const resolvedPath = resolve(absolutePath);
  assertInsideDirectory(RUNTIME_DIR, resolvedPath, "Runtime URL path");
  const relativePath = relative(RUNTIME_DIR, resolvedPath).split("\\").join("/");
  return `/runtime/${relativePath}`;
}

export function uploadScopeDir(scopeId: string): string {
  const directory = resolve(UPLOADS_DIR, normalizeRuntimeSegment(scopeId, "upload scope id"));
  assertInsideDirectory(UPLOADS_DIR, directory, "Upload scope directory");
  return directory;
}

export function runNodeDir(runId: string, nodeId: string): string {
  const directory = resolve(
    RUNS_DIR,
    normalizeRuntimeSegment(runId, "run id"),
    normalizeRuntimeSegment(nodeId, "node id"),
  );
  assertInsideDirectory(RUNS_DIR, directory, "Run node directory");
  return directory;
}
