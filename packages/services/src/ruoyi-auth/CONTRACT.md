# ruoyi-auth

负责若依登录、会话恢复及当前用户网关配置读取。`contract.ts` 是可供渲染进程使用的入口；`node.ts` 仅供 Host 装配。

- 网关配置 RPC 返回不含 Key 的快照；登录 token 不通过 RPC 返回。
- `hasSession()` 只检查本地凭据存在；`restoreSession()` 才向若依校验会话。
- 供应商写入及清理由 Host 注入的回调负责，沿用现有 Provider Runtime。
