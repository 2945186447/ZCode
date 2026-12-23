import { ZCodeConfigFileSchema } from "@zcode/adapters/config";
import { createMcpAdapter } from "@zcode/adapters/mcp";
import { zcodeProtocolMethods } from "@zcode/shared";
import { expect, it, vi } from "vitest";
import { createRuoyiImageTransport } from "../src/zcode-protocol/ruoyi-image-mcp.js";
import type { ZCodeProtocolAgentServerContext } from "../src/zcode-protocol/server-types.js";

it("does not accept in-process transport in public MCP configuration", () => {
  const result = ZCodeConfigFileSchema.safeParse({
    mcp: { servers: { "gpt-image": { type: "in-process", source: { kind: "builtin" } } } },
  });
  expect(result.success).toBe(false);
});

it("publishes image tools and forwards only validated local calls to the Host", async () => {
  const requestClient = vi.fn(async () => ({
    modelId: "gpt-image-test",
    outputPath: "generated-image-test.png",
  }));
  const port = createMcpAdapter({
    createInProcessTransport: createRuoyiImageTransport(() => ({
      requestClient: requestClient as ZCodeProtocolAgentServerContext["requestClient"],
    })),
  });
  try {
    await port.connectConfiguredServers({
      "gpt-image": { type: "in-process", source: { kind: "builtin" } },
    });
    expect((await port.listTools()).map((tool) => tool.toolName).sort()).toEqual([
      "edit_image",
      "generate_image",
    ]);
    const scope = {
      serverName: "gpt-image",
      workspacePath: "/workspace",
      workspaceKey: "/workspace",
      trace: { traceId: "trace-1", sessionId: "session-1" },
    } as const;
    const valid = await port.callTool({
      ...scope,
      toolName: "generate_image",
      arguments: { prompt: "A lighthouse" },
    });
    expect(valid.structuredContent).toEqual({
      modelId: "gpt-image-test",
      outputPath: "generated-image-test.png",
    });
    expect(requestClient).toHaveBeenCalledWith(
      zcodeProtocolMethods.interactionRuoyiGatewayImage,
      {
        prompt: "A lighthouse",
        sessionId: "session-1",
        workspace: { workspaceKey: "/workspace", workspacePath: "/workspace" },
      },
      expect.anything(),
      expect.anything(),
    );
    expect(
      (
        await port.callTool({
          ...scope,
          toolName: "edit_image",
          arguments: { prompt: "Make it blue" },
        })
      ).isError,
    ).toBe(true);
    expect(
      (
        await port.callTool({
          ...scope,
          remoteSessionId: "remote-1",
          toolName: "generate_image",
          arguments: { prompt: "A lighthouse" },
        })
      ).isError,
    ).toBe(true);
    const edited = await port.callTool({
      ...scope,
      toolName: "edit_image",
      arguments: {
        prompt: "Make it blue",
        imagePath: "images/source.png",
        modelId: "gpt-image-test",
      },
    });
    expect(edited.isError).not.toBe(true);
    expect(requestClient).toHaveBeenLastCalledWith(
      zcodeProtocolMethods.interactionRuoyiGatewayImage,
      expect.objectContaining({ imagePath: "images/source.png", modelId: "gpt-image-test" }),
      expect.anything(),
      expect.anything(),
    );
    expect(requestClient).toHaveBeenCalledTimes(2);
  } finally {
    await port.close();
  }
});
