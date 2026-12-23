# Task Plan: RuoYi desktop login implementation and ZCode identity decoupling

## Goal
桌面端以 RuoYi 为唯一账号身份；登录后下发当前用户绑定的模型网关地址和 API Key，复用 ZCode Provider Runtime 自动配置并调用模型，逐步移除 ZCode OAuth、订阅和账号权益依赖。

契约方向（首版）：桌面端直接调用 CPAMC 已绑定 Key 的推理网关，不增加 RuoYi 模型代理。RuoYi 待开发当前用户配置接口，建议 `GET /relay/key/my-gateway-config`，仅依据当前已认证身份查绑定，不接收 userId/Key ID，不要求 `system:key:edit`。按用户决定，内网首版接口可直接明文返回当前用户绑定的完整模型 Key 及服务端配置的 gatewayBaseUrl；暂不设计额外密钥交付安全机制，也暂不处理禁用/解绑/轮换后的客户端撤销与清理。不得返回管理 Token、上游凭据或其他用户配置。现有 bind/batch-bind/list 保持独立管理用途，不复用为用户配置接口。

首版契约已确认：专属当前用户接口仅依据 RuoYi 当前登录身份返回本人配置，不接收 `userId`，并与管理接口分离。已绑定时 `data` 至少包含 `available: true`、服务端配置的 `gatewayBaseUrl` 和明文字段 `apiKey`；未绑定时返回 `{"code":200,"msg":"操作成功","data":{"available":false,"reason":"NOT_BOUND"}}`，不返回 Key。按用户决定，仅内网首版，禁用/解绑/轮换客户端清理暂不考虑。此契约确认不是后端实现授权。

## Next Step
用户刚重跑 `pnpm dev:desktop` 并报告窗口未打开，编译错误指向 `cold-event-merge.ts:777` 的未定义 `durableTurnIds`；本轮已修复并通过 CLI 包 typecheck 与冷合并测试，但没有重跑 Electron。下一步请用户确认当前源码下 `pnpm dev:desktop` 是否成功启动；之后再做真实同账号重登验收：会话改选仍可用模型 B、不发送消息、退出重登并打开同一会话，确认保留 B；另验 B 真下架仍提示重选。

## Current Phase
Phase 8（会话模型恢复已修复，待桌面实测）；Phase 6 的账号依赖剥离仍按原阶段跟踪。

## Phases

### Phase 1: Requirements & Discovery
- [x] 阅读 RuoYi 登录与认证对接文档
- [x] 确认仅桌面端，RuoYi 用户绑定网关 Key，不需要 ZCode 订阅/账号权益
- [x] 确认小步推进、每步记录结果
- **Status:** complete

### Phase 2: Existing RuoYi login groundwork
- [x] 已有 RuoYi login/logout/hasSession 服务、Host 注册、加密 token 存储和登录表单
- [x] RuoYi token 与 OAuth、模型 API Key 命名空间分离
- [x] 已记录 browser-safe 服务导出修复与输入框高度修复
- [x] 修正开发默认值和本机覆盖中 8082/8080 地址不匹配（无凭据请求已核实）
- [ ] 完整重启 Main/Host 后由用户真实账号复测登录
- [ ] 复核白屏修复后的实际 renderer 启动情况和输入框视觉效果
- [ ] 执行新增认证单测（此前 Vitest 配置阻塞）
- [ ] 获得有效类型检查结果（此前跨包 dist 声明缺失）
- **Status:** in_progress

Phase 2 保留登录复测、renderer 视觉复核、认证测试和有效类型检查等未完成欠账；本轮不启动应用。

### Phase 3: Verify RuoYi gateway contract
- [x] 核查 `/relay/key/list` 控制器、实体、mapper 和用户可见范围
- [x] 确认列表只返回元数据，没有明文 Key、网关 URL、协议或模型字段
- [x] 追踪 Key 创建：RuoYi 生成并保存，再写入 CPAMC 管理面
- [x] 发现已有 DEH 集成设计草案，明确其地址与 Key 安全下发仍待确认
- [x] 确认实际推理服务根地址及公布的接口路径：用户提供 `http://192.168.110.43:8090/` 返回 `CLI Proxy API Server`，列出 `POST /v1/chat/completions`、`POST /v1/completions`、`GET /v1/models`；此为用户提供的部署事实，未由本轮网络调用独立验证。
- [x] 确认用户说明 RuoYi 后台会向每个绑定用户下发 Key；实际用户配置下发接口尚不存在，后台待开发
- [x] 对齐接口契约草案：管理接口与当前用户配置接口分开；配置读取仅依认证身份，不接受 userId/Key ID，不要求管理权限；状态明确；网关地址来自服务端配置
- [x] 对齐凭据决策：内网首版由 RuoYi 用户接口明文返回本人完整模型 Key；客户端直连推理网关，不建设模型代理
- [x] 确认最小响应契约：接口按当前 RuoYi 登录身份查询本人配置，不接收 `userId`，与管理接口分离；已绑定返回 `available:true`、`gatewayBaseUrl`、明文字段 `apiKey`；未绑定返回标准 Ajax 业务状态 `available:false`、`reason:"NOT_BOUND"`，不返回 Key
- [x] 确认首版范围：内网使用；禁用/解绑/轮换后的客户端清理暂不考虑
- [ ] 等待用户单独授权后端实现
- [ ] 明确首版地址粒度与多绑定记录策略
- **Status:** in_progress

Phase 3 的最小契约现已由用户确认，管理接口继续独立，桌面直连网关、不建设代理。当前只等待用户明确是否授权实现后端接口；此前 Phase 2 登录/renderer/测试/typecheck 验证欠账仍未完成。

### Phase 4: Define RuoYi desktop session lifecycle
- [ ] 定义独立的 RuoYi session/identity 状态，不伪造 ZCode OAuth UserInfo
- [ ] 实现启动恢复、当前用户校验、HTTP/body 401 处理与退出
- [ ] 区分网络失败、会话失效、无网关分配、配置不可用
- [ ] 明确登出/换号/撤销权限与暂时离线的不同策略
- [ ] 验证并发登录/退出及旧请求不得写回新用户会话
- **Status:** pending

### Phase 5: Sync gateway config into ZCode Provider Runtime
- [ ] 按确认契约映射 provider/base URL/API 协议/模型，不猜测字段
- [ ] 在 Host 加密保存模型 Key；不把凭据放进 UI store、日志或普通配置
- [ ] 标记 RuoYi 配置归属（账号/环境/配置版本），不覆盖手工 provider
- [ ] 配置与凭据更新具备事务式提交/失败回滚和重复同步幂等性
- [ ] 网络失败可保留同账号上次有效配置；明确撤销/解绑和换号不得沿用旧账号 Key
- [ ] 刷新 Runtime/模型选择，并验证实际模型请求
- **Status:** pending

### Phase 6: Replace ZCode OAuth identity dependencies
- [ ] 盘点并分类官方 ZCode App OAuth/JWT、通用第三方 OAuth、Provider API Key、本地 workspace/session/credential、订阅/购买/权益功能
- [x] 更新登录/启动 spec 并完成首个源码切片：Desktop Root 不恢复/轮询/消费官方 OAuth 登录，Welcome 独立 RuoYi 表单，Provider 守卫不要求官方 user/domain，侧栏使用独立 RuoYi 成功投影；不构造 OAuth UserInfo
- [x] 修复 RuoYi 登录成功不跳转：仅在默认 workspace 初始化失败时重置独立状态，成功路径不重新打开登录页；隔离桌面远控 OAuth 投影和 Web RuoYi 旧路径
- [ ] 清理桌面官方账号 UI：Rewards、升级/购买入口、官方套餐重连/解绑按钮、官方账户弹窗及 OAuth 专属设置入口；保留通用 Provider/API Key/自定义端点和 RuoYi 登录
- [ ] 运行候选 E2E 验证进入已有/默认工作区、OAuth 信号隔离、RuoYi 退出；本轮未获启动应用授权，未运行
- [ ] 实现独立 RuoYi 服务端校验与重启恢复；当前 ruoyiLoginCompleted 仅本窗口本轮登录结果，不以 hasSession 冒充已验证
- [ ] 保留独立第三方/MCP 授权、本地 credential、workspace/session；不因 UI 清理整包删除 IOAuth/订阅 wiring
- [ ] 单独分类 usage/quota、MCP entitlement、Off-peak/dynamic workflow、远控身份通知；逐项替换、隐藏/禁用或保留，不整包删除 CodingPlan service
- [x] 桌面 Settings 禁用个人 entitlement/企业 static-pricing 查询；desktop-local 与 desktop-attached-remote 的三项配置入口改为本地策略（Off-peak 关闭、dynamic workflow 按需并保留用户选择、request verification 空配置），服务级零 transport/credential 调用验证通过
- [x] 桌面 ProviderConfigRuntime 仅装配 bundled/Personal 配置，切断 EndpointScoped/Remote synchronizer；两类桌面启动/force refresh 零 endpoint/transport 调用和 Personal provider 创建验证通过
- [ ] 最后再清理已无消费者的官方 OAuth adapter、购买回调和服务注册
- **Status:** in_progress

### Phase 7: Remove ZCode account ecosystem and verify
- [ ] 新链路稳定后移除桌面 OAuth 登录/回调与不需要的订阅、购买、Rewards 等官方生态路径
- [ ] 搜索确认依赖后再删服务注册/旧凭据迁移，不删除通用 MCP/第三方 OAuth 等无关能力
- [ ] 凭据清理范围明确，不清用户手工配置或本地工作数据
- [ ] 验证重启、离线、401、无分配、Key 更新/解绑、换号隔离、模型调用
- [ ] 检查后台不再调用被移除的官方账号服务；记录检查证据和剩余问题
- **Status:** pending

### Phase 8: Verify model recovery after RuoYi re-login
- [x] 复现并修复 V4 冷恢复丢弃最后一次选模事件；CLI 专项回归通过。
- [ ] 真实同账号退出并重新登录后恢复原会话；同时验证模型实际下架仍提示重选。
- **Status:** in_progress

## Decisions Made
- RuoYi 是唯一账号身份，不适配成 ZCode OAuth，不写 `zcodejwttoken`。
- RuoYi 登录 token、用户模型 Key、CPAMC management-key 是三种不同凭据；管理凭据绝不下发客户端。
- 保留 ZCode 通用模型/工作区能力；先替换身份依赖，后删除官方生态。
- `/relay/key/list` 维持管理列表的脱敏边界；不要直接移除实体 `@JsonIgnore` 来实现客户端取 Key。
- 已有 DEH 草案仅作参考，不照搬其 DSH 配置格式、接口名或未确认部署地址。
- 每次只完成一个可验证小步骤；更新这一个目录，不创建并行主计划。

## Errors Encountered
- 历史 services/UI typecheck：TS6305，跨包 dist 声明缺失；未获得通过结果。
- 历史 Vitest：配置解析为不存在的 `packages/services/packages/zcode-cua/vitest.config.ts`，测试未发现/执行。
- 历史 renderer：`process is not defined`，Host-only service logger 被 renderer 导入；已移除公共 Host 工厂导出，运行复核待做。
- 上次整理误将新计划插入旧计划前，造成双 Goal/Next Step 与重复阶段（共 19 个）；本次收敛为 7 个唯一阶段。旧验证结果与关键历史保留于 progress.md，旧完整独立计划仅为参考而非主记录。

## Notes
- 唯一任务 ID：`2026-12-19-ruoyi-desktop-login-implementation`。
- 主项目：`C:\Users\24531\Desktop\Aias\ZCode`；关联后端：`C:\Users\24531\Desktop\Aias\RuoYi-Vue`。
- 每次先解析任务绑定，再读 task_plan.md、progress.md、findings.md；下次提示词见 next-session-prompt.md。
- 检查器通过只表示格式有效，不代表测试/功能完成或人工批准。
