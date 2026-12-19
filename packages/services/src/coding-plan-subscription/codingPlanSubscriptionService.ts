import type { OAuthAccountMaterial } from "#src/oauth/repo/oauthCredentialRepo.js";
import {
  applyDynamicWorkflowUserMode,
  createDynamicWorkflowClientConfig,
  normalizeDynamicWorkflowMode,
  ZCODE_DYNAMIC_WORKFLOW_MODE_ENV,
  type ApiClient,
  type ServiceAuthorityMode,
} from "@zcode/shared";
import type { ICredentialService } from "../credential/credential.js";
import type { ICodingPlanSubscriptionService } from "./codingPlanSubscription.js";
import { BigModelCodingPlanSubscriptionProvider } from "./bigmodelCodingPlanSubscriptionProvider.js";
import type { ModelSelectionView } from "@zcode/provider";
import { ZaiCodingPlanSubscriptionProvider } from "./zaiCodingPlanSubscriptionProvider.js";

interface CodingPlanSubscriptionServiceDependencies {
  apiClient: ApiClient;
  serviceAuthorityMode?: ServiceAuthorityMode;
  loadOAuthAccountMaterial: (family: "zai" | "bigmodel") => Promise<OAuthAccountMaterial | null>;
  credentialService: Pick<ICredentialService, "load">;
  resolveOffPeakModelSelectionView?: () => Promise<ModelSelectionView>;
  /**
   * 用户在设置里选的动态工作流模式（launch.md「The user's choice」）。只有拥有设置权威的装配
   * （desktop 本地 Host、web/standalone server）注入；缺省时快照只含服务端的「提供」。
   */
  resolveDynamicWorkflowUserMode?: () => Promise<unknown>;
}

/**
 * 原 service 把所有调用直接绑定到单一 BigModelCodingPlanSubscriptionProvider，
 * zai family 没有独立的 Team Plan 定价来源（死代码）。
 *
 * zai 与 bigmodel Team Plan 全链路对称化：
 * 同时持有 bigmodel 和 zai 两个 provider 实例；enterprise 读路径（getEnterprisePricing）按
 * request.family 路由到对应实例；缺省 family 时保持 bigmodel，向后兼容既有调用点。
 *
 * 其余方法（购买/staticConfigs/preview 等）语义与 family 无关或已在 provider 内部按
 * request.providerId 动态路由，统一委托给 bigmodel provider 即可：
 *   - 企业购买闭环（balance/order/pending/cancel/continue/status）按产品决策仍只走 bigmodel 域。
 *   - staticConfigs 是平台级 client/configs，与 family 无关。
 *   - 购买类（Stripe/PayPal/preview/createSign 等）已通过 request.providerId 在 provider 内路由。
 */
export function createCodingPlanSubscriptionService(
  dependencies: CodingPlanSubscriptionServiceDependencies,
): ICodingPlanSubscriptionService {
  const bigmodelProvider = new BigModelCodingPlanSubscriptionProvider(dependencies);
  const zaiProvider = new ZaiCodingPlanSubscriptionProvider(dependencies);
  // 桌面身份已迁至 RuoYi；配置入口同时供 Renderer 和 Agent 使用，须在服务 owner 统一断开官方请求。
  const usesLocalDesktopConfig =
    dependencies.serviceAuthorityMode === "desktop-local" ||
    dependencies.serviceAuthorityMode === "desktop-attached-remote";

  // 按 family 选择 enterprise 读路径 provider；缺省（含未指定 family 的历史调用）走 bigmodel。
  const resolveEnterprisePricingProvider = (
    family?: "bigmodel" | "zai",
  ): BigModelCodingPlanSubscriptionProvider => (family === "zai" ? zaiProvider : bigmodelProvider);

  const unavailable = async (): Promise<never> => {
    throw new Error("coding_plan_unavailable");
  };

  return {
    batchPreview: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.batchPreview(request),
    getStaticProducts: async () =>
      usesLocalDesktopConfig ? {} : bigmodelProvider.getStaticProducts(),
    getStaticTeamProducts: async () =>
      usesLocalDesktopConfig ? {} : bigmodelProvider.getStaticTeamProducts(),
    getStartPlanPreview: async () =>
      usesLocalDesktopConfig ? null : bigmodelProvider.getStartPlanPreview(),
    getManualClaimPlanPreviews: async () =>
      usesLocalDesktopConfig ? { plans: [] } : bigmodelProvider.getManualClaimPlanPreviews(),
    claimManualPlan: async (request) =>
      usesLocalDesktopConfig
        ? { success: false, code: 403, message: "" }
        : bigmodelProvider.claimManualPlan(request),
    getOffPeakClientConfig: async (options) =>
      usesLocalDesktopConfig
        ? { enabled: false, modelSelectionView: { revision: 0, providers: [] } }
        : bigmodelProvider.getOffPeakClientConfig(options),
    // 桌面使用本地提供策略；其他 Host 继续通过 bigmodel 读取平台配置。
    // 用户选择在这里应用，Renderer 与 Agent 复用 shared 的同一裁决。
    getDynamicWorkflowClientConfig: async (options) => {
      const localMode = normalizeDynamicWorkflowMode(process.env[ZCODE_DYNAMIC_WORKFLOW_MODE_ENV]);
      const offer = usesLocalDesktopConfig
        ? createDynamicWorkflowClientConfig(
            localMode ?? "onDemand",
            localMode ? "override" : "default",
          )
        : await bigmodelProvider.getDynamicWorkflowClientConfig(options);
      const resolveUserMode = dependencies.resolveDynamicWorkflowUserMode;
      return resolveUserMode ? applyDynamicWorkflowUserMode(offer, await resolveUserMode()) : offer;
    },
    getModelContextBudgetStrategy: () => bigmodelProvider.getModelContextBudgetStrategy(),
    getBillingDiscount: async () =>
      usesLocalDesktopConfig ? undefined : bigmodelProvider.getBillingDiscount(),
    getRequestVerificationConfig: async () =>
      usesLocalDesktopConfig ? null : bigmodelProvider.getRequestVerificationConfig(),
    getForceUpdateConfig: async () =>
      usesLocalDesktopConfig ? null : bigmodelProvider.getForceUpdateConfig(),
    productInfo: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.productInfo(request),
    preview: usesLocalDesktopConfig ? unavailable : (request) => bigmodelProvider.preview(request),
    createSign: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.createSign(request),
    updateSign: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.updateSign(request),
    checkPayment: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.checkPayment(request),
    checkPendingOrders: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.checkPendingOrders(request),
    queryStripeCards: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.queryStripeCards(request),
    bindStripeCard: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.bindStripeCard(request),
    unbindStripeCard: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.unbindStripeCard(request),
    payStripe: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.payStripe(request),
    checkPaypalSupport: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.checkPaypalSupport(request),
    createPaypalSetupToken: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.createPaypalSetupToken(request),
    subscribePaypal: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.subscribePaypal(request),
    getEnterprisePricing: usesLocalDesktopConfig
      ? unavailable
      : (request) =>
          resolveEnterprisePricingProvider(request?.family).getEnterprisePricing(request),
    getEnterpriseBalance: usesLocalDesktopConfig
      ? unavailable
      : () => bigmodelProvider.getEnterpriseBalance(),
    calculateEnterpriseOrder: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.calculateEnterpriseOrder(request),
    createEnterpriseOrder: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.createEnterpriseOrder(request),
    getEnterprisePendingOrders: usesLocalDesktopConfig
      ? unavailable
      : () => bigmodelProvider.getEnterprisePendingOrders(),
    cancelEnterpriseOrder: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.cancelEnterpriseOrder(request),
    continueEnterpriseOrderPayment: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.continueEnterpriseOrderPayment(request),
    checkEnterpriseOrderStatus: usesLocalDesktopConfig
      ? unavailable
      : (request) => bigmodelProvider.checkEnterpriseOrderStatus(request),
  };
}
