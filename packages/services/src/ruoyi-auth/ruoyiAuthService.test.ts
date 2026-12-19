import { describe, expect, it, vi } from "vitest";
import { createRuoyiAuthService } from "./ruoyiAuthService.js";

function createCredentials() {
  const values = new Map<string, string>();
  return {
    values,
    service: {
      load: vi.fn(async (key: string) => values.get(key) ?? null),
      save: vi.fn(async (key: string, value: string) => {
        values.set(key, value);
      }),
      delete: vi.fn(async (key: string) => {
        values.delete(key);
      }),
    },
  };
}

describe("createRuoyiAuthService", () => {
  it("posts credentials and stores the returned token in credential storage", async () => {
    const credentials = createCredentials();
    const fetchImpl = vi.fn(async (url: string | URL) =>
      String(url).endsWith("/getInfo")
        ? Response.json({
            code: 200,
            user: { userId: 1, userName: "admin", nickName: " 示例用户 " },
          })
        : Response.json({ code: 200, token: "session-token" }),
    );
    const service = createRuoyiAuthService({
      fetchImpl,
      baseUrl: "http://localhost:8082/",
      credentialService: credentials.service,
    });

    await expect(service.login({ username: " admin ", password: "secret" })).resolves.toEqual({
      ok: true,
      displayName: "示例用户",
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      "http://localhost:8082/getInfo",
      expect.objectContaining({
        headers: { Authorization: "Bearer session-token", Accept: "application/json" },
      }),
    );
    expect(fetchImpl).toHaveBeenCalledWith(
      "http://localhost:8082/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          username: "admin",
          password: "secret",
          code: "",
          uuid: "",
        }),
      }),
    );
    expect(credentials.values.get("ruoyi:access_token")).toBe("session-token");
  });

  it("returns server login failures without saving a token", async () => {
    const credentials = createCredentials();
    const fetchImpl = vi.fn(async () => Response.json({ code: 500, msg: "用户名或密码错误" }));
    const service = createRuoyiAuthService({
      fetchImpl,
      baseUrl: "http://localhost:8082",
      credentialService: credentials.service,
    });

    await expect(service.login({ username: "admin", password: "wrong" })).resolves.toEqual({
      ok: false,
      message: "用户名或密码错误",
    });
    expect(credentials.service.save).not.toHaveBeenCalled();
  });

  it("rejects a login when the user profile endpoint returns 401", async () => {
    const credentials = createCredentials();
    const fetchImpl = vi.fn(async (url: string | URL) =>
      String(url).endsWith("/getInfo")
        ? Response.json({ code: 401, msg: "session expired" })
        : Response.json({ code: 200, token: "session-token" }),
    );
    const service = createRuoyiAuthService({
      fetchImpl,
      baseUrl: "http://localhost:8082",
      credentialService: credentials.service,
    });

    await expect(service.login({ username: "admin", password: "synthetic" })).resolves.toEqual({
      ok: false,
      message: "Login session is no longer valid. Sign in again.",
    });
    expect(credentials.service.save).not.toHaveBeenCalled();
  });

  it("uses a Bearer token for logout and clears local credentials", async () => {
    const credentials = createCredentials();
    credentials.values.set("ruoyi:access_token", "session-token");
    const fetchImpl = vi.fn(async () => new Response(null, { status: 200 }));
    const service = createRuoyiAuthService({
      fetchImpl,
      baseUrl: "http://localhost:8082",
      credentialService: credentials.service,
    });

    await service.logout();

    expect(fetchImpl).toHaveBeenCalledWith(
      "http://localhost:8082/logout",
      expect.objectContaining({
        headers: { Authorization: "Bearer session-token", Accept: "application/json" },
      }),
    );
    expect(credentials.values.has("ruoyi:access_token")).toBe(false);
  });
});
