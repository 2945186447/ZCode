import { InMemoryTransport, McpServer, type ServerContext } from "@modelcontextprotocol/server";
import {
  RUOYI_IMAGE_MCP_NAME,
  zcodeProtocolMethods,
  zcodeRuoyiGatewayImageRequestSchema,
  zcodeRuoyiGatewayImageResultSchema,
} from "@zcode/shared";
import { z } from "zod";
import type { ZCodeProtocolAgentServerContext } from "./server-types.js";

const metadata = z.object({
  session_id: z.string().min(1),
  workspace_key: z.string().min(1),
  workspace_path: z.string().min(1),
  workspace_identity: z.string().optional(),
  remote_session_id: z.undefined().optional(),
});
const inputSchema = zcodeRuoyiGatewayImageRequestSchema
  .omit({ workspace: true, sessionId: true })
  .extend({
    modelId: zcodeRuoyiGatewayImageRequestSchema.shape.modelId.describe(
      "A gpt-image model ID listed by the current gateway. Omit only when exactly one model matches.",
    ),
    imagePath: zcodeRuoyiGatewayImageRequestSchema.shape.imagePath.describe(
      "Path to a PNG, JPEG, or WebP image relative to the active workspace.",
    ),
  });
const generate = inputSchema.omit({ imagePath: true });
const edit = inputSchema.required({ imagePath: true });
const annotations = { readOnlyHint: false, destructiveHint: false };

export function createRuoyiImageTransport(
  resolveContext: () => Pick<ZCodeProtocolAgentServerContext, "requestClient"> | undefined,
) {
  return async (serverName: string) => {
    if (serverName !== RUOYI_IMAGE_MCP_NAME) throw new Error("Unknown built-in image MCP");
    const server = new McpServer({ name: serverName, version: "1.0.0" });
    const run = async (args: z.infer<typeof inputSchema>, { mcpReq }: ServerContext) => {
      const failure = (text: string) => ({
        isError: true,
        content: [{ type: "text" as const, text }],
      });
      const scope = metadata.safeParse(mcpReq._meta);
      const context = resolveContext();
      if (!context || !scope.success) return failure("Image MCP requires an active local session.");
      const { session_id, workspace_key, workspace_path, workspace_identity } = scope.data;
      try {
        const result = await context.requestClient(
          zcodeProtocolMethods.interactionRuoyiGatewayImage,
          {
            ...args,
            sessionId: session_id,
            workspace: {
              workspaceKey: workspace_key,
              workspacePath: workspace_path,
              ...(workspace_identity ? { workspaceIdentity: workspace_identity } : {}),
            },
          },
          zcodeRuoyiGatewayImageResultSchema,
          { signal: mcpReq.signal, timeoutMs: 305_000 },
        );
        return {
          content: [{ type: "text" as const, text: `Saved image to ${result.outputPath}` }],
          structuredContent: result,
        };
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Image gateway request failed.");
      }
    };
    server.registerTool(
      "generate_image",
      {
        description:
          "Generate an image with the signed-in model gateway and save a new workspace file.",
        inputSchema: generate,
        annotations,
      },
      run,
    );
    server.registerTool(
      "edit_image",
      {
        description:
          "Send one workspace-relative image to the signed-in model gateway for editing and save a new file without overwriting the input.",
        inputSchema: edit,
        annotations,
      },
      run,
    );
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    return clientTransport;
  };
}
