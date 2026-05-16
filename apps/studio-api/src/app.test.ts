import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdapterAuthStatus, AdapterLoginSession, Artifact, NodeDefinition } from "./types.js";

const text2image: NodeDefinition = {
  name: "text2image",
  title: "Text to Image",
  category: "processor",
  description: "Text to image.",
  inputs: [{ id: "prompt", label: "Prompt", type: "text", required: true }],
  outputs: [{ id: "image", label: "Image", type: "image" }],
  params: [
    { key: "ratio", label: "Ratio", type: "select", choices: ["1:1", "16:9"], default: "1:1" },
  ],
  defaults: { ratio: "1:1" },
  outputMode: "image",
  wrapperAvailable: false,
  rawCliAvailable: true,
  constraints: {
    provider: "codex-cli",
    runtime: "codex-cli",
    model: "gpt-image-2",
  },
  warnings: [],
  provider: "codex-cli",
  runtime: "codex-cli",
  model: "gpt-image-2",
};

const text2video: NodeDefinition = {
  name: "text2video",
  title: "Text to Video",
  category: "processor",
  description: "Text to video.",
  inputs: [{ id: "prompt", label: "Prompt", type: "text", required: true }],
  outputs: [{ id: "video", label: "Video", type: "video" }],
  params: [
    { key: "duration", label: "Duration", type: "number", default: 5, min: 4, max: 15 },
    { key: "model_version", label: "Model", type: "select", choices: ["seedance2.0fast"], default: "seedance2.0fast" },
  ],
  defaults: { duration: 5, model_version: "seedance2.0fast" },
  outputMode: "json",
  wrapperAvailable: true,
  rawCliAvailable: true,
  constraints: {},
  warnings: [],
  provider: "dreamina-cli",
  runtime: "dreamina-cli",
};

const generatedImageArtifact: Artifact = {
  assetId: "asset-image-1",
  kind: "image",
  filename: "codex-image.png",
  localPath: "/tmp/codex-image.png",
  previewUrl: "/runtime/runs/test/codex-image.png",
  mimeType: "image/png",
  source: "result",
};

const defaultAuthStatus: AdapterAuthStatus = {
  loggedIn: true,
  credits: {
    vipCredit: 0,
    giftCredit: 500737,
    purchaseCredit: 0,
    totalCredit: 500737,
  },
  lastCheckedAt: "2026-04-13T00:00:00.000Z",
  message: null,
};

const defaultAdapterStatus = {
  backendReady: true,
  cliFound: true,
  cliPath: "/usr/local/bin/dreamina",
  cliVersion: "1.0.0",
  wrapperVersion: 42,
  adapterName: "dreamina",
  logDirectory: "/tmp/logs",
  auth: defaultAuthStatus,
};

let adapterStatusValue = structuredClone(defaultAdapterStatus);
let authStatusValue = structuredClone(defaultAuthStatus);
let loginSessionCounter = 0;
const loginSessions = new Map<string, AdapterLoginSession>();

vi.mock("./adapter.js", () => ({
  getNodeCatalogResponse: vi.fn(async () => ({
    nodes: [
      {
        name: "input_text",
        title: "Input: Text",
        category: "input",
        description: "Text input.",
        inputs: [],
        outputs: [{ id: "text", label: "Text", type: "text" }],
        params: [],
        defaults: {},
        outputMode: "text",
        wrapperAvailable: false,
        rawCliAvailable: false,
        constraints: {},
        warnings: [],
      },
      text2image,
      text2video,
    ],
    canvasNodes: {
      input: [
        {
          name: "input_text",
          title: "Input: Text",
          category: "input",
          description: "Text input.",
          inputs: [],
          outputs: [{ id: "text", label: "Text", type: "text" }],
          params: [],
          defaults: {},
          outputMode: "text",
          wrapperAvailable: false,
          rawCliAvailable: false,
          constraints: {},
          warnings: [],
        },
      ],
      processor: [text2image, text2video],
      output: [],
    },
  })),
  getCapabilitySnapshot: vi.fn(async () => ({
    cliPath: "/usr/local/bin/dreamina",
    cliVersion: "1.0.0",
    wrapperVersion: 42,
    processorNodes: [text2image, text2video],
    rawHelpByCommand: {},
  })),
  getAdapterRuntimeStatus: vi.fn(async () => adapterStatusValue),
  getAdapterAuthStatus: vi.fn(async () => authStatusValue),
  startAdapterLoginSession: vi.fn(async (mode: "login" | "relogin") => {
    const session: AdapterLoginSession = {
      sessionId: `login-session-${++loginSessionCounter}`,
      mode,
      phase: "pending",
      terminalOutput: "verification_uri: https://dreamina.example/device\nuser_code: TEST-CODE\ndevice_code: device-code-123",
      verificationUri: "https://dreamina.example/device",
      userCode: "TEST-CODE",
      deviceCode: "device-code-123",
      message: "Waiting for Dreamina OAuth device authorization to complete.",
      startedAt: "2026-04-13T00:00:00.000Z",
      finishedAt: null,
    };
    loginSessions.set(session.sessionId, session);
    return session;
  }),
  getAdapterLoginSession: vi.fn((sessionId: string) => loginSessions.get(sessionId) ?? null),
  logoutAdapter: vi.fn(async () => {
    authStatusValue = {
      loggedIn: false,
      credits: null,
      lastCheckedAt: "2026-04-14T00:00:00.000Z",
      message: "Dreamina logout completed.",
    };
    adapterStatusValue = {
      ...adapterStatusValue,
      auth: authStatusValue,
    };
    return authStatusValue;
  }),
  warmCapabilityCache: vi.fn(async () => undefined),
}));

vi.mock("./executionHealth.js", () => ({
  submitCommandWithRetry: vi.fn(async ({ commandName }: { commandName: string }) => {
    if (commandName === "text2image") {
      return {
        result: {
          ok: true,
          command: "text2image",
          data: { provider: "codex-cli", model: "gpt-image-2", output_path: "/tmp/codex-image.png" },
          artifacts: [generatedImageArtifact],
          cliArgs: ["codex", "exec"],
        },
        submitAttempts: 1,
        submitRecovered: false,
      };
    }
    return {
      result: {
        ok: true,
        command: commandName,
        data: { submit_id: "submit-123" },
        cliArgs: ["dreamina", commandName],
      },
      submitAttempts: 1,
      submitRecovered: false,
    };
  }),
  settleSubmittedExecution: vi.fn(async ({ submitId, runId, nodeId }: { submitId: string; runId: string; nodeId: string }) => ({
    execution: {
      status: "success",
      submitId,
      runId,
      artifacts: [],
      result: { submit_id: submitId, gen_status: "success" },
      health: { submitAttempts: 1, queryAttempts: 1 },
    },
    artifacts: [],
    queryResult: {
      ok: true,
      command: "query_result",
      data: { submit_id: submitId, gen_status: "success" },
    },
    pending: false,
  })),
}));

async function startServer() {
  const { createApp } = await import("./app.js");
  const app = await createApp();
  const server = await new Promise<import("node:http").Server>((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Failed to bind test server.");
  }
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

describe("studio-api", () => {
  afterEach(() => {
    vi.clearAllMocks();
    adapterStatusValue = structuredClone(defaultAdapterStatus);
    authStatusValue = structuredClone(defaultAuthStatus);
    loginSessionCounter = 0;
    loginSessions.clear();
  });

  it("serves capabilities and adapter status", async () => {
    const { server, baseUrl } = await startServer();
    try {
      const [capabilities, status, codexHomeResponse] = await Promise.all([
        fetch(`${baseUrl}/api/capabilities`).then((response) => response.json()),
        fetch(`${baseUrl}/api/adapter/status`).then((response) => response.json()),
        fetch(`${baseUrl}/runtime/codex-home/run/node/auth.json`),
      ]);

      expect(capabilities.canvasNodes.processor).toHaveLength(2);
      expect(capabilities.canvasNodes.processor.find((node: NodeDefinition) => node.name === "text2image")).toMatchObject({
        provider: "codex-cli",
        model: "gpt-image-2",
      });
      expect(status.adapterName).toBe("dreamina");
      expect(status.auth.loggedIn).toBe(true);
      expect(status.auth.credits.totalCredit).toBe(500737);
      expect(codexHomeResponse.status).toBe(404);
      await expect(codexHomeResponse.json()).resolves.toMatchObject({ ok: false });
    } finally {
      server.close();
    }
  });

  it("creates and polls login sessions", async () => {
    const { server, baseUrl } = await startServer();
    try {
      const created = await fetch(`${baseUrl}/api/adapter/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "relogin" }),
      }).then((response) => response.json());

      expect(created.mode).toBe("relogin");
      expect(created.phase).toBe("pending");
      expect(created.terminalOutput).toContain("verification_uri");
      expect(created.verificationUri).toContain("dreamina.example/device");
      expect(created.userCode).toBe("TEST-CODE");
      expect(created.deviceCode).toBe("device-code-123");

      const fetched = await fetch(`${baseUrl}/api/adapter/login/${created.sessionId}`).then((response) => response.json());
      expect(fetched.sessionId).toBe(created.sessionId);
      expect(fetched.mode).toBe("relogin");
      expect(fetched.phase).toBe("pending");
    } finally {
      server.close();
    }
  });

  it("logs out and returns a refreshed adapter status", async () => {
    const { server, baseUrl } = await startServer();
    try {
      const payload = await fetch(`${baseUrl}/api/adapter/logout`, {
        method: "POST",
      }).then((response) => response.json());

      expect(payload.auth.loggedIn).toBe(false);
      expect(payload.auth.credits).toBeNull();
      expect(payload.auth.message).toContain("logout");
    } finally {
      server.close();
    }
  });

  it("allows Codex image runs without Dreamina login and blocks Dreamina video runs", async () => {
    authStatusValue = {
      loggedIn: false,
      credits: null,
      lastCheckedAt: "2026-04-13T00:00:00.000Z",
      message: "Dreamina login required.",
    };
    adapterStatusValue = {
      ...defaultAdapterStatus,
      auth: authStatusValue,
    };

    const { server, baseUrl } = await startServer();
    try {
      const nodeResponse = await fetch(`${baseUrl}/api/nodes/text2image/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId: "processor-1",
          params: { ratio: "1:1" },
          resolvedInputs: {
            prompt: [{ kind: "text", text: "A silver ring on a clean studio stage." }],
          },
        }),
      });

      expect(nodeResponse.status).toBe(200);
      const nodeBody = await nodeResponse.json();
      expect(nodeBody.data.provider).toBe("codex-cli");
      expect(nodeBody.data.model).toBe("gpt-image-2");
      expect(nodeBody.execution.status).toBe("success");

      const flowResponse = await fetch(`${baseUrl}/api/flows/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          runId: "flow-1",
          targetNodeId: "processor-video",
          nodes: [
            {
              id: "input-1",
              data: {
                nodeType: "input_text",
                params: {},
                values: { text: "A silver ring on a clean studio stage." },
                execution: { status: "idle", artifacts: [] },
              },
            },
            {
              id: "processor-video",
              data: {
                nodeType: "text2video",
                params: { duration: 5, model_version: "seedance2.0fast" },
                values: {},
                execution: { status: "idle", artifacts: [] },
              },
            },
          ],
          edges: [
            {
              id: "edge-1",
              source: "input-1",
              sourceHandle: "text",
              target: "processor-video",
              targetHandle: "prompt",
            },
          ],
        }),
      });

      expect(flowResponse.status).toBe(401);
      const flowBody = await flowResponse.json();
      expect(flowBody.authRequired).toBe(true);
      expect(flowBody.targetNodeId).toBe("processor-video");
    } finally {
      server.close();
    }
  });

  it("runs validate and flow endpoints against the slim API surface", async () => {
    const { server, baseUrl } = await startServer();
    try {
      const validateResponse = await fetch(`${baseUrl}/api/nodes/text2image/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          params: { ratio: "1:1" },
          resolvedInputs: {
            prompt: [{ kind: "text", text: "A silver ring on a clean studio stage." }],
          },
        }),
      }).then((response) => response.json());

      expect(validateResponse.ok).toBe(true);

      const flowResponse = await fetch(`${baseUrl}/api/flows/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          runId: "flow-1",
          targetNodeId: "processor-1",
          nodes: [
            {
              id: "input-1",
              data: {
                nodeType: "input_text",
                params: {},
                values: { text: "A silver ring on a clean studio stage." },
                execution: { status: "idle", artifacts: [] },
              },
            },
            {
              id: "processor-1",
              data: {
                nodeType: "text2image",
                params: { ratio: "1:1" },
                values: {},
                execution: { status: "idle", artifacts: [] },
              },
            },
          ],
          edges: [
            {
              id: "edge-1",
              source: "input-1",
              sourceHandle: "text",
              target: "processor-1",
              targetHandle: "prompt",
            },
          ],
        }),
      }).then((response) => response.json());

      expect(flowResponse.ok).toBe(true);
      expect(flowResponse.nodeResults["processor-1"].status).toBe("success");
      expect(flowResponse.nodeResults["processor-1"].artifacts).toHaveLength(1);
    } finally {
      server.close();
    }
  });
});
