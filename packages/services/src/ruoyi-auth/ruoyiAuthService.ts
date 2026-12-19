import { z } from "zod";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { ICredentialService } from "#src/credential/credential.js";
import type {
  IRuoyiAuthService,
  RuoyiLoginInput,
  RuoyiLoginResult,
  RuoyiSessionResult,
} from "./ruoyiAuth.js";
import type { RuoyiGatewayConfigService } from "./ruoyiGatewayConfigService.js";
import type { RuoyiGatewayConfigSnapshot } from "./ruoyiGatewayConfigService.js";
const log = createServiceLogger("ruoyi-auth");
const tokenKey = "ruoyi:access_token";
const loginResponseSchema = z.object({
  code: z.number(),
  msg: z.string().optional(),
  token: z.string().optional(),
});

type RuoyiFetch = (input: string | URL, init?: RequestInit) => Promise<Response>;

export function createRuoyiAuthService(options: {
  fetchImpl: RuoyiFetch;
  baseUrl: string;
  credentialService: Pick<ICredentialService, "load" | "save" | "delete">;
  gatewayConfigService?: RuoyiGatewayConfigService;
  gatewayConfigSync?: (snapshot: RuoyiGatewayConfigSnapshot) => Promise<void>;
  gatewayConfigClear?: () => Promise<void>;
}): IRuoyiAuthService {
  const baseUrl = options.baseUrl.trim().replace(/\/+$/u, "");
  // 同一 Host 内串行处理会话读写，旧恢复请求不能清掉随后登录保存的新 token。
  let pending: Promise<unknown> = Promise.resolve();
  function serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = pending.then(operation);
    pending = result.catch(() => undefined);
    return result;
  }
  async function checkSession(token: string): Promise<RuoyiSessionResult | { status: "failed" }> {
    if (!baseUrl) return { status: "unavailable" };
    try {
      const response = await options.fetchImpl(`${baseUrl}/getInfo`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.timeout(15_000),
      });
      if (response.status === 401) return { status: "failed" };
      const payload: unknown = await response.json();
      if (z.object({ code: z.literal(401) }).safeParse(payload).success) {
        return { status: "failed" };
      }
      const user = z
        .object({
          code: z.literal(200),
          user: z.object({
            userId: z.union([z.number(), z.string()]),
            userName: z.string().trim().min(1),
            nickName: z.string().nullish(),
          }),
        })
        .safeParse(payload);
      return response.ok && user.success
        ? {
            status: "authenticated",
            displayName: user.data.user.nickName?.trim() || user.data.user.userName,
          }
        : { status: "unavailable" };
    } catch {
      return { status: "unavailable" };
    }
  }
  const service: IRuoyiAuthService = {
    async restoreSession() {
      const token = await options.credentialService.load(tokenKey);
      if (!token) return { status: "anonymous" };
      const result = await checkSession(token);
      if (result.status === "failed") {
        await options.credentialService.delete(tokenKey);
        return { status: "anonymous" };
      }
      return result;
    },
    async login(input: RuoyiLoginInput): Promise<RuoyiLoginResult> {
      if (!baseUrl) return { ok: false, message: "Login service is not configured" };
      const username = input.username.trim();
      if (!username || !input.password)
        return { ok: false, message: "Username and password are required" };
      let response: Response;
      try {
        response = await options.fetchImpl(`${baseUrl}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username,
            password: input.password,
            code: "",
            uuid: "",
          }),
          redirect: "error",
          credentials: "omit",
          signal: AbortSignal.timeout(15_000),
        });
      } catch (error) {
        log.warn(undefined, "RuoYi login request failed", {
          error: error instanceof Error ? error.message : "unknown",
        });
        return { ok: false, message: "Unable to reach the login service" };
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return {
          ok: false,
          message: "Login service returned an invalid response",
        };
      }
      const parsed = loginResponseSchema.safeParse(payload);
      if (!parsed.success)
        return {
          ok: false,
          message: "Login service returned an invalid response",
        };
      if (!response.ok || parsed.data.code !== 200 || !parsed.data.token?.trim()) {
        return {
          ok: false,
          message: parsed.data.msg?.trim() || "Login failed",
        };
      }

      const token = parsed.data.token.trim();
      const session = await checkSession(token);
      if (session.status === "failed") {
        return { ok: false, message: "Login session is no longer valid. Sign in again." };
      }
      let displayName = username;
      if (session.status === "authenticated") {
        displayName = session.displayName;
      } else {
        log.warn(undefined, "RuoYi login succeeded but profile refresh is unavailable");
      }
      try {
        await options.credentialService.save(tokenKey, token);
      } catch (error) {
        log.error(undefined, "RuoYi token could not be saved", {
          error: error instanceof Error ? error.message : "unknown",
        });
        return {
          ok: false,
          message: "Login succeeded, but the session could not be saved securely",
        };
      }
      return {
        ok: true,
        displayName,
      };
    },
    async logout() {
      const token = await options.credentialService.load(tokenKey);
      if (!token) return;
      try {
        await options.fetchImpl(`${baseUrl}/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          redirect: "error",
          credentials: "omit",
          signal: AbortSignal.timeout(15_000),
        });
      } catch (error) {
        log.warn(undefined, "RuoYi logout request failed", {
          error: error instanceof Error ? error.message : "unknown",
        });
      } finally {
        await options.credentialService.delete(tokenKey);
      }
    },
    async hasSession() {
      return Boolean(await options.credentialService.load(tokenKey));
    },
    async refreshGatewayConfig() {
      if (!options.gatewayConfigService) throw new Error("RuoYi gateway config is not configured");
      return options.gatewayConfigService.refresh();
    },
  };
  return {
    async login(input) {
      const result = await service.login(input);
      if (result.ok && options.gatewayConfigService && options.gatewayConfigSync) {
        try {
          await options.gatewayConfigSync(await options.gatewayConfigService.refresh());
        } catch (error) {
          log.warn(undefined, "RuoYi gateway config sync after login failed", {
            errorName: error instanceof Error ? error.name : "unknown",
            errorMessage: error instanceof Error ? error.message : "unknown",
          });
        }
      }
      return result;
    },
    async logout() {
      await service.logout();
      await options.gatewayConfigClear?.();
    },
    async restoreSession() {
      const result = await service.restoreSession();
      if (
        result.status === "authenticated" &&
        options.gatewayConfigService &&
        options.gatewayConfigSync
      ) {
        try {
          await options.gatewayConfigSync(await options.gatewayConfigService.refresh());
        } catch (error) {
          log.warn(undefined, "RuoYi gateway config sync after restore failed", {
            errorName: error instanceof Error ? error.name : "unknown",
            errorMessage: error instanceof Error ? error.message : "unknown",
          });
        }
      }
      return result;
    },
    hasSession: () => serialize(() => service.hasSession()),
    refreshGatewayConfig: () => serialize(() => service.refreshGatewayConfig()),
  };
}
