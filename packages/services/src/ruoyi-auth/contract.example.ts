/**
 * ruoyi-auth 标准调用示例：agent 靠模仿写代码，这里放的就是该模仿的那份。
 */
import type { IRuoyiAuthService } from "./contract.js";

export async function exampleRestoreRuoyiDisplayName(auth: IRuoyiAuthService) {
  const session = await auth.restoreSession();
  return session.status === "authenticated" ? session.displayName : null;
}
