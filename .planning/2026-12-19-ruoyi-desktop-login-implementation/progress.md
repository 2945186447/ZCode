## 推送门禁修复
- 分享页多余的 SVG 闭合标签已在 `7bc0ac12` 修复；全仓 Lint 复查为 0 错误。
- 使用仓库架构登记流程纳管 `ruoyi-auth`，区分浏览器契约与 Host 装配入口；OAuth 观察器策略合并到已有的请求分类模块，保持原有行为。
- 登记后 `pnpm architecture:check --changed` 通过，0 项违规。全仓类型检查仍有此前的 `IServiceAccessor.credentialService` 和桌面构建声明等问题；本条不将其标记为通过。
- 下一步：通过正常 pre-push 推送并核对远端 `main`。

## 2026-12-19 Host 登出清理无效果日志诊断
- 用户贴出 18:04 Host 日志：`ruoyi-auth.logout FAIL`，`Account Provider 不允许禁用: account:zai-individual-coding-plan`。这证明该请求仍运行旧清理实现，而不是当前源码的新方案。
- `terminals/442804.txt` 显示当前 Host PID 37420 在 18:00:55 启动；tsup 对 `packages/services/src/node.ts` 的变更通知在 18:01 后触发 Host bundle 重建。Main/Host watcher 只更新磁盘 bundle，不会替换已运行的 Host process，因此旧 Host 继续持有旧代码。
- 当前磁盘 `packages/desktop/out/host/index.js` 搜索已包含 `new ProviderConfig({ visibility: "hidden" })`；源码同样已改为 Personal 删除、Bundled hidden。要让修复生效，需要完全退出并重开 Desktop，使新 Host 进程加载新 bundle。未代用户重启。
- 下一步：用户重开后再触发登出，确认 Host PID 新建且 logout 返回 OK；检查 Z.ai/BigModel 隐藏、登出后登录重新拉取若依网关 Provider。若仍失败，再收集新 PID 的完整 RPC 日志。


- 用户明确要求：登出时全局删除所有供应商，不区分手工配置或自动配置；登录/恢复后重新拉取并创建当前账号供应商。
- 当前实现：所有 Personal Provider 通过现有 `deletePersonalProvider` 删除；Bundled 默认 Provider 无法物理删除，因此通过现有 `savePersonalProviderOverlay(..., { enabled: false })` 全部禁用，确保旧 Z.ai/BigModel 等默认供应商不再可执行/显示为可用；RuoYi gateway credential 同时清理。
- 登录/恢复成功仍调用 gateway config 拉取和同步，按后台数据重新创建/更新“若依网关”供应商及模型。
- Services 编译通过；目标 Oxlint 0 errors，3 个既有 node.ts unused warnings。未启动 Electron，未做真实账号登出/重登视觉验收。


- `ruoyi-gateway` Provider access/schema、shared runtime-access union、CLI 特殊分支和 Host credentialRef request-auth 分派已清理；源码搜索只剩 planning 和保留的 `ruoyiGatewayConfigService`/auth service，不再有复杂扩展代码引用。
- 基础验证 `560423` exit 0：shared/provider/services build、CLI adapters tsc、diff check 全部通过。
- 当前只保留 gateway config 拉取服务；下一步必须复用现有 `createPersonalProvider({ initialConfig })` 和 `addPersonalModel` 链路实现同步，不能继续修旧复杂协议。


- 用户反馈后台下发后没有新供应商，怀疑卡住。源码与当前工作区调用链核对确认：不是请求卡住，而是 `ruoyiAuthService.refreshGatewayConfig()` 从未被登录成功、启动恢复或设置刷新调用；当前只在 `node.ts` 装配 `ruoyiGatewayConfigService`，因此不会产生 gateway config 请求，也不会创建 Personal Provider。
- 现有手动链路已确认：`ProviderSettingsService.createPersonalProvider({ initialConfig })` → `ProviderConfigService` → Personal repository/Registry refresh；`addPersonalModel` 可添加模型。下一步应直接复用这条链路做 RuoYi config mapper/sync，不继续 `ruoyi-gateway access/shared request-auth` 新协议。
- 仍需解决 Host 装配顺序：gateway 拉取服务在 node 前段创建，ProviderSettings service 在 runtime 创建；同步应作为 Host 内部 command/callback，在两者装配完成后调用，避免把完整 Key 送到 renderer。
- 本轮未修改业务代码，未读取真实凭据，未调用 RuoYi 接口。
- 用户授权移除未完成的 `ruoyi-gateway access/shared request-auth` 扩展。已确认全仓不再有 `ruoyi-gateway`、`ZCodeProviderRuntimeAccess` 或 CLI 特殊分支引用；保留 `ruoyiGatewayConfigService` 与 `IRuoyiAuthService.refreshGatewayConfig()` 作为下一步复用手动供应商链路的基础。
- Provider、shared、services 和 CLI adapters 定向编译通过，diff check 通过。清理过程中保留已有工作区改动，不回滚其它功能。
- 新方向：不再新设计 Provider access/request-auth；下一步审查现有手动供应商保存链路，将 gateway config 映射为现有 Provider/Model 写入和 Registry refresh。

- 用户确认放弃未完成的 `ruoyi-gateway access/shared request-auth` 复杂路线，原因是现有手动添加供应商链路已通，应该复用而不是新造 Provider 协议。
- 保留 `ruoyiGatewayConfigService.ts` 和 `IRuoyiAuthService.refreshGatewayConfig()` 第一切片：只负责拉取/校验后台配置，并把 Key 写入加密 credential store。它尚未接入 Provider 写入。
- 需要移除：`ruoyi-gateway` provider schema/config/resolver 序列化、shared `zcodeProviderRuntimeAccessSchema`、CLI adapters 的 ruoyi-gateway 特殊分支、Host request-auth resolver 的 ruoyi credentialRef 分派。未完成链路不要继续修补。
- 新实现目标：RuoYi login/restore → 拉取 config → 映射到现有手动供应商保存/模型添加链路 → 复用 Registry 刷新。下一步先清理上述未完成扩展，再审查现有手动供应商保存调用点。



## Latest session override — 2026-12-19 Phase 3 read-only resume







## 2026-12-19 最终 OAuth/订阅复扫与消费者矩阵
- 复扫桌面生产代码：仍可见的 `zcodejwttoken` 读取集中在自动更新、帮助/公开 ClientConfig、桌面深链兼容和已有 Host 兼容函数；已确认的官方服务路径（Marketing/VoiceInput/Highspeed/Official MCP/Feedback/quota/ClientScenes/Provisioning OAuth/Telemetry）均有 desktop authority 隔离。
- 桌面 Host wiring 结果：`officialAccountProviderEnabled` 控制 Account Provider、Marketing、Feedback、VoiceInput、Highspeed、ClientConfig booster、ClientScenes 和 Provisioning Source；`officialOffPeakEnabled` 控制 Off-peak 工具/同步；`officialMcpEnabled` 控制 Official MCP credential source/resolver；Subscription 的 force update/购买类方法 fail-closed；Provider Provisioning Target 禁止 attached-remote OAuth credential。
- Web/standalone 保留 OAuth、套餐、官方 MCP 和 Web OAuth 兼容路径；桌面保留 RuoYi、通用 Provider/API Key/Personal config、workspace/session、通用 MCP/远控协议、CloudContent、本地 App Usage 和公开 ClientConfig 通用字段。
- 复扫发现的**未完全收口但有明确边界**：桌面 Main 仍有自动更新/帮助/桌面上下文配置读取 `zcodejwttoken` 的兼容入口；OAuth service 本体仍注册供 Host 401/共享接口使用；Coding Plan webview 的 native/preload/window chrome 文件仍存在，但组件已桌面打开即关闭，旧入口 reachability 尚未跑 Electron 验证。它们不应在无运行时证据下直接删除。
- 低风险剩余：E2E/fixture/WDIO 中大量 OAuth key 仅为测试数据，不作为生产遗漏；Web OAuth 源码是预期保留路径。
- 建议的最终验收：启动一次打包或 dev Electron，验证 RuoYi 登录/恢复/退出、普通 Personal/API Key 模型请求、Settings/Provider、远程 workspace、通用 MCP；同时抓取请求确认桌面不出现 OAuth profile/CLI、marketing、ASR、highspeed、quota/entitlement/reset、official MCP credential、feedback、client scenes 请求。force-update/公开 ClientConfig 等兼容请求需单独记录并确认不返回官方权益字段。

## 2026-12-22 桌面若依认证守卫续接
- Root 在 Host 确认认证并完成配置同步前不恢复工作区；失效事件使迟到的恢复投影失效。认证或配置请求暂时失败时不按 401 处理。
- 按若依保留命名空间原子更新或清理 Provider、模型和默认选中项，保留同名手动配置。补充手动模型已可用时刷新仍需登录的候选 E2E。
- 最终 `pnpm typecheck`、`pnpm lint`（0 错误、522 告警）、`pnpm architecture:check --changed`（0 违规）通过。按要求未启动项目，未执行 Electron E2E。

## 2026-12-22 YZCode 桌面账号剥离续接
- 在现有工作区改动上收口：YZ 桌面本机 Host 不注册旧 OAuth RPC；Main 拒绝旧登录及购买回跳；购买 WebView 在挂载前按品牌禁用。远端 workspace 的 RPC 合同与非 YZ 路径不改。
- 恢复 `IServiceAccessor.credentialService` 类型声明：若依首轮接入误用 `ruoyiAuthService` 替换了它，但实际凭据服务一直在 Host 发布，远端 workspace 仍需要它。Web 首页未连接 workspace 时采用现有不支持服务适配器，不增加认证路径。
- 新增候选 E2E 断言 YZ Main 未监听旧登录 IPC；未启动或重启 Electron，未做真实账号验收。桌面产品身份工程测试 11 项通过。架构检查 0 违规，Lint 0 错误（524 条已有告警）；全仓 typecheck 退出 2，剩余为既有 UI 类型问题和桌面 `app-control-navigation` 缺生成声明，已不再报告通用凭据、Web 若依适配或购买组件的错误。

## 2026-12-22 登录守卫：默认工作区跨会话竞态
- 源码确认：Host 失效通知递增 Root 的会话代数，旧默认工作区请求不能打开窗口，但窗口级的一次性标记未重置，旧请求的失败和结束回调也仍可更新界面。
- Root 在收到 Host 失效通知时重置默认工作区初始化标记及等待状态；旧代数的成功、失败、结束均不再改动界面。未改 Host、Web 或远控协议。
- 已补候选 Electron 回归：挂起首次默认工作区请求，经真实 Host logout 事件回到登录页，合成重登后发起第二次初始化；旧请求先返回时仍显示等待，只有第二次返回才显示工作区。按既有约定未启动 Electron，回归未运行。
- 本轮 `pnpm typecheck`、`pnpm lint`（0 错误、522 条与基线一致的告警，无本次涉及 Hook 新告警）、`pnpm architecture:check --changed`（0 违规）、`git diff --check` 均通过。

## 2026-12-22 用户报告 `pnpm dev:desktop` 编译失败
- 用户确认旧进程退出、重新执行 `pnpm dev:desktop` 后仍失败；证据定位到 `cold-event-merge.ts` 冷恢复 Hook 分支引用 `durableTurnIds`，该作用域实际变量名是 `durableTranscriptTurnIds`。
- 修复该未定义引用；同时保留并收紧模型恢复回归：只保留最后一个未持久 turn 的选模事实，及持久轮次终态后未被后续未完成 turn 覆盖的当前选模；已持久完成历史由 transcript 重建，避免旧 memory `ModelSelected` 覆盖历史或当前选择。
- 新增 CLI 回归覆盖历史轮旧选择被抑制、末轮后新选择保留。
- 最终验证：`@zcode/bootstrap` typecheck 通过；`cold-event-merge.test.ts` 26/26；格式检查通过；定向 Oxlint 退出 0，有 1 条测试文件既有 `no-unsafe-optional-chaining` warning（`cold-event-merge.test.ts:588`）。`pnpm dev:desktop` 未由我重跑（不启动项目）；用户已报告它仍无法打开窗口，需用户自行重试编译入口确认。
- 仍未验证桌面 Electron E2E 和真实同账号重新登录；广泛冷恢复组合曾有 Windows SQLite 锁/超时失败，另需独立处理。
