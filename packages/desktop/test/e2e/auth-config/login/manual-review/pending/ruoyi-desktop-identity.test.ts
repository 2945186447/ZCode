import { TID_CONFIRM_DIALOG_CONFIRM, TID_LOGOUT_BUTTON } from "@zcode/shared/test-ids";
import { clearAppData } from "#e2e/helpers/desktop-app";

// Renderer-only 合成 service 返回；不发起真实认证，不验证 Host 凭据持久化。
describe("RuoYi desktop identity isolation (pending)", () => {
  after(async () => {
    await clearAppData();
  });

  it("keeps official OAuth state separate and enters a local workspace after RuoYi login", async () => {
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

    if (!(await $('[data-testid="ruoyi-login-form"]').isExisting())) {
      await $('[data-testid="login-trigger"]').click();
      await $('[data-testid="login-menu-item"]').click();
    }
    await $('[data-testid="ruoyi-login-form"]').waitForDisplayed();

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
    expect(await browser.execute(() => (window as any).__ruoyiIdentityTest.logoutCalls)).toBe(1);
    await browser.execute(() => {
      const test = (window as any).__ruoyiIdentityTest;
      test.services.ruoyiAuthService = test.original;
      test.store.getState().setOAuthError(null);
      delete (window as any).__ruoyiIdentityTest;
    });
  });
});
