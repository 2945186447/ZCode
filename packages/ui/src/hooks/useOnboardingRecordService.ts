import { useOptionalServices } from "./useServices.js";

/**
 * Onboarding 完成记录服务（本地持久化，后续上传服务器）。
 * 无 ServiceProvider 或宿主未注册该服务时返回 null，调用方需判空降级。
 */
export function useOnboardingRecordService() {
  const services = useOptionalServices();
  return services?.onboardingRecordService ?? null;
}
