## 2026-12-19 RuoYi gateway config 动态拉取第一切片
- 读取 RuoYi `docs/current-user-gateway-api.md`，确认 `GET /relay/key/my-gateway-config` 响应为 Ajax envelope：顶层 `code/msg`，配置在 `data`；成功 data 含 `available/gatewayBaseUrl/apiKey/providerCode/providerName/apiType/models[]`，不可用含 `available:false/reason`。
- 新增 `packages/services/src/ruoyi-auth/ruoyiGatewayConfigService.ts`：复用 Host network transport 和 credential service；使用 `Bearer ruoyi:access_token` 请求；严格校验 response；成功只将完整 `apiKey` 写入加密 credential key `ruoyi:gateway:api_key`，返回不含 Key 的配置快照；未绑定/禁用/不可用删除旧 Key；baseUrl 末尾斜杠归一化。
- 扩展 `IRuoyiAuthService.refreshGatewayConfig()` 并在 `node.ts` 创建/注入 gateway config service。当前只是 Host 服务入口与行为切片，尚未把快照映射进 Provider Registry，也尚未注入模型执行请求。
- 合成行为验证 `verify-ruoyi-gateway-config.ts` 通过：成功响应解析、网关地址归一化、模型列表保留、Key 只写 credential store、不可用清理和 clear 均通过。真实 RuoYi/网关未调用。
- 定向 Oxfmt、Oxlint、renderer-services tsc、diff check 通过；Oxlint 0 errors，4 个既有 unused warnings。未启动 Electron，未做真实登录/模型请求。
- 下一步实现独立 `ruoyi-gateway` Provider access/credential-ref 与 Registry/模型执行期 Host Key 注入；不可把 Key 写入 Personal Provider JSON 或 renderer。


- RuoYi 登录 token 已持久化：登录成功后由 Host `credentialService.save("ruoyi:access_token", token)` 加密保存；启动恢复 `restoreSession()` 读取该 token 并请求 `/getInfo` 校验。明确 401/body code=401 会删除 token 并变为 anonymous；网络/临时不可用会保留 token，返回 unavailable 供 UI 重试。
- 登出会请求 `/logout`（若 token 存在），最后删除 `ruoyi:access_token`。`hasSession()` 只代表本地 token 存在，不代表服务端有效；当前 Root 启动恢复才做服务端校验。
- RuoYi 个人资料目前没有单独持久化。`/getInfo` 返回的 `user.nickName` 回退 `user.userName` 形成 displayName，由登录/恢复结果返回给 renderer，再存入窗口内 Zustand `ruoyiDisplayName`；该状态不持久化、不写普通设置、不写 OAuth user，退出清空。下次重启重新从 `/getInfo` 读取。
- 用户名/密码不会保存；仅 token 进入加密 credential store。RuoYi token 与旧 OAuth token、模型 API Key 命名空间分离。
- 因此回答：token 持久化且有启动恢复；个人信息是服务端恢复时重新读取的窗口缓存，不是本地持久化副本。换号、登出和服务端 401 的清理边界已实现；多窗口同步、网关 Key 自动同步尚未完成。


## 2026-12-19 Host OAuth 失败观察器分类
- `node.ts` 的共享 NodeApiClient 装配目前无 authority 条件；两个回调只由 `nodeApiClient.ts` 调用，且默认跳过 OAuth 自身标为 `caller-handled` 的请求。
- `resolveAssociatedOAuthCredentialRequest` 仅接受 BigModel business URL 且 Authorization 精确匹配关联 OAuth material 的 token；返回的 refresh closure 带 provider/userId/sessionRevision 约束，避免刷新错会话。
- `isCurrentOAuthCredentialRequest` 仅识别当前 `zcodejwttoken` Bearer，或当前 active provider 的业务 OAuth token/业务 URL；OAuthService 在串行会话队列里再次核验后才清理凭据并发出过期广播。
- 因此普通 Provider API Key 与 RuoYi token 不会满足这两类旧 OAuth 凭据匹配条件；但桌面 Host 仍可能处理残存 OAuth 凭据发出的请求。建议下一切片按 desktop authority 不注册观察器，不改共享网络请求逻辑、不删除 OAuth 服务，分别验证桌面无回调与 standalone/Web 保持现状。
- 搜索 `node.ts` 未见第二个 NodeApiClient 装配点；这只是 services 源码范围内核查，不代表所有其它官方账号服务的网络请求已停止。

- 套餐目录、Start/领取预览和优惠采用空结果；旧领取及交易请求在两种桌面 authority 下不访问 transport 或凭据。ModelProviderSection 的两类团队预取也已关闭。
- Main 的 forceUpdateGuard 独立于订阅服务。保留 Main 版本检查、自动更新和订阅兼容方法；本轮未验证真实更新流程。

## RuoYi 用户昵称接入
- 当前用户资料来源为 RuoYi `/getInfo` 顶层 `user.nickName`，为空回退 `user.userName`；无头像时侧栏仍使用现有头像 fallback。
- Host `checkSession` 复用首登验证及启动恢复。首次资料查询临时失败时保留输入 username 并继续；明确 HTTP/body 401 拒绝登录/恢复。Authorization 使用 Bearer。
- 展示名只存在窗口 Store，不持久化到普通设置、不写 OAuth user，退出清空；启动恢复重新从服务端资料读取。
- 定点桌面 renderer-services tsc 通过，目标 lint 无 errors，测试受 Vitest 项目路径错误阻塞。未启动应用或调用真实账号。

## 2026-12-19 官方 Account Provider source 已隔离
- 两类桌面 Host 使用 EmptyAccountProviderConfigSource，无官方账号 resolver/settings invalidation/error listener；Registry/Agent/logout/provisioning 共用本地源。空源新增 refresh，每次按当前 config revision 返回 fail-closed overlay。
- ProviderRuntime 对空账号源跳过恢复 listener，结束先前为账号 revision 对齐创建的周期检查链。Personal Config 仍按既有 repository 监听更新。
- 本轮通过合成完整 Runtime 启动、Settings refresh 与 Personal 创建验证。实际模型、真实 bundled 官方账号状态及完整 createLocalServices 尚未运行验收。

## 官方搜图剥离
- 官方 image-search 插件 MCP 使用 zcode_official/jwt_token。已删除内置定义与默认启用 ID；resolveZCodePlugins 按完整官方 ID 过滤历史发现结果，overview 同步过滤历史安装及市场条目。
- Bootstrap 类型检查通过，目标 lint 无错误（CLI 原有行数/unused 警告）；回归用例首次准备阶段 5 秒超时，放宽本次测试命令超时后通过（exit 0）。已运行会话需要重新加载工具才能反映源码变更。

## 2026-12-19 桌面 Built-in release 刷新剥离
- ProviderConfigRuntime 在 desktop-local/desktop-attached-remote 下忽略 zcodeBuiltinEnvironment、zcodeBuiltinRemote 和 ActiveFilePath，使用 bundled 基线；node.ts 传入既有 authority。保留 Personal repository、legacy importer、Registry 和 model selection。
- 两类桌面启动与 force refresh 的源码工厂验证通过，endpoint resolver 和 fetchRelease 调用为零，refresh 返回 skipped，Personal provider 创建并可回读；standalone remote refresh 仍执行。
- ProviderRuntime 仍注册 account recovery listener，因此本地检查计时器可能保留。此改动切断 release 下载，不能声称停止整个 account source 的后台活动；官方 account source 为后续独立清理项。
- 桌面此前下载的 endpoint Active/LKG 缓存继续保留于磁盘，当前桌面配置读取选用 bundled。仅远端 release 中出现的 Built-in 模型/模板可能不再提供，Personal 用户记录不删除。此为本轮按用户同意的 bundled/personal 方案实施的取舍。

## 本轮 RuoYi 启动恢复
- 原实现已持久化 token，但没有启动恢复调用。已新增 Host restoreSession，经 /getInfo 校验后恢复窗口投影；401 清 token，临时失败保留并提供重试。没有读取真实凭据。
- login/logout/restore 同 Host 串行，避免旧恢复清理新登录 token；跨窗口同步仍未接入。

## 2026-12-19 后续只读调查补充
- 订阅 service/provider 构造函数本身只保存依赖，没有自动网络请求；整个服务集合装配另有后台启动入口。
- node.ts 的 OffPeakTaskService 注册 IIFE 会调用 startSync；session/offPeakTaskService.ts 的同步循环可能处理历史票据、待核销或非终态任务。因此三项配置入口本地化后，仍需定向处理桌面 Off-peak 同步启动与历史任务生命周期，不能将 enabled:false 当作已停止同步的证据。
- node.ts 创建 Provider Runtime 时装配 zcodeBuiltinEnvironment/zcodeBuiltinRemote，随后主动 start；provider-node/src/provider-config-runtime.ts 启动后台 release 刷新与周期检查。后续需核实桌面官方配置源剥离方式及 bundled/personal 配置兼容性。
- UI offPeakTaskStore.initialize 除读取配置外还并发读取任务列表，并可能继续检查套餐/额度。需复核 useOffPeakEligibility 的两个 effects 及 AutomationsSection 的挂载准入。
- 上述结论来自只读源码调查，尚未修改这些后台入口，也未做运行时流量验证。

## 2026-12-19 桌面订阅请求隔离已实施
- SettingsPage 的两项个人权益、两项企业套餐 hook 均显式要求非桌面且当前为 usage 页面；历史个人/Team Provider 配置无法启用桌面查询。
- node.ts 将既有 serviceAuthorityMode 传入订阅服务。服务在 desktop-local/desktop-attached-remote 下将三项配置统一转为本地响应，覆盖 Renderer RPC 和 Agent 内部两类消费者。
- 本轮选择的本地策略为 Off-peak 关闭/空候选、动态工作流默认 onDemand（source=default），沿用合法环境覆盖和用户选择、request verification 空配置。既有 Agent 对需要验证的官方账号访问会将空配置判为不可用。其他 authority 保持既有远端路径。
- 实际执行临时 tsx 脚本导入源码工厂，验证两种桌面 authority 三项配置、forceRefresh、环境覆盖、动态变化的用户设置均通过，transport/credential 调用均为零；standalone/缺省 authority 仍进入官方配置路径。临时脚本保存在当前 agent store。
- 订阅服务其他方法仍有官方请求能力，后续需清理静态产品/Start/manual-claim、billing discount/force update 等消费者，尚不能把局部验证推及全应用。

## 2026-12-19 本次恢复的定向复核
- 当前选择任务为 `2026-12-19-ruoyi-desktop-login-implementation`，原生格式验证通过（7 phases）。当前推进 Phase 6。
- `SettingsPage.tsx` 的 `showUsageCodingPlanTab` 和 `visibleUsageActiveTab` 已限制桌面显示本地 App Usage，但两个 `useEnterpriseCodingPlanProducts` 的 enabled 仅检查 provider settings 加载完成及历史 Team provider fingerprint，没有桌面/当前 usage 页面限制。对应 hook 在 enabled 时可调用 `getStaticTeamProducts` 和 `getEnterprisePricing`，因此历史官方 Team provider 配置仍可能在桌面打开 Settings 时触发官方套餐请求。
- 两个 `useUsageEntitlement` 的调用条件含 usage 页面与个人 provider fingerprint，没有显式桌面禁用。hook 另有 authScope 门禁，实际是否请求取决于官方账号投影等状态，需一并隔离并验证。
- `packages/services/src/node.ts` 仍消费订阅服务的 `getOffPeakClientConfig`、`getRequestVerificationConfig`、`getDynamicWorkflowClientConfig`。删除整个订阅服务前须明确这些运行配置的迁移或默认行为。
- 本次为恢复计划和只读源码复核，尚未修改业务代码，尚未进行运行时请求验证。

## Requirements
- 当前目标：仅桌面端，RuoYi 唯一账号；登录后自动取得当前用户绑定的网关配置与模型 Key，接入 ZCode Provider Runtime。
- 不需要 ZCode OAuth 账号、订阅/购买/官方权益；不把 RuoYi 伪装成 ZCode 用户。
- 保留通用模型引擎、本地工作区/历史和用户手工 provider。
- 逐步推进，优先完成网关契约调查；暂不改业务代码、不启动应用、不请求真实凭据。
- 历史“只保存 token、停留登录页、保留隐藏旧入口”是第一版实现范围，不是最终架构要求。

## Confirmed ZCode implementation
- 2026-12-19 登录连接修复：`desktopRuntimeEnv.ts` 的开发默认地址和根目录 `.env.development.local` 的显式覆盖均由 localhost:8082 改为 localhost:8080；后者被 Git 忽略。仍保留环境覆盖和打包态不默认 localhost 的边界。需完整重启 Main/Host，尚未真实账号复测。
- 本轮运行证据：Java 进程监听 8080，8082 无监听；无凭据 `GET http://localhost:8080/` 返回 HTTP 200 / RuoYi 欢迎信息；8082 同路径 ECONNREFUSED；8080 `/getInfo` 无 token 返回 HTTP 200、业务 code=401、无 user。证明端口地址不匹配和认证路由可达，不证明登录成功。
- `packages/services/src/ruoyi-auth/ruoyiAuth.ts`：login/logout/hasSession 合约。
- `packages/services/src/ruoyi-auth/ruoyiAuthService.ts`：`POST /login`，请求包含 username/password 与空 code/uuid；校验 code=200 和 token 后经 credentialService 保存 `ruoyi:access_token`。
- logout 使用裸 Authorization token 调用 `/logout` 并删除本地 token；hasSession 仅检查本地 token 存在，不代表服务端有效。
- 当前尚无 RuoYi 用户资料恢复、有效会话校验、网关配置下载/同步；登录 UI 成功后只清空密码并提示 token 已保存，不完成工作台登录。
- `packages/ui/src/WelcomeScreen.tsx`：loginMode 默认 ruoyi；原 OAuth/API Key 代码保留，观察时切换入口已被注释。重新接续时以当前代码为准。
- `packages/desktop/src/main/desktopRuntimeEnv.ts`：开发默认 RuoYi 地址已修正为 localhost:8080；生产不能默认为 localhost。
- `packages/services/src/index.ts`：browser-safe 导出保留认证 descriptor/type，不导出 Host-only createRuoyiAuthService；Host 在 node.ts 直接导入实现。
- 已有 `ruoyiAuthService.test.ts` 三项测试，但历史 Vitest 配置错误阻止执行。

## Confirmed RuoYi authentication contract
来源：后端 `docs/login-api.md`、`docs/auth-integration.md`。文档含账号示例和 token 示例；禁止将其复制进计划或当成调用授权。
- `POST /login`，JSON username/password/code/uuid；响应顶层 code/msg/token。
- RuoYi 业务请求 `Authorization: <token>`，不是 Bearer。
- 会话在 Redis，文档约定 7 天、活跃请求自动延长；token 无可用于本地到期判断的 exp，HTTP 401 或 body code=401 表示失效。
- `POST /logout` 撤销会话；`GET /getInfo` 提供当前用户信息。尚未完整确认 getInfo 的具体响应 schema。
- 实际模型推理请求使用的鉴权协议需另行核实，不沿用 RuoYi 裸 token 约定。

## Confirmed relay backend source
路径相对 `C:\Users\24531\Desktop\Aias\RuoYi-Vue`：
- `ruoyi-relay/src/main/java/com/ruoyi/relay/controller/RelayApiKeyController.java`
  - GET /relay/key/list 返回 TableDataInfo：rows/total/code/msg；pageNum/pageSize，pageSize 上限100。
  - 权限 system:key:list；这是管理列表，不是客户端配置接口。
  - create/bind/batch-bind/delete 是管理操作，非普通客户端启动流程。
- `ruoyi-relay/src/main/java/com/ruoyi/relay/domain/RelayApiKey.java`
  - apiKey 标注 @JsonIgnore；status: 0 active、1 disabled、2 pending。
- `ruoyi-relay/src/main/resources/mapper/relay/RelayApiKeyMapper.xml`
  - 列表返回 id/userId/keyName/keyPrefix/status/createBy/createTime/remark，不查询 api_key。
  - selectById 才查询 api_key。列表没有 gateway IP/baseUrl/protocol/models。
- `ruoyi-relay/src/main/java/com/ruoyi/relay/service/RelayApiKeyService.java`
  - system:key:edit 管理用户可看全部或按 userId 筛选；其他用户只查询自己的记录。
  - 创建随机 sk-… Key，本地 PENDING → CPAMC addApiKey → ACTIVE；数据库持有模型 Key 明文，本次未查看数据库或取得实际 Key。
  - 代码约束单用户最多绑定一个 Key；绑定/解绑只调整本地 user_id。删除调用 CPAMC removeApiKey。
  - 绑定关系不是网关每次请求的权限校验证据：不能假定解绑或 RuoYi 退出就撤销了已下发模型 Key。
- `ruoyi-relay/src/main/java/com/ruoyi/relay/service/CpaMcClient.java`
  - 调用 CPAMC 管理路径 `/config/access/api-keys` 读改写 Key 列表；以 management-key 进行管理面 Bearer 鉴权。
- `ruoyi-relay/src/main/java/com/ruoyi/relay/config/CpaMcProperties.java`
  - cpamc.api-base、management-key、timeoutSeconds；api-base 属管理面，不能推导推理面地址。

## Existing related design (not implementation)
- 后端 `docs/deh-integration-design.md`，2026-12-17，明确标为“设计稿，待确认”。
- 提议 GET /deh/config，登录 token 派生 userId，查询 active 绑定 Key，再从推理面 /v1/models 取模型。
- 提议配置与凭据引用分开、仅覆盖托管 provider、启动拉取加手动刷新。
- 推理地址、凭据安全交付和刷新细节仍是待确认项；文档内默认假设不是已验证事实。
- 本次未找到/验证 /deh/config 的已实现接口，也未请求推理服务。下一步可查是否已有实现，但不要直接把 DEH/DSH provider 格式用于 ZCode。

## Phase 3 scoped source verification — 2026-12-19
- 仅核查后端 `ruoyi-relay/src/main/java` 与 `ruoyi-admin/src/main/java/com/ruoyi/web/controller`，并复读 DEH 草案，不代表实际部署全貌。
- `RelayApiKeyController.java:28-94` 只有管理路由 list/create/bind/batch-bind/delete，未发现 `/deh/config` 或当前用户取 Key/配置接口；`CpaMcProperties.java:12-22` 无推理面地址/协议字段，`CpaMcClient.java:35-85` 仍仅管理路径读改写。
- `SysLoginController.java:72-93` 的 `/getInfo` 顶层为 user/roles/permissions/pwdChrtype/isDefaultModifyPwd/isPasswordExpired（外加 AjaxResult code/msg）；`SysProfileController.java:35-55` 为当前用户资料与 roleGroup/postGroup，均非网关配置接口。
- `SysConfigController.java:72-75` 的 `/system/config/configKey/{configKey}` 是通用参数按键查询，不按绑定 userId 组装网关或交付凭据。未请求接口或读取任何实际参数值。
- 推理 URL、客户端鉴权/协议与模型来源无法由上述代码确认；DEH 草案的默认假设不升级为事实。用户中途优先要求修登录连接，最小后端契约仍待后续确认。

- 当前用户配置：核查 `ruoyi-relay` Java controllers 仅发现 `/relay/key/list`、`/create`、`/{id}/bind`、`/batch-bind`、`/{id}` 管理操作；`SysLoginController.getInfo` 返回 user/roles/permissions 等认证用户信息，`SysProfileController` 返回个人资料；均未组装网关配置或交付 Key。`SysConfigController /system/config/configKey/{configKey}` 是通用参数读取，不是按绑定用户取得凭据的专用契约；本轮没有调用该接口或读取配置值。
- 推理协议/模型：relay Java 源码未发现 `/deh/config`、`/v1/models` 或推理调用实现。DEH 草案将模型列表写作从推理面 `/v1/models` 获取、OpenAI 兼容 Bearer key，但明确部署地址与凭据交付待确认；这些是草案提案，不是已验证事实。
- 因而本轮没有确认实际推理 URL、实际协议、模型列表来源、用户级/部署级地址，也无法确认是否存在源码范围外已部署接口。需要用户提供不含凭据的部署资料；不得用 cpamc.api-base 推导推理地址，不得猜测、盲测网络或读取真实凭据。
- 最小契约建议（仅待用户确认，不代表实现）：RuoYi 已认证的当前用户配置读取接口只返回该用户有效 provider 的推理 base URL、协议标识、模型发现策略/模型列表来源及版本元数据；若客户端必须持有模型 Key，须另定专用、受当前 RuoYi 会话保护的安全交付通道，绝不复用管理列表或泄露 CPAMC management-key。由用户先确认部署实际情况，再决定接口与 key 是否需要下发。

## User-provided gateway deployment fact — 2026-12-19
- 用户提供实际推理服务根地址 `http://192.168.110.43:8090/`，并提供该地址返回的 JSON：message 为 `CLI Proxy API Server`，公布 `POST /v1/chat/completions`、`POST /v1/completions`、`GET /v1/models`。这是用户报告的部署事实，助手没有访问或独立验证该地址。
- 据此可记录公布的 OpenAI 风格端点路径；仍未独立确认完整协议兼容细节、模型列表实际内容/来源或鉴权要求。不要自行试请求。
- 用户说明 RuoYi 后台会向每个绑定用户下发对应 Key；这确认了产品/部署行为描述，但实际接口路由、响应 schema、Key 是否经 RuoYi API 明文下发以及对应源码实现仍未确认。源码定向调查未发现该用户配置/凭据路由。
- 唯一下一步：请用户提供该 RuoYi 接口的路由和非敏感响应字段（删去/遮蔽 Key、token 等），再确认安全交付方式与模型发现来源。不得索要或记录任何实际凭据。

- User confirms CPAMC already binds each user's Key to the inference gateway; desktop connects directly, no RuoYi model proxy.
- Replace the superseded proxy proposal: RuoYi still needs a current-user config/Key endpoint, separate from admin bind/list routes. It authenticates the current RuoYi identity, accepts no userId/Key ID, and requires no admin permission.
- Direct connection requires the full Key. Contract direction: deliver it only across Host IPC to Desktop Host credential service; never expose it to renderer/UI store, logs, or ordinary config. Gateway URL comes from server config. Define unbound/disabled states and cleanup on unbind/rotation.
- No backend implementation authorized yet. Do not probe gateway or read secrets.


- User-confirmed minimal contract (not implementation authorization): dedicated current-user endpoint, current authenticated identity only, no `userId`, separate from admin APIs.
- Bound response `data` includes `available: true`, `gatewayBaseUrl` from server config, and full plaintext Key field named `apiKey`.
- Not-bound is normal Ajax success and returns no Key: `{"code":200,"msg":"操作成功","data":{"available":false,"reason":"NOT_BOUND"}}`.
- User explicitly says this turn only confirms contract; backend implementation requires separate authorization.
- Unique next step: ask whether backend implementation is authorized. No backend edits before that decision.




- User confirms the current RuoYi Key-delivery endpoint is pending backend development. Treat the following as an agreed contract direction, not an existing route/implementation.
- Separate management operations from the desktop's current-user config and model proxy APIs. Existing `PUT /relay/key/{id}/bind` and `POST /relay/key/batch-bind` require `system:key:edit`; `GET /relay/key/list` exposes only metadata. None may be repurposed for desktop credential retrieval.
- Proposed config route: `GET /relay/key/my-gateway-config`. Derive identity only from the authenticated RuoYi session; do not accept `userId` or Key ID and do not require admin key-management privilege. Return Ajax `code/msg/data` with non-sensitive fields such as `available`, server-configured `gatewayBaseUrl`, `keyPrefix`, optional display/status metadata, and explicit `reason` such as `NOT_BOUND` or `KEY_DISABLED`. Never return full API Key, management token, upstream credentials, or another user's config.
- User accepts the security direction that browser receives only non-sensitive config and does not hold the complete model Key. A server-side model proxy must inject the user's bound Key. This proxy is not currently implemented; supported operations and streaming behavior remain undecided.
- Gateway base URL is server-side fixed configuration for the initial deployment. User-provided gateway root is `http://192.168.110.43:8090/`; published paths are `POST /v1/chat/completions`, `POST /v1/completions`, `GET /v1/models`. This deployment information was supplied by the user, not independently probed.
- Outstanding contract decision: which of those model endpoints the RuoYi proxy must support in v1, and whether streaming is required. Also clarify how `/v1/models` is obtained without exposing the user's key to the browser.

## ZCode dependency audit starting points
- `packages/ui/src/root/useRootOAuthEffects.ts`：恢复 OAuth、轮询、deep link 回调、官方 JWT 失效提示。
- `packages/ui/src/Root.tsx`、`store/index.ts`、`WelcomeScreen.tsx`、`App.tsx`、`WorkspaceSidebarFooter.tsx`：user、会话序号、登录/退出/显示逻辑。
- `packages/ui/src/root/useProviderAvailabilityLoginEntryGuard.ts`：provider 与旧 user 登录提示门禁。
- `packages/ui/src/settings/ModelProviderSection.tsx`：Provider 配置与 Coding Plan/购买逻辑耦合，不能整块删除。
- voice-input、web-remote-control、Rewards、MarketingTouch、PluginStore、onboarding 等有 user 消费；仅作为待盘点线索，不表示都应删除或免登录。
- `packages/services/src/accessor.ts`、`node.ts`：OAuth、订阅等服务 wiring。
- `packages/services/src/model-provider/providerProvisioningSource.ts` / target.ts：既有跨 Host provisioning 与 OAuth allowlist 耦合，不能直接认为可用于 RuoYi Key 同步。
- Provider Runtime/正式配置 API/凭据仓库需下一阶段进一步确认具体写入入口，不直接写散落配置文件。

## Unresolved decisions / risks
- 推理网关 URL/协议/模型清单是否部署级统一，尚无已验证答案。
- 当前用户如何安全取得模型 Key，是否新增专用接口，尚未批准；不扩大管理列表敏感字段返回。
- 最终要考虑账号切换/解绑/禁用后的网关撤销：客户端清理不等于服务端撤销已发 Key。
- 离线短暂故障和明确 401/禁用不能混为“永远继续用旧 Key”；策略需确认，换号绝不能继承旧账号 Key。
- 网关返回 401 与 RuoYi 返回 401 分域处理，不能把模型 Key 错误直接当账号 token 失效。

## Latest project priority override — 2026-12-19
本项目当前先剥离 ZCode 官方认证机制及部分订阅行为，再继续 RuoYi 网关配置客户端接入。之前“RuoYi 服务端模型代理并注入 Key”方案已被用户纠正并废止；桌面端应直连 CPAMC 已配置的推理网关。近期确认为“服务端明文返回 Key”的接口契约仍然有效，但实际实现暂停，直到官方身份依赖处理到合适阶段。

### 认证与订阅依赖分类（有界源码审计）
- **可替换的 ZCode 官方 App 身份**：`packages/services/src/oauth/oauthService.ts` / `oauth.ts` 中的 Z.ai/BigModel App 登录、`zcodejwttoken`、缓存用户恢复、官方 profile/entitlement 和账号派生凭据；UI 消费入口包括 `packages/ui/src/root/useRootOAuthEffects.ts`、`Root.tsx`、`WelcomeScreen.tsx` 及 sidebar/login-entry 守卫。启动不得继续要求官方 OAuth `user`，也不得把 RuoYi 伪造成 OAuth UserInfo。
- **必须保留的第三方授权能力**：RuoYi 是目标身份，不能移除。现有 `IOAuthService` 主要承载 ZCode App 官方账号流程，未证明它是通用第三方 OAuth 服务；不得将其与 MCP/其他第三方授权混淆。后续按实际调用者保留独立第三方授权，逐项迁移官方账号消费者后再删实现，不凭 `oauth` 目录名整删。
- **必须保留的通用模型与本地能力**：`ICredentialService`、Provider Runtime、手动 API Key/自定义 Provider、workspace/session/project/agent/RPC 与本地用量统计均非订阅生态，不应删除。
- **必须拆分评估的订阅服务**：`ICodingPlanSubscriptionService` 同时承载购买/支付/产品/官方权益、配额等业务，也提供 Off-peak、dynamic workflow、request verification 等运行配置；禁止整包删除。把本地 `getAppUsageSnapshot` 与官方 entitlement/quota 分开。
- **依赖官方后端、需逐项决策的表面**：Rewards/Marketing Touch、购买和 payment callback、Coding Plan quota/TPS、官方 MCP quota、企业套餐、远控登录态通知。每项需选择替代、隐藏/禁用或保留，不移除本地 MCP/远控/session runtime。

### 建议的安全剥离顺序
1. 先更新登录/启动 spec 和验收场景，定义“RuoYi 身份可进入本地桌面，不合成 ZCode OAuth user”。
2. 第一小步只移除 Root 启动恢复、Welcome/sidebar/login-entry 对官方 `user` 的强制门禁；保留通用 OAuth/第三方 Provider/API Key，不删除 OAuth 服务或订阅实现。
3. 逐项迁移 `zcodejwttoken`、官方 OAuth adapters、账号派生 Provider 凭据、logout 清理与远控 auth-state 通知。
4. 对购买/支付、官方 quota、Rewards、MCP entitlement 和混合订阅服务逐项定替代或 fail-closed 行为；保留仍被本地功能使用的运行配置。
5. 下一切片只关闭 Desktop Settings 中的自动旧账号事实读取和套餐回调：保留 Web 路径及明确用户触发的通用 API Key 连接；RuoYi 桌面不显示的官方套餐连接/解绑自动流程不应再预取 accountAvailability。现有共享回调需先保持接口兼容或针对 Desktop 安全短路，再考虑移除服务。

审计范围限于主要身份 owner 与订阅服务消费者，不代表已枚举所有后端端点；每个删除步骤仍需按调用链定向复核。

- `useCodingPlanUpgradeDialog` 的所有 UI 调用点已改为 optional；Provider 未挂载时安全 no-op。截图中的 Settings 崩溃不再由这些调用点触发。
- 桌面 Usage 只显示本地 App Usage，官方 Coding Plan quota tab 被隐藏；服务层仍保留以支持未迁移运行配置。


- 本节覆盖下方历史“尚未实现”描述：已修改 ZCode UI，不改 RuoYi 后端。Root 在 isDesktop 时禁用官方 OAuth restore、JWT 失效提示、polling/callback，仍发送 Main renderer-ready；Web 旧路径保留。
- Welcome 的桌面分支仅挂载独立 RuoYi 表单，不挂 useOAuth，不受官方 user/error/success 驱动。窗口 Store `ruoyiLoginCompleted` 只记录本轮 login 成功；不持久化/广播，不调用 hasSession 作为已验证身份，不写 OAuth user。
- 桌面 Provider 入口忽略官方 family domain/user，保留真实 Provider readiness；RuoYi 成功后沿既有 workspace 流程进入本地工作区。Root 侧栏按独立状态给出登录/退出，footer 标识 RuoYi。桌面退出只调 RuoYi，不走官方账号重启/清理。
- 尚未完成：重启恢复、服务端会话校验、多窗口账号同步、Host 官方服务后台依赖移除，以及购买/订阅生态删除。未删第三方/MCP 授权服务或通用 Provider。不能声称所有官方网络请求已停止。
- 验收候选为 renderer-only 合成 login/logout 的 pending E2E，未启动/运行；不代表真实 Host 认证或模型调用通过。

## 2026-12-22 同账号重登后旧会话模型恢复
- 当前若依托管 Provider ID 按规范化名称生成；相同名称时，退出再登录不改变该 ID。失效横幅只证明原选择未在当前目录解析成功，不证明 ID 变化。
- 已复现的独立缺陷：有历史消息时，V4 冷恢复合并可能丢弃最后一轮之后的 `ModelSelected`，使界面回到上一轮模型。修复保留最后一条内存选模事件；没有内存事件的冷启动仍从会话持久选择初始化。未改网关凭据清理、Provider ID 或真实下架的发送门禁。新会话默认偏好清理是另一个问题，不在本次修复内。
- 用户截图是否由该缺陷造成仍需实际同账号重登验证。若复现，先对照会话恢复的 `providerId` / `modelId` 与当前 Host 目录，不以同名模型或首项自动兜底。

## Resources
- 主记录：本目录 task_plan.md / progress.md / findings.md。
- 旧 IDE 独立计划参考：`C:\Users\24531\.cursor\plans\ruoyi_e58085d5.plan.md`；可能已移动，以本目录为准，不维护两套进度。
- 下次开场：本目录 next-session-prompt.md。
