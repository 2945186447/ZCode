import { Emitter } from "@zcode/rpc";
import { z } from "zod";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { ICredentialService } from "#src/credential/credential.js";
import type {
  IRuoyiAuthService,
  RuoyiLoginInput,
  RuoyiLoginResult,
  RuoyiSessionResult,
} from "./ruoyiAuth.js";
import {
  RuoyiGatewaySessionExpiredError,
  type RuoyiGatewayConfigService,
  type RuoyiGatewayConfigSync,
} from "./ruoyiGatewayConfigService.js";
import { RuoyiGatewayImageError, type RuoyiGatewayImageInput } from "./ruoyiGatewayImages.js";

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
  gatewayConfigSync?: RuoyiGatewayConfigSync;
  gatewayConfigClear?: () => Promise<void>;
  requireGatewaySync?: boolean;
}): IRuoyiAuthService & {
  runGatewayImage(input: RuoyiGatewayImageInput): Promise<{
    result: { modelId: string; outputPath: string };
    assertCurrent(): void;
  }>;
} {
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
  const sessionInvalidated = new Emitter<void>();

  async function clearGateway(): Promise<void> {
    options.gatewayConfigService?.revoke();
    try {
      await options.gatewayConfigClear?.();
    } finally {
      // Provider 存储故障不能让已撤销的网关凭据留在凭据库中。
      await options.gatewayConfigService?.clear();
    }
  }

  async function clearExpiredSession(notify = true): Promise<void> {
    options.gatewayConfigService?.revoke();
    try {
      try {
        await options.credentialService.delete(tokenKey);
      } finally {
        await clearGateway();
      }
    } finally {
      if (notify) sessionInvalidated.fire();
    }
  }

  async function refreshGatewayConfig(token: string) {
    const gateway = options.gatewayConfigService;
    if (!gateway) throw new Error("RuoYi gateway config is not configured");
    try {
      return await gateway.refresh(token);
    } catch (error) {
      if (error instanceof RuoyiGatewaySessionExpiredError) await clearExpiredSession();
      throw error;
    }
  }

  async function syncGatewayConfig(token: string): Promise<void> {
    const gateway = options.gatewayConfigService;
    if (!gateway || !options.gatewayConfigSync) return;
    try {
      const snapshot = await refreshGatewayConfig(token);
      await options.gatewayConfigSync(snapshot, gateway.keyForSnapshot(snapshot));
    } catch (error) {
      if (error instanceof RuoyiGatewaySessionExpiredError || options.requireGatewaySync)
        throw error;
      log.warn(undefined, "RuoYi gateway config sync failed");
    }
  }

  async function restoreSession(): Promise<RuoyiSessionResult> {
    const token = await options.credentialService.load(tokenKey);
    if (!token) {
      await clearGateway();
      return { status: "anonymous" };
    }
    const result = await checkSession(token);
    if (result.status === "failed") {
      await clearExpiredSession();
      return { status: "anonymous" };
    }
    if (result.status === "authenticated") {
      try {
        await syncGatewayConfig(token);
      } catch (error) {
        if (error instanceof RuoyiGatewaySessionExpiredError) return { status: "anonymous" };
        log.warn(undefined, "RuoYi gateway config sync failed during session restore");
        return { status: "unavailable" };
      }
    }
    return result;
  }

  async function login(input: RuoyiLoginInput): Promise<RuoyiLoginResult> {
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
    if (session.status !== "authenticated") {
      return { ok: false, message: "Unable to verify the RuoYi session" };
    }
    const { displayName } = session;
    try {
      await clearExpiredSession(false);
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
    try {
      await syncGatewayConfig(token);
    } catch (error) {
      if (error instanceof RuoyiGatewaySessionExpiredError) {
        return { ok: false, message: "Login session is no longer valid. Sign in again." };
      }
      log.warn(undefined, "RuoYi gateway configuration could not be synchronized");
      return { ok: false, message: "Unable to load the RuoYi gateway configuration. Try again." };
    }
    return { ok: true, displayName };
  }

  async function logout(): Promise<void> {
    options.gatewayConfigService?.revoke();
    const token = await options.credentialService.load(tokenKey);
    await clearExpiredSession();
    if (token && baseUrl) {
      // 本地已通知 Root；服务端退出仍排在下次登录前，避免服务端复用 token 时撤销新会话。
      await options
        .fetchImpl(`${baseUrl}/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          redirect: "error",
          credentials: "omit",
          signal: AbortSignal.timeout(15_000),
        })
        .catch(() => log.warn(undefined, "RuoYi logout request failed"));
    }
  }

  return {
    onDidInvalidateSession: sessionInvalidated.event,
    login: (input) => serialize(() => login(input)),
    logout: () => serialize(logout),
    restoreSession: () => serialize(restoreSession),
    hasSession: () =>
      serialize(async () => Boolean(await options.credentialService.load(tokenKey))),
    refreshGatewayConfig: () =>
      serialize(async () => {
        const token = await options.credentialService.load(tokenKey);
        if (token) return refreshGatewayConfig(token);
        await clearExpiredSession();
        return { available: false, reason: "KEY_UNAVAILABLE", models: [] };
      }),
    async runGatewayImage(input) {
      // 只串行校验和租约获取；网关长请求不能阻塞退出、替换或失效处理。
      const lease = await serialize(async () => {
        input.assertOwner();
        const gateway = options.gatewayConfigService;
        if (!gateway) throw new RuoyiGatewayImageError("RuoYi image gateway is unavailable");
        const token = await options.credentialService.load(tokenKey);
        if (!token) {
          gateway.revoke();
          throw new RuoyiGatewayImageError("Sign in to RuoYi before using the image gateway");
        }
        const session = await checkSession(token);
        if (session.status === "failed") {
          await clearExpiredSession();
          throw new RuoyiGatewayImageError("RuoYi session expired; sign in again");
        }
        if (session.status !== "authenticated") {
          throw new RuoyiGatewayImageError("Unable to verify the RuoYi session");
        }
        input.assertOwner();
        const existing = gateway.acquireImageLease(token);
        if (existing) return existing;
        try {
          await refreshGatewayConfig(token);
        } catch (error) {
          if (error instanceof RuoyiGatewaySessionExpiredError) {
            throw new RuoyiGatewayImageError("RuoYi session expired; sign in again");
          }
          throw new RuoyiGatewayImageError("Unable to load the RuoYi gateway configuration");
        }
        const refreshed = gateway.acquireImageLease(token);
        if (!refreshed) throw new RuoyiGatewayImageError("RuoYi image gateway is unavailable");
        return refreshed;
      });
      return {
        result: await lease.execute(input),
        assertCurrent: () => {
          input.assertOwner();
          lease.assertCurrent();
        },
      };
    },
  };
}
