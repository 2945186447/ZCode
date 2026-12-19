# Findings & Decisions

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

## Resources
- 主记录：本目录 task_plan.md / progress.md / findings.md。
- 旧 IDE 独立计划参考：`C:\Users\24531\.cursor\plans\ruoyi_e58085d5.plan.md`；可能已移动，以本目录为准，不维护两套进度。
- 下次开场：本目录 next-session-prompt.md。
