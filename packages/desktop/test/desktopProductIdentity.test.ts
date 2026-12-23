import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  resolveDesktopArtifactSuffix,
  resolveDesktopProductFlavor,
  resolveWindowsAppUserModelId,
  resolveDesktopProductIdentity,
} from "../scripts/desktop-product-identity.mjs";

describe("desktop product identity", () => {
  it("开发与安装包共享唯一的 YZCode 身份", () => {
    expect(resolveDesktopProductIdentity()).toEqual({
      flavor: "production",
      appId: "com.yzcode.desktop",
      productName: "YZCode",
      linuxExecutableName: "yzcode",
      linuxPackageName: "yzcode",
      cuaHelperInstallVariant: null,
    });
    expect(resolveDesktopProductFlavor()).toBe("production");
    expect(resolveWindowsAppUserModelId()).toBe(resolveDesktopProductIdentity().appId);
  });

  it("产物后缀仍区分测试与生产后端", () => {
    expect(resolveDesktopArtifactSuffix({ ZCODE_ENV: "test" })).toBe("_TEST");
    expect(resolveDesktopArtifactSuffix({ ZCODE_ENV: "production" })).toBe("");
    expect(resolveDesktopArtifactSuffix({})).toBe("_TEST");
  });

  it("根锁文件的发布版本与构建版本一致", () => {
    const readRootJson = (name: string) =>
      JSON.parse(readFileSync(resolve(import.meta.dirname, "../../..", name), "utf8"));
    const version = readRootJson("package.json").version;
    const lock = readRootJson("package-lock.json");
    expect(lock.version).toBe(version);
    expect(lock.packages[""].version).toBe(version);
  });
});
