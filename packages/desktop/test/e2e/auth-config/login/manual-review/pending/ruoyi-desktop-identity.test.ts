import { PlatformChannels } from "@zcode/shared";
import { TID_CONFIRM_DIALOG_CONFIRM, TID_LOGOUT_BUTTON } from "@zcode/shared/test-ids";
import { clearAppData } from "#e2e/helpers/desktop-app";

// Renderer-only 合成 service 返回；不发起真实认证，不验证 Host 凭据持久化。
describe("RuoYi desktop identity isolation (pending)", () => {
  after(async () => {
    await clearAppData();
  });

  it("does not register legacy login IPC on desktop", async () => {
    const listeners = await browser.electron.execute(
      (electron, channels) => channels.map((channel) => electron.ipcMain.listenerCount(channel)),
      [PlatformChannels.OAuthRegisterState, PlatformChannels.OAuthCallbackHandled],
    );
    expect(listeners).toEqual([0, 0]);
  });

  it("requires login after reload even with a usable manual provider", async () => {
    await browser.waitUntil(
      () =>
        browser.execute(() =>
          Boolean(
            document.querySelector(
              '[data-testid="ruoyi-login-form"], [data-testid="login-trigger"]',
            ),
          ),
        ),
      { timeout: 60_000 },
    );

    await $('[data-testid="ruoyi-login-form"]').waitForDisplayed();
    await expect($('[data-testid="v4-composer"]')).not.toExist();
    await expect($('[data-testid="composer-provider-trigger"]')).not.toExist();

    const manualModelAvailable = await browser.execute(async () => {
      const element = document.querySelector('[data-testid="ruoyi-login-form"]')!;
      const fiberKey = Object.keys(element).find((key) => key.startsWith("__reactFiber"))!;
      let fiber = (element as unknown as Record<string, any>)[fiberKey];
      while (fiber && !fiber.memoizedProps?.value?.providerSettingsService) {
        fiber = fiber.return;
      }
      const services = fiber?.memoizedProps?.value;
      if (!services) throw new Error("Expected desktop service context");
      const providers = services.providerSettingsService;
      const { providerId } = await providers.createPersonalProvider({
        providerName: "E2E Manual API Key",
        initialConfig: {
          api: { type: "openai-responses", baseUrl: "https://example.invalid/v1" },
          access: { type: "api-key", apiKey: "synthetic-e2e-key" },
        },
      });
      await providers.addPersonalModel(providerId, "e2e-manual-model", {});
      const selection = await services.modelSelectionService.getView();
      return selection.providers.some(
        (provider: { providerId: string; models: { modelId: string }[] }) =>
          provider.providerId === providerId &&
          provider.models.some((model) => model.modelId === "e2e-manual-model"),
      );
    });
    expect(manualModelAvailable).toBe(true);
    await browser.refresh();
    await $('[data-testid="ruoyi-login-form"]').waitForDisplayed({ timeout: 30_000 });
    await expect($('[data-testid="v4-composer"]')).not.toExist();
  });

  it("initializes the default workspace after re-login while an old request is pending", async () => {
    const form = '[data-testid="ruoyi-login-form"]';
    await $(form).waitForDisplayed({ timeout: 60_000 });
    await browser.execute((selector) => {
      const element = document.querySelector(selector)!;
      const fiberKey = Object.keys(element).find((key) => key.startsWith("__reactFiber"))!;
      let fiber = (element as unknown as Record<string, any>)[fiberKey];
      while (fiber && !fiber.memoizedProps?.value?.ruoyiAuthService) fiber = fiber.return;
      const services = fiber?.memoizedProps?.value;
      if (!services) throw new Error("Expected desktop service context");
      let releaseOld: (() => void) | undefined;
      let releaseCurrent: (() => void) | undefined;
      let calls = 0;
      const fileService = services.fileService;
      const ensure = fileService.ensureConversationWorkspace.bind(fileService);
      services.ruoyiAuthService.login = async () => ({ ok: true });
      fileService.ensureConversationWorkspace = () => {
        calls += 1;
        if (calls === 1) {
          return new Promise((resolve) => {
            releaseOld = () => resolve({ path: "C:/stale-e2e-workspace" });
          });
        }
        if (calls !== 2) return ensure();
        return new Promise((resolve, reject) => {
          releaseCurrent = () => void ensure().then(resolve, reject);
        });
      };
      (window as any).__ruoyiFallbackRace = {
        invalidate: () => services.ruoyiAuthService.logout(),
        releaseOld: () => releaseOld?.(),
        releaseCurrent: () => releaseCurrent?.(),
        calls: () => calls,
      };
    }, form);

    // Root 已订阅真实服务事件；重载会清掉替身，因此通过真实 Host 的 logout 触发失效。
    const signIn = async () => {
      await $(`${form} input[autocomplete="username"]`).setValue("e2e-user");
      await $(`${form} input[autocomplete="current-password"]`).setValue("synthetic-only");
      await $(`${form} button[type="submit"]`).click();
    };
    try {
      await signIn();
      await browser.waitUntil(
        () => browser.execute(() => (window as any).__ruoyiFallbackRace.calls() === 1),
        { timeout: 30_000 },
      );
      await browser.execute(() => (window as any).__ruoyiFallbackRace.invalidate());
      await $(form).waitForDisplayed();
      await signIn();
      await browser.waitUntil(
        () => browser.execute(() => (window as any).__ruoyiFallbackRace.calls() === 2),
        { timeout: 30_000 },
      );
      await browser.execute(() => (window as any).__ruoyiFallbackRace.releaseOld());
      await expect($('[data-testid="root-startup-loading"]')).toBeDisplayed();
      await expect($('[data-testid="v4-composer"]')).not.toExist();
      await browser.execute(() => (window as any).__ruoyiFallbackRace.releaseCurrent());
      await $('[data-testid="v4-composer"]').waitForDisplayed({ timeout: 30_000 });
    } finally {
      await browser.refresh();
    }
  });

  it("enters the workspace only after authentication and hides it again on logout", async () => {
    await browser.execute(() => {
      const element = document.querySelector('[data-testid="ruoyi-login-form"]')!;
      const fiberKey = Object.keys(element).find((key) => key.startsWith("__reactFiber"))!;
      let fiber = (element as unknown as Record<string, any>)[fiberKey];
      let serviceValue: any;
      let storeValue: any;
      while (fiber) {
        const value = fiber.memoizedProps?.value;
        if (value?.ruoyiAuthService) serviceValue ??= value;
        if (value?.getState?.().setRuoyiLoginCompleted) storeValue ??= value;
        fiber = fiber.return;
      }
      if (!serviceValue || !storeValue) throw new Error("Expected desktop service/store contexts");
      const login = serviceValue.ruoyiAuthService.login;
      const logout = serviceValue.ruoyiAuthService.logout;
      const test: {
        loginCalls: number;
        logoutCalls: number;
        store: any;
        restore?: () => void;
      } = { loginCalls: 0, logoutCalls: 0, store: storeValue };
      (window as any).__ruoyiIdentityTest = test;
      serviceValue.ruoyiAuthService.login = async () => {
        test.loginCalls += 1;
        return test.loginCalls === 1 ? { ok: false, message: "E2E_LOGIN_REJECTED" } : { ok: true };
      };
      serviceValue.ruoyiAuthService.logout = async () => {
        test.logoutCalls += 1;
        await logout();
      };
      test.restore = () => {
        serviceValue.ruoyiAuthService.login = login;
        serviceValue.ruoyiAuthService.logout = logout;
      };
      storeValue.getState().setOAuthError("E2E_OLD_OFFICIAL_OAUTH_ERROR");
      storeValue.getState().markOAuthSuccess();
    });

    await expect($('[data-testid="ruoyi-login-form"]')).toBeDisplayed();
    await expect($('[data-testid="oauth-login-button"]')).not.toExist();
    await $('[data-testid="ruoyi-login-form"] input[autocomplete="username"]').setValue("e2e-user");
    await $('[data-testid="ruoyi-login-form"] input[autocomplete="current-password"]').setValue(
      "synthetic-only",
    );
    await $('[data-testid="ruoyi-login-form"] button[type="submit"]').click();
    await expect($('[data-testid="ruoyi-login-form"] [role="alert"]')).toHaveText(
      "E2E_LOGIN_REJECTED",
    );
    await $('[data-testid="ruoyi-login-form"] button[type="submit"]').click();
    await browser.waitUntil(
      () =>
        browser.execute(() => {
          const test = (window as any).__ruoyiIdentityTest;
          return (
            test?.store.getState().ruoyiLoginCompleted &&
            !document.querySelector('[data-testid="ruoyi-login-form"]')
          );
        }),
      { timeout: 30_000 },
    );
    await $('[data-testid="login-trigger"]').waitForDisplayed();
    const state = await browser.execute(() => {
      const test = (window as any).__ruoyiIdentityTest;
      return {
        user: test.store.getState().user,
        completed: test.store.getState().ruoyiLoginCompleted,
      };
    });
    expect(state).toEqual({ user: null, completed: true });
    await $('[data-testid="login-trigger"]').click();
    await $(`[data-testid="${TID_LOGOUT_BUTTON}"]`).click();
    await $('[data-testid="ruoyi-logout-confirm"]').waitForDisplayed();
    await $('[data-testid="alert-dialog-cancel"]').click();
    await $(`[data-testid="${TID_LOGOUT_BUTTON}"]`).click();
    await $('[data-testid="ruoyi-logout-confirm"]').waitForDisplayed();
    await $(`[data-testid="${TID_CONFIRM_DIALOG_CONFIRM}"]`).click();
    await $('[data-testid="ruoyi-login-form"]').waitForDisplayed();
    await expect($('[data-testid="v4-composer"]')).not.toExist();
    await expect($('[data-testid="composer-provider-trigger"]')).not.toExist();
    expect(await browser.execute(() => (window as any).__ruoyiIdentityTest.logoutCalls)).toBe(1);
    await browser.execute(() => {
      const test = (window as any).__ruoyiIdentityTest;
      test.restore?.();
      test.store.getState().setOAuthError(null);
      delete (window as any).__ruoyiIdentityTest;
    });
  });
});
