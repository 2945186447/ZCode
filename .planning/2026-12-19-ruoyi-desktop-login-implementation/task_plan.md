# Task Plan: RuoYi desktop login implementation and ZCode identity decoupling

## Goal
桌面端以 RuoYi 为唯一账号身份；登录后下发当前用户绑定的模型网关地址和 API Key，复用 ZCode Provider Runtime 自动配置并调用模型，逐步移除 ZCode OAuth、订阅和账号权益依赖。

## Next Step
请用户提供实际推理网关的部署事实（推理 base URL、实际支持的 API 协议及模型清单来源），并说明当前用户绑定配置/凭据由哪个已部署接口提供；只需非敏感部署信息，不发送密码、token 或 API Key。未获确认前不猜测地址、不探测网络、不调用服务，也不把草案当作接口。

## Current Phase
Phase 3（只读核实 RuoYi 网关契约；等待部署事实）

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
- [ ] 确认实际推理网关 URL、协议以及模型清单来源
- [ ] 确认是否已有当前用户配置/凭据接口；否则提出最小后端契约供确认
- [ ] 明确网关地址是部署级还是用户级，确认首版单用户单 Key 的产品约束
- **Status:** in_progress

Phase 3 本轮按用户指示恢复为唯一当前调查阶段；源码/文档核查已完成，但部署级 URL、协议与模型来源仍待用户提供，因此不得标记 complete。Phase 2 的登录复测、renderer 视觉复核、认证测试和有效类型检查继续保留为未完成欠账，不主动启动应用。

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
- [ ] 逐项列出 user/OAuth/订阅消费者并分类：替换、保留本地、禁用、移除
- [ ] 替换启动 OAuth 恢复、登录完成、侧栏、设置、快捷命令中的旧账号逻辑
- [ ] 使用 RuoYi 身份或 provider 可用性等正确条件，而不是统一伪造 user
- [ ] 语音、远控、插件商店等依赖官方后端的能力先核实/禁用，不靠放开前端门禁冒充可用
- [ ] 保留本地工作区、会话、通用 Provider Runtime、手工配置
- [ ] 验证无登录循环、无错误已登录状态、无后台旧账号恢复
- **Status:** pending

### Phase 7: Remove ZCode account ecosystem and verify
- [ ] 新链路稳定后移除桌面 OAuth 登录/回调与不需要的订阅、购买、Rewards 等官方生态路径
- [ ] 搜索确认依赖后再删服务注册/旧凭据迁移，不删除通用 MCP/第三方 OAuth 等无关能力
- [ ] 凭据清理范围明确，不清用户手工配置或本地工作数据
- [ ] 验证重启、离线、401、无分配、Key 更新/解绑、换号隔离、模型调用
- [ ] 检查后台不再调用被移除的官方账号服务；记录检查证据和剩余问题
- **Status:** pending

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
