import { z } from "zod";
import type { ICredentialService } from "#src/credential/credential.js";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import {
  executeRuoyiGatewayImage,
  RuoyiGatewayImageError,
  type RuoyiGatewayImageInput,
} from "./ruoyiGatewayImages.js";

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

export type RuoyiGatewayConfigSync = (
  snapshot: RuoyiGatewayConfigSnapshot,
  apiKey?: string,
) => Promise<void>;

export class RuoyiGatewaySessionExpiredError extends Error {}

interface GatewayMaterial {
  readonly token: string;
  readonly snapshot: RuoyiGatewayConfigSnapshot;
  readonly apiKey: string;
  readonly controller: AbortController;
}

export interface RuoyiGatewayConfigService {
  refresh(token: string): Promise<RuoyiGatewayConfigSnapshot>;
  revoke(): void;
  clear(): Promise<void>;
  keyForSnapshot(snapshot: RuoyiGatewayConfigSnapshot): string | undefined;
  acquireImageLease(token: string):
    | {
        assertCurrent(): void;
        execute(input: RuoyiGatewayImageInput): Promise<{ modelId: string; outputPath: string }>;
      }
    | undefined;
}

export function createRuoyiGatewayConfigService(options: {
  fetchImpl: (input: string | URL, init?: RequestInit) => Promise<Response>;
  baseUrl: string;
  credentialService: Pick<ICredentialService, "save" | "delete">;
}): RuoyiGatewayConfigService {
  const baseUrl = options.baseUrl.trim().replace(/\/+$/u, "");
  let material: GatewayMaterial | undefined;

  function revoke(): void {
    const previous = material;
    material = undefined;
    previous?.controller.abort();
  }

  async function clear(): Promise<void> {
    revoke();
    await options.credentialService.delete(gatewayCredentialKey);
  }

  return {
    async refresh(token) {
      if (material && material.token !== token) revoke();
      if (!baseUrl) throw new Error("RuoYi gateway base URL is not configured");
      let response: Response;
      try {
        response = await options.fetchImpl(`${baseUrl}/relay/key/my-gateway-config`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          redirect: "error",
          credentials: "omit",
          signal: AbortSignal.timeout(30_000),
        });
      } catch {
        log.warn(undefined, "RuoYi gateway config request failed");
        throw new Error("Unable to reach the RuoYi gateway configuration service");
      }

      const payload: unknown = response.status === 401 ? null : await response.json();
      if (
        response.status === 401 ||
        z.object({ code: z.literal(401) }).safeParse(payload).success
      ) {
        revoke();
        throw new RuoyiGatewaySessionExpiredError("RuoYi session expired");
      }
      const parsed = gatewayResponseSchema.safeParse(payload);
      if (!parsed.success || !response.ok || parsed.data.code !== 200)
        throw new Error("Invalid RuoYi gateway configuration response");
      const data = parsed.data.data;
      if (data?.available !== true) {
        await clear();
        return {
          available: false,
          reason: data?.reason ?? "KEY_UNAVAILABLE",
          models: [],
        };
      }

      if (!data.gatewayBaseUrl || !data.apiKey) {
        throw new Error("RuoYi gateway configuration is incomplete");
      }
      const snapshot: RuoyiGatewayConfigSnapshot = {
        available: true,
        gatewayBaseUrl: data.gatewayBaseUrl.replace(/\/+$/u, ""),
        providerCode: data.providerCode,
        providerName: data.providerName,
        apiType: data.apiType,
        models: data.models ?? [],
      };
      const previous = material;
      if (
        previous?.token === token &&
        previous.apiKey === data.apiKey &&
        JSON.stringify(previous.snapshot) === JSON.stringify(snapshot)
      ) {
        return previous.snapshot;
      }
      revoke();
      await options.credentialService.save(gatewayCredentialKey, data.apiKey);
      material = { token, snapshot, apiKey: data.apiKey, controller: new AbortController() };
      return snapshot;
    },
    revoke,
    clear,
    keyForSnapshot(snapshot) {
      return material?.snapshot === snapshot ? material.apiKey : undefined;
    },
    acquireImageLease(token) {
      if (material && material.token !== token) revoke();
      const leased = material;
      const baseUrl = leased?.snapshot.gatewayBaseUrl;
      if (!leased || !baseUrl) return undefined;
      const assertCurrent = () => {
        if (material !== leased)
          throw new RuoyiGatewayImageError("RuoYi image gateway session changed");
      };
      return {
        assertCurrent,
        execute: (input) => {
          assertCurrent();
          return executeRuoyiGatewayImage({
            input,
            apiKey: leased.apiKey,
            baseUrl,
            modelIds: leased.snapshot.models.map(({ modelId }) => modelId),
            signal: leased.controller.signal,
            assertCurrent,
            fetchImpl: options.fetchImpl,
          });
        },
      };
    },
  };
}
