import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../../../../../../", import.meta.url));
const entry = "/packages/ui/test/browser/manual-review/pending/workspace-service-hooks.fixture.tsx";

test("workspace service hooks retain context and remote routing as scope changes", async (t) => {
  const server = await createServer({
    root,
    configFile: false,
    plugins: [
      react(),
      {
        name: "workspace-service-hooks-fixture",
        configureServer(vite) {
          vite.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith("/fixture?")) return next();
            res.setHeader("Content-Type", "text/html");
            res.end(
              await vite.transformIndexHtml(
                req.url,
                `<!doctype html><div id="root"></div><script type="module" src="${entry}"></script>`,
              ),
            );
          });
        },
      },
    ],
    resolve: { alias: { "@": `${root}packages/ui/src` } },
    optimizeDeps: {
      noDiscovery: true,
      include: ["react", "react-dom/client", "zustand", "zustand/react/shallow", "zod"],
    },
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  t.after(() => server.close());
  await server.listen();
  const executablePath = process.env.ZCODE_E2E_MOBILE_BROWSER_EXECUTABLE;
  const browser = await chromium.launch(
    executablePath ? { executablePath } : { channel: "chrome" },
  );
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(60_000);
  page.setDefaultTimeout(15_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const origin = server.resolvedUrls.local[0];
  const expectOutput = (id, value) =>
    page.getByTestId(id).getByText(value, { exact: true }).waitFor();
  const expectOwner = (owner) => expectOutput("owners", Array(3).fill(owner).join(","));

  await page.goto(`${origin}fixture?no-service`);
  await expectOutput("record", "absent");
  await page.goto(`${origin}fixture?no-tab-store`);
  await expectOwner("context");
  await expectOutput("record", "absent");
  await page.goto(`${origin}fixture?tab-store&record`);
  await expectOwner("context");
  await expectOutput("record", "present");
  for (const [scope, owner] of [
    ["empty", "context"],
    ["local", "base"],
    ["remote", "remote"],
    ["preferred", "remote"],
    ["waiting", "disconnected"],
    ["context", "context"],
  ]) {
    await page.getByRole("button", { name: scope, exact: true }).click();
    await expectOwner(owner);
  }
  assert.deepEqual(errors, []);
});
