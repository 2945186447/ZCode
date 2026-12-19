import { z } from "zod";
import { createServiceLogger } from "#src/logger/serviceLogger.js";
import type { ICredentialService } from "#src/credential/credential.js";
import type {
  IRuoyiAuthService,
  RuoyiLoginInput,
  RuoyiLoginResult,
} from "./ruoyiAuth.js";

const log = createServiceLogger("ruoyi-auth");
const tokenKey = "ruoyi:access_token";
const loginResponseSchema = z.object({
  code: z.number(),
  msg: z.string().optional(),
  token: z.string().optional(),
});

type RuoyiFetch = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

export function createRuoyiAuthService(options: {
  fetchImpl: RuoyiFetch;
  baseUrl: string;
  credentialService: Pick<ICredentialService, "load" | "save" | "delete">;
}): IRuoyiAuthService {
  const baseUrl = options.baseUrl.trim().replace(/\/+$/u, "");
  return {
    async login(input: RuoyiLoginInput): Promise<RuoyiLoginResult> {
      if (!baseUrl)
        return { ok: false, message: "Login service is not configured" };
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
      if (
        !response.ok ||
        parsed.data.code !== 200 ||
        !parsed.data.token?.trim()
      ) {
        return {
          ok: false,
          message: parsed.data.msg?.trim() || "Login failed",
        };
      }

      try {
        await options.credentialService.save(
          tokenKey,
          parsed.data.token.trim(),
        );
      } catch (error) {
        log.error(undefined, "RuoYi token could not be saved", {
          error: error instanceof Error ? error.message : "unknown",
        });
        return {
          ok: false,
          message:
            "Login succeeded, but the session could not be saved securely",
        };
      }
      return { ok: true };
    },
    async logout() {
      const token = await options.credentialService.load(tokenKey);
      if (!token) return;
      try {
        await options.fetchImpl(`${baseUrl}/logout`, {
          method: "POST",
          headers: { Authorization: token },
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
  };
}
