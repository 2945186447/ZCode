import { z } from "zod";
import type { ICredentialService } from "#src/credential/credential.js";
import { createServiceLogger } from "#src/logger/serviceLogger.js";

const log = createServiceLogger("ruoyi-gateway-config");
const gatewayCredentialKey = "ruoyi:gateway:api_key";

const gatewayApiTypeSchema = z.enum(["openai-chat-completions", "openai-responses"]);

const gatewayModelSchema = z.object({ modelId: z.string().trim().min(1) }).strict();
const gatewayResponseSchema = z
  .object({
    code: z.number(),
    msg: z.string().optional(),
    data: z
      .object({
        available: z.boolean(),
        reason: z.enum(["NOT_BOUND", "KEY_DISABLED", "KEY_UNAVAILABLE"]).optional(),
        gatewayBaseUrl: z.string().trim().url().optional(),
        apiKey: z.string().trim().min(1).optional(),
        providerCode: z.string().trim().min(1).optional(),
        providerName: z.string().trim().min(1).optional(),
        apiType: gatewayApiTypeSchema.default("openai-responses"),
        models: z.array(gatewayModelSchema).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export interface RuoyiGatewayModel {
  readonly modelId: string;
}

export interface RuoyiGatewayConfigSnapshot {
  readonly available: boolean;
  readonly reason?: "NOT_BOUND" | "KEY_DISABLED" | "KEY_UNAVAILABLE";
  readonly gatewayBaseUrl?: string;
  readonly providerCode?: string;
  readonly providerName?: string;
  readonly apiType?: z.infer<typeof gatewayApiTypeSchema>;
  readonly models: readonly RuoyiGatewayModel[];
}

export type RuoyiGatewayConfigSync = (snapshot: RuoyiGatewayConfigSnapshot) => Promise<void>;

export interface RuoyiGatewayConfigService {
  refresh(): Promise<RuoyiGatewayConfigSnapshot>;
  clear(): Promise<void>;
}

export function createRuoyiGatewayConfigService(options: {
  fetchImpl: (input: string | URL, init?: RequestInit) => Promise<Response>;
  baseUrl: string;
  credentialService: Pick<ICredentialService, "load" | "save" | "delete">;
}): RuoyiGatewayConfigService {
  const baseUrl = options.baseUrl.trim().replace(/\/+$/u, "");

  return {
    async refresh() {
      const token = await options.credentialService.load("ruoyi:access_token");
      if (!token) return { available: false, reason: "KEY_UNAVAILABLE", models: [] };
      if (!baseUrl) throw new Error("RuoYi gateway base URL is not configured");

      let response: Response;
      try {
        response = await options.fetchImpl(`${baseUrl}/relay/key/my-gateway-config`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          redirect: "error",
          credentials: "omit",
          signal: AbortSignal.timeout(30_000),
        });
      } catch (error) {
        log.warn(undefined, "RuoYi gateway config request failed", {
          error: error instanceof Error ? error.message : "unknown",
        });
        throw new Error("Unable to reach the RuoYi gateway configuration service", {
          cause: error,
        });
      }

      const payload = gatewayResponseSchema.safeParse(await response.json());
      if (!payload.success || !response.ok)
        throw new Error("Invalid RuoYi gateway configuration response");
      const data = payload.data.data;
      if (data?.available !== true) {
        await options.credentialService.delete(gatewayCredentialKey);
        return {
          available: false,
          reason: data?.reason ?? "KEY_UNAVAILABLE",
          models: [],
        };
      }

      if (!data.gatewayBaseUrl || !data.apiKey || !data.apiType) {
        throw new Error("RuoYi gateway configuration is incomplete");
      }
      await options.credentialService.save(gatewayCredentialKey, data.apiKey);
      return {
        available: true,
        gatewayBaseUrl: data.gatewayBaseUrl.replace(/\/+$/u, ""),
        providerCode: data.providerCode,
        providerName: data.providerName,
        apiType: data.apiType,
        models: data.models ?? [],
      };
    },

    async clear() {
      await options.credentialService.delete(gatewayCredentialKey);
    },
  };
}

export { gatewayCredentialKey };
