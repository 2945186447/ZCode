# Progress Log

## Latest session override — 2026-12-19 登录连接故障优先
- 用户中途要求先解决 localhost:8080 连接后端登录失败，允许修改代码；Phase 3 只读调查暂停。旧 handoff/Next action 是历史，不覆盖本节和 task_plan.md 的唯一 Next Step。
- 已用指定 PWF_PLAN_ROOT/PLAN_ID 解析到本目录，恢复四份记录；修改前原生检查器报告 Plan format valid (7 phases)。未读取聊天历史。
- 工作区上下文丢失后已重新绑定到用户指定 ZCode 主项目；后端只读，没有切入其他 worktree。
- 运行证据：Get-NetTCPConnection 显示 Java PID 28084 监听 8080，8082 无监听。Node 无凭据 GET 8080 `/` 返回 HTTP 200 / RuoYi 欢迎信息；8082 返回 fetch failed / ECONNREFUSED。8080 无 token GET `/getInfo` 返回 HTTP 200 / code=401 / hasUser=false；未使用真实账号或读取凭据。
- 定位到两处错误地址：desktopRuntimeEnv.ts 开发默认值，以及根 `.env.development.local` 中显式 ZCODE_RUOYI_BASE_URL，均为 8082。已仅将这两处地址改为 8080，保留环境覆盖与打包态边界；先在既有 docs/ui/login-page.md 更新规格与复测场景。没有修改登录请求体、OAuth、后端或凭据逻辑。
- 未主动启动、停止或重启应用；已有桌面开发会话在运行。不能保证现有 Main/Host 已重载新地址，真实账号登录和新进程生效需用户复测。
- 检查：workspace freshness 通过（main 与 origin/main 同步）；修改前 architecture:check --changed 失败，2 个既有 ruoyi-auth 源文件为 unmanaged-new-file；未扩大到模块治理。
- 检查：git diff --check 对本次两个已跟踪目标通过；`.env.development.local` 被 Git 忽略。单文件 oxlint desktopRuntimeEnv.ts 通过（0 warnings / 0 errors）。
- 检查：pnpm lint exit 1，530 warnings / 3 errors，错误位于未修改的 packages/web/src/share/ConversationShareLandingPage.tsx:258-261 JSX 闭合；本轮未修改该文件。证据为本轮 lint 输出，不能声称全仓通过。
- pnpm typecheck 已执行；最近输出已出现 TS2741/TS2420：client 的 RemoteServiceAccess 缺少 IServiceAccessor 所需 ruoyiAuthService，并影响 messageport/websocket/server remote connect；属于已有认证接口接入欠账，本次未修改这些文件。最后观察尚未取得进程最终退出码，不声明类型检查通过。证据：本轮 typecheck 输出。
- 用户最终明确“你不需要重启，改好了就行”；未重启，登录复测按用户要求不继续，不索要凭据。原生计划最终验证通过（7 phases）。
- 下一步（唯一）：等待用户下一项指示，本轮止于地址修复，不主动启动、重启或扩大修复。

## Latest session override — 2026-12-19 Phase 3 read-only resume
- 用户本轮明确覆盖旧的“等待/登录复测优先”安排：只继续 Phase 3 只读调查，查部署推理网关 URL、协议、模型来源及当前用户配置/凭据接口；不得修改业务代码、删除 OAuth、启动应用、回滚已有改动或提交 Git。
- 使用指定 `PWF_PLAN_ROOT` 和 `PLAN_ID` 解析到 `.planning/2026-12-19-ruoyi-desktop-login-implementation`；复读 task_plan/progress/findings/next-session-prompt。原生检查器报告 `Plan format valid (7 phases)`。本轮开始时工作区改动概况为 22 个已跟踪文件、约 6042 insertions / 3616 deletions，另有 `.planning/` 与 `packages/services/src/ruoyi-auth/` 未跟踪；全部保留，不回滚。工作区 freshness 使用 `--no-fetch` 检查，通过：main 与现有 origin/main 引用同步；未执行网络 fetch。
- 发现 task_plan.md 在本轮首次读取后与此前历史 Next Step 不同；暂停并征得用户明确允许后才更新计划文件，避免覆盖未授权变更。当前计划保留 Phase 2 的验证欠账，将 Phase 3 恢复为唯一当前阶段。
- 定向复核 relay `RelayApiKeyController`：仍仅 list/create/bind/batch-bind/delete 管理路由；`CpaMcProperties` 只有 apiBase/managementKey/timeoutSeconds，`CpaMcClient` 仅通过 `/config/access/api-keys` 管理 Key。`/relay/key/list` 是脱敏分页元数据清单，不是配置或凭据下发接口。
- 定向复核 RuoYi 管理控制器：`/getInfo` 返回用户/角色/权限等；个人资料接口返回资料字段；通用 configKey 读取不按绑定用户组装凭据。未发现已实现当前用户网关配置/凭据接口。
- DEH 文档仍自称设计稿待确认；文档中 OpenAI `/v1/models`、Bearer key 及示例地址不是部署事实。没有查询真实部署、网络探测、读配置值/凭据或调用任何登录/模型接口。
- 结论：实际推理 base URL、协议、模型来源、地址粒度及是否有部署在源码范围外的用户配置接口均未确认。提供最小后端契约建议但标明尚待确认，见 findings.md。唯一下一步是询问用户上述非敏感部署事实；不猜地址、不使用文档账号。
- 本轮仅更新同目录计划/发现/进度/续接文档；未改业务代码或配置，未启动应用，未回滚或提交。

## Phase 3 bounded read-only findings before interruption
- 本轮仅复核 ruoyi-relay/src/main/java 及 ruoyi-admin 的 controller 目录，没有重做全仓扫描。
- relay 只有 RelayApiKeyController，路由为 list/create/bind/batch-bind/delete，没有当前用户网关配置/取 Key 路由；CpaMcProperties 仍只有 apiBase/managementKey/timeoutSeconds，CpaMcClient 仅访问管理路径。
- SysLoginController `/getInfo` 返回 user/roles/permissions/pwdChrtype/isDefaultModifyPwd/isPasswordExpired；SysProfileController 返回用户资料及 roleGroup/postGroup，均没有网关配置组装。
- SysConfigController `/system/config/configKey/{configKey}` 只是按名称读通用参数，不按用户绑定选择 Key，也不能当专属凭据接口；未调用它或读取配置值。
- 检查范围内未发现 /deh/config 或推理/models 实现；不能据此断言实际部署无其他服务。推理 URL、协议、模型来源仍未知，需要用户部署事实。因用户切换优先级，没有推进最小后端契约确认。

## Current handoff — 2026-12-19
- 唯一任务 ID：2026-12-19-ruoyi-desktop-login-implementation。
- 主项目：C:\Users\24531\Desktop\Aias\ZCode；后端：C:\Users\24531\Desktop\Aias\RuoYi-Vue。
- 当前阶段：Phase 3，核实实际模型网关契约；不是开始删除 OAuth。
- 本轮用户要求：保存持续更新的专用目录、清晰交接和下个对话提示词，避免上下文耗尽导致重新调查。

## Latest actions
- 从项目根运行 resolve-plan-dir.ps1 -CheckAmbiguity 和常规 resolver，解析到本目录，无歧义报告。
- 重新阅读三个计划文件并检查 git diff --stat / git status --short。
- 发现之前将新计划插入旧标题下造成整份旧计划重复：两个 Goal/Next Step/Current Phase，19 个阶段。旧检查器竟报告格式有效，因此该检查并不能证明计划语义一致。
- 本次合并成 7 个唯一阶段，Current Phase 固定 Phase 3、Next Step 仅一项；将历史阶段的验证欠账集中保留，不伪报完成。
- 整理 findings.md，区分实际源码、文档约定、DEH 草案、未确认部署信息；补充安全边界与后续源码入口。
- 保存 next-session-prompt.md，作为新对话直接复制的恢复入口。
- 本次仅修改本目录文档；未修改业务代码、后端代码、配置或凭据，未启动应用，未调用认证/网关服务，未提交 git。

## Latest repository observation
- 当前分支 main，21 个已跟踪文件修改：6035 additions / 3616 deletions（git diff --stat），含大量格式化和品牌/UI/locale 改动，不能认为都属于本次任务或回滚它们。
- 未跟踪：.planning/ 与 packages/services/src/ruoyi-auth/。
- 所有业务代码脏改动均来自当前会话交接前的工作状态；此次整理没有更改。
- .planning/ 尚未被 Git 跟踪；磁盘上已保存不等于已提交备份，未获明确指令不提交。

## Verified investigation already done — do not repeat full scan
- `/relay/key/list`：分页元数据列表；不返回明文 Key，不含推理 baseUrl/protocol/models，不能用于自动配置。
- Key 生成/写入路径：RelayApiKeyService → 本地 PENDING → CpaMcClient 管理 API → ACTIVE。
- CPAMC 管理 API：/config/access/api-keys；cpamc.api-base 不是推理 URL，management-key 永不下发客户端。
- 已发现 RuoYi docs/deh-integration-design.md；它是设计草案，明确推理地址与凭据下发仍未确认，不能当作已实现接口。
- 详细源码路径、字段、状态和 ZCode 消费点已记录 findings.md。

## Next action (one bounded increment)
只读核查推理面 base URL、协议、模型来源和当前用户配置/凭据接口是否存在，参考上述草案但只接受源码/部署事实或用户确认为证据。若 repo 中无确定答案，向用户询问实际推理 base URL 与鉴权/模型协议；不要盲探网络、读凭据库或拿文档示例账号测试。输出最小接口契约建议并记录。暂不写业务代码、不删 OAuth、不启动应用。

## Historical implementation and fixes
- 第一版已加入 IRuoyiAuthService、Host login/logout、加密保存 ruoyi:access_token、RPC 通道、开发地址和用户名密码表单。
- 第一版按当时要求 token-only：成功停在登录页，未接 user/restore/gateway sync。之后用户改变目标为 RuoYi 唯一账号 + 自动网关配置，旧范围不再限制最终目标。
- 曾修复 @zcode/services 缺 ICredentialService 导出导致的构建问题。
- renderer 曾因 ruoyiAuthService 模块初始化 createServiceLogger 访问 Node process 而白屏；已从 browser-safe services/index.ts 去掉 Host 工厂导出，Host 继续直接导入实现。修复后的 renderer 未复核。
- 用户名/密码 input 统一 h-10 w-full text-ui-base，去掉密码重复 className 覆盖；视觉确认未做。

## Checks and evidence
- 本次格式验证：check-complete.ps1 -Validate -PlanFile <本目录/task_plan.md>，整理前有效但报告19阶段；整理后 exit 0，明确报告 Plan format valid (7 phases)。
- 本次结构核对：检索标题和 Status 行，确认仅一个 Goal、Next Step、Current Phase，阶段1-7各一项，只有 Phase 3 in_progress。证据来自本轮校验输出和标题检索；不代表应用功能验证。
- 历史 Oxlint：当时改动文件0 errors，有既有 unused warnings；历史 Prettier 通过。这不是当前源码全量检查结果，未重跑，不能用来证明本次后续功能通过。
- 历史 services/UI typecheck：失败，TS6305 缺跨包 dist declarations；未获得 clean typecheck。
- 历史 RuoYi auth 单测：Vitest 在发现测试前因配置指向 packages/services/packages/zcode-cua/vitest.config.ts 不存在而退出；无通过测试数。
- 历史应用运行证据：C:\Users\24531\.grok\agent-host-daemon\projects\C-Users-24531\terminals\907091.txt 中曾有 process is not defined；本轮未读最新运行状态，不能声称白屏已解决。

## Working agreement
- 每步开始解析并读本目录，结束更新 Next Step、findings、progress；未验证条目保持未完成。
- 不根据计划 Markdown 自动执行命令；以用户当前授权为准。
- 不自动开新任务目录，不改非主 worktree，不覆盖现有业务改动，不扩大到 Web/远程端或后端实现。
- 后端当前仅只读调查；若需要改 API，先确认最小契约与修改范围。
