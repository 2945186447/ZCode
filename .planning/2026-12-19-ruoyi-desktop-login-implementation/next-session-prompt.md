# 新对话续接提示词

## 当前优先级覆盖（2026-12-19 Phase 3 只读调查）
本轮只完成源码/文档范围内的 Phase 3 定向只读核查。当前唯一下一步是请用户提供实际部署的推理 base URL、实际支持的协议与模型清单来源，以及当前用户绑定配置/凭据所用的已部署接口（只需非敏感信息，不要发送密码、token 或 API Key）。未确认前不要猜地址、盲测网络、读取真实凭据或使用文档示例账号。

已确认：`/relay/key/list` 是脱敏管理元数据列表，不含推理 URL/协议/模型/明文 Key；`cpamc.api-base` 是 CPAMC 管理面而非推理地址；`docs/deh-integration-design.md` 是待确认草案，不能视为已实现接口或部署事实。源码定向检查未找到当前用户配置/凭据下发路由，但不能据此否定源码范围外已部署服务。Phase 2 登录复测、renderer 复核、认证测试和有效类型检查仍欠账，不要声称已验证。

严格限制：不改业务代码、不删 OAuth、不启动应用、不回滚已有改动、不提交 Git。已记录最小契约建议，但须等部署事实确认后再讨论接口。

恢复时：使用 Planning With Files，先解析并验证绑定，再读取本目录的 `task_plan.md`、`progress.md`、`findings.md`、`next-session-prompt.md`。不新建主计划、不重做全仓扫描、不读历史聊天记录。

项目：`C:\Users\24531\Desktop\Aias\ZCode`
关联后端：`C:\Users\24531\Desktop\Aias\RuoYi-Vue`（只读）
PWF_PLAN_ROOT：`C:\Users\24531\Desktop\Aias\ZCode`
PLAN_ID：`2026-12-19-ruoyi-desktop-login-implementation`
