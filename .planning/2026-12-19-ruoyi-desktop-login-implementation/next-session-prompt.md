# 新对话续接提示词

- 桌面 Root 不挂 Rewards/Marketing/官方购买弹窗 provider；桌面设置隐藏官方 Coding Plan 导航/购买/重连/解绑 UI，保留通用 Provider/API Key。
- 本轮桌面 ModelProviderSection 已跳过旧 OAuth account availability/purchase state/套餐 entitlement 自动读取，刷新按钮只 reload 本地 Provider，套餐连接/解绑回调短路。专项 lint/typecheck/format 结果及全仓欠账见 progress 的换会话交接条目。
旧复杂扩展已彻底清理，基础编译验证 `560423` 通过。下一步不要恢复新 Provider 协议，直接审查 `createPersonalProvider`/`addPersonalModel`，实现 gateway config 到现有手动供应商链路的同步。

## 本轮续接要点
- 最近只读复核已确认 Host 共享 NodeApiClient 的两个 OAuth 失败观察器：关联 profile refresh 只匹配 BigModel business URL + 精确关联 OAuth token；JWT 过期清理只匹配当前 ZCode JWT / active OAuth business token，并由 OAuthService 串行复核。普通 Provider API Key 与 RuoYi token 不符合这些分类条件。
- 观察器目前在 Host 共享客户端无 authority 条件注册；桌面即使 UI 禁用 OAuth，若旧 OAuth 凭据仍参与请求仍可能走观察器。建议下一步按 desktop-local/desktop-attached-remote 不注册两个回调，先加注册条件回归测试；保留 Web/standalone 行为和 OAuth 服务本体。
- 未做代码实现、无运行时验证；现有大量工作区改动及 untracked E2E 必须保留。

- 仅改 ZCode UI：Desktop Root 不执行官方 OAuth 缓存恢复、JWT 失效提示、polling/deep-link callback；保留 Main renderer-ready 握手。Web 原有生命周期保留。
- 桌面 Welcome 仅挂载独立 RuoYi 表单，不运行 useOAuth 或其基于官方 user/error/success 的自动完成。Root/侧栏使用独立窗口 Store 字段 ruoyiLoginCompleted，只有本轮真实 login 成功才置 true；不持久化/广播，不伪造 UserInfo，不把 hasSession 当作服务端校验。
- 桌面 Provider 守卫不要求官方 family domain/user；保留真实 Provider 可用性，RuoYi 成功可进入已有/默认本地工作区。模型自动配置尚未实现。
- 桌面退出仅调 ruoyiAuthService.logout、清空窗口投影并打开 RuoYi 登录，不走官方 OAuth logout/relaunch/清理第三方凭据。旧官方登录意图取消，不用 RuoYi 成功冒充 OAuth success。
- 不删除 Host 官方服务、订阅、通用 Provider、第三方/MCP 授权；不能声称所有官方后台请求已停止。RuoYi 重启会话恢复、服务端校验、多窗口状态同步尚未完成。

## 检查与限制
定向 renderer-services tsc 通过，但不覆盖整个 UI。完整 UI/全量 typecheck 被既有 credentialService 声明缺失等问题阻塞；全量 lint 有既有 Web 分享页 JSX 错误；架构检查与基线相同，ruoyi-auth 两份服务源文件未受管。候选 E2E 类型新增错误已修复，仅余既有 fixture 的 credentialService 问题。没有运行应用或真实认证。详情以 progress 最新记录为准。

## 目标与边界
继续 Phase 6 桌面身份剥离；RuoYi 登录必须保留。后端由用户协调其他人开发，本助手不改后端。网关契约留待后续：专用当前用户接口按登录身份返回 available:true/gatewayBaseUrl/apiKey；未绑定 code:200、available:false、reason:NOT_BOUND，不含 Key。桌面直连 CPAMC 网关，不增加 RuoYi 模型代理。

使用 Planning With Files，先解析绑定，再读本目录 task_plan.md、progress.md、findings.md、next-session-prompt.md。不新建主计划、不全仓扫描、不读凭据、不回滚其他改动、不提交。
项目及 PWF_PLAN_ROOT：`C:\Users\24531\Desktop\Aias\ZCode`
PLAN_ID：`2026-12-19-ruoyi-desktop-login-implementation`
