import { describe, expect, it, vi } from "vitest";
import { createProviderProvisioningTarget } from "../src/model-provider/providerProvisioningTarget.js";

describe("provider provisioning target OAuth isolation", () => {
  it("rejects OAuth credentials when the target disallows them", async () => {
    const target = createProviderProvisioningTarget({
      providerRuntime: { start: vi.fn(), registryService: { refresh: vi.fn() } } as never,
      personalRepository: {} as never,
      accountProviderSource: { refresh: vi.fn() },
      credentialService: { loadMany: vi.fn(), updateMany: vi.fn() },
      settingService: {} as never,
      personalConfigFilePath: "unused",
      stateFilePath: "unused",
      allowOAuthCredentials: false,
    });

    await expect(
      target.apply({
        schemaVersion: 3,
        syncId: "sync",
        personalConfig: {
          providerConfigRules: { providerRules: [] },
          modelConfigRules: { providerModelRules: [], manualProviderModelRules: [] },
        },
        accountSettings: {
          providerFamilyDomain: null,
          providerFamilyConnectionSelections: {},
        },
        credentials: [{ scope: "oauth-session", key: "zcodejwttoken", value: "secret" }],
      } as never),
    ).rejects.toThrow("不允许同步的 Credential key");
  });
});
