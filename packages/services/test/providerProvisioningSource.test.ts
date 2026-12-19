import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createProviderProvisioningSource } from "../src/model-provider/providerProvisioningSource.js";

const encodedConfig = JSON.stringify({
  schemaVersion: 1,
  config: {
    providerOrder: [],
    providerConfigRules: { providerRules: [] },
    modelConfigRules: { providerModelRules: [], manualProviderModelRules: [] },
  },
});
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, readFile: vi.fn(async () => encodedConfig) };
});

describe("provider provisioning OAuth isolation", () => {
  it("does not read OAuth credentials when disabled", async () => {
    const decrypt = vi.fn(async (value: string) => value);
    const source = createProviderProvisioningSource({
      personalRepository: {
        read: vi.fn(async () => ({
          revision: createHash("sha256").update(encodedConfig).digest("hex"),
          providers: {
            keys: () => [],
            toJSON: () => [],
          },
          models: {
            toPersonalJSON: () => ({ providerModelRules: [], manualProviderModelRules: [] }),
          },
        })),
      } as never,
      settingService: {
        get: vi.fn(async () => ({
          providerFamilyDomain: null,
          providerFamilyConnectionSelections: {},
        })),
      } as never,
      credentialFilePath: "unused",
      personalConfigFilePath: "unused",
      cipherProvider: { decrypt } as never,
      includeOAuthCredentials: false,
    });

    const envelope = await source.read("sync");

    expect(envelope.credentials).toEqual([]);
    expect(decrypt).not.toHaveBeenCalled();
  });
});
