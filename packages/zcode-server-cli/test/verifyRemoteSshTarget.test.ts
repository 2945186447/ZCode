import { PassThrough, Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { IRemoteBackend, StdioStream } from "../../server/src/remote/backend.js";
import { createSourceServerTransportAdapter } from "../../server/src/source-server/transportAdapter.js";
import {
  dockerPlatformForTarget,
  resolveVerificationTarget,
} from "../scripts/verify-remote-ssh-target.mjs";

describe("remote SSH verification target", () => {
  it("follows the host architecture when no target is provided", () => {
    expect(resolveVerificationTarget(undefined, "x64")).toBe("linux-x64");
    expect(resolveVerificationTarget(undefined, "arm64")).toBe("linux-arm64");
  });

  it("rejects unsupported host and Darwin targets", () => {
    expect(() => resolveVerificationTarget(undefined, "ia32")).toThrow(
      /Unsupported host architecture/,
    );
    expect(() => resolveVerificationTarget("darwin-arm64", "arm64")).toThrow(/Linux target/);
  });

  it("maps a release target to its Docker platform", () => {
    expect(dockerPlatformForTarget("linux-x64")).toBe("linux/amd64");
    expect(dockerPlatformForTarget("linux-arm64")).toBe("linux/arm64");
  });
});

function commandResult(output: string): StdioStream {
  return {
    stdin: new PassThrough(),
    stdout: Readable.from([output]),
    stderr: Readable.from([]),
    onClose: (listener) => {
      queueMicrotask(() => listener(0));
      return { dispose() {} };
    },
  };
}

describe("Source Server transport product namespace", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, ".yzcode"])(
    "keeps probe, upload, and ingress on one remote root (%s)",
    async (product) => {
      vi.stubEnv("ZCODE_PRODUCT_DATA_DIR", product);
      vi.stubEnv("ZCODE_DATA_BASE_DIR", "controller-only-path");
      const productDir = product ?? ".zcode";
      const root = `$HOME/${productDir}/server`;
      const readRoot = `~/${productDir}/server`;
      const target = { kind: "ssh", host: "example.invalid", username: "test" } as const;
      const exec = vi.fn(async (command: string) => {
        if (command.includes("__ZCODE_PROBE_PLATFORM__")) {
          return commandResult(
            [
              "__ZCODE_PROBE_PLATFORM__",
              "Linux",
              "__ZCODE_PROBE_ARCH__",
              "x86_64",
              "__ZCODE_PROBE_ROOT__",
              `/remote/home/${productDir}/server`,
              "__ZCODE_PROBE_INSTALLED__",
              "1",
              "__ZCODE_PROBE_END__",
              "",
            ].join("\n"),
          );
        }
        if (command.includes("tar_tool=")) return commandResult("tar=tar\n");
        if (command.includes(" update ")) return commandResult('{"ok":true,"applied":true}\n');
        if (command.includes("'serve'")) return commandResult('{"state":"ready","port":1234}\n');
        return commandResult("");
      });
      const upload = vi.fn<IRemoteBackend["upload"]>(async () => {});
      const readFile = vi.fn<IRemoteBackend["readFile"]>(async () => "fixture-token");
      const backend: IRemoteBackend = {
        exec,
        upload,
        readFile,
        async detect() {
          return { platform: "linux", arch: "x64" };
        },
        async exists() {
          return false;
        },
        dispose() {},
      };
      const adapter = createSourceServerTransportAdapter("ssh", {
        createBackend: async () => backend,
      });
      expect(await adapter.probe(target, {})).toMatchObject({
        installed: true,
        installPath: `/remote/home/${productDir}/server`,
      });
      await adapter.installOrUpdate(
        target,
        {
          localArchivePath: "fixture.tar.gz",
          target: "linux-x64",
          version: "1.0.0",
          sha256: "",
          sizeBytes: 1,
          urls: [],
        },
        {},
      );
      const ingress = await adapter.ensureDaemon(target, {});
      (await adapter.openChannel(target, ingress, {})).destroy();
      expect(upload.mock.calls[0]?.[1]).toContain(`${readRoot}/.bootstrap-`);
      expect(readFile).toHaveBeenCalledWith(`${readRoot}/run/ingress-token`);
      const commands = exec.mock.calls.map(([command]) => command);
      expect(commands).toHaveLength(6);
      expect(
        commands
          .filter((command) => !command.includes("tar_tool="))
          .every((command) => command.includes(root)),
      ).toBe(true);
      expect(commands.join("\n")).not.toContain("controller-only-path");
      expect(commands.join("\n")).not.toContain(
        product ? "$HOME/.zcode/server" : "$HOME/.yzcode/server",
      );
    },
  );
});
