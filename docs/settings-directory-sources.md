# 设置目录来源

`command`、`mcp`、`hooks` 现在按 ZCode Agent 的约定目录读取。设置页只标识配置属于 `workspace` 还是 `user`，不再把目录名展示成 CLI/provider 来源。

## 读取顺序

`command` 和 `mcp` 的固定顺序如下：

1. `<workspace>/.zcode/*`
2. `<workspace>/.agents/*`（仅当 workspace `.zcode` 没有有效条目时 fallback）
3. `~/.zcode/*`
4. `~/.agents/*`（仅当 user `.zcode` 没有有效条目时 fallback）

`command` 和 `mcp` 不再读取 `.claude`。当前 workspace 就是项目级配置边界，不在设置服务里向上扫描每一级目录。

`hooks` 仍保留兼容读取顺序：`<workspace>/.zcode/*`、`<workspace>/.agents/*`、`<workspace>/.claude/*`、`~/.zcode/*`、`~/.agents/*`、`~/.claude/*`。

## Command

- workspace：优先 `<workspace>/.zcode/commands`；没有有效命令时 fallback 到 `<workspace>/.agents/commands`
- user：优先 `~/.zcode/commands`；没有有效命令时 fallback 到 `~/.agents/commands`
- 设置页展示目录路径，不展示具体命令文件路径
- 新建/编辑只写 `.zcode/commands`，通过下拉选择 user 或 workspace；`.agents` 作为兼容 fallback 来源保持只读
- 禁用命令不改 markdown 文件，统一写入当前产品的用户 CLI 配置：`command[命令文件绝对路径].enable = false`；重新启用时删除该 override

## 本地 Skill / Command 产品隔离

- `ZCODE_PRODUCT_DATA_DIR=.yzcode` 时，服务与 CLI 只读取所选产品的私有目录：项目 `<workspace>/.yzcode/{skills,commands}`，用户 `<ZCODE_DATA_BASE_DIR 或用户 home>/.yzcode/{skills,commands}`。新建、复制与导入到本地私有目录也使用这些根。不回退到另一产品的私有目录，也不迁移其内容。独立 ZCode 保留原有路径与优先级。
- 用户和项目的 `.agents/{skills,commands}` 仍位于用户 home / 项目内，不跟随数据基目录，仍按既有兼容规则读取。技能审计日志与技能、命令的用户级启用状态是产品私有数据：YZ 分别写到所选用户根下的 `v2/skills-audit.log` 与 `cli/config.json`。
- 本地设置服务写入磁盘，CLI 命令发现按需读取；skill 会话目录按所选私有根、兼容根及用户配置提交点重读后才更新快照。验收：同一 home 和工作区分别放置两种产品的条目及中立条目，两端只读取当前产品和中立来源；在另设数据基目录时写入/禁用仍能由 CLI 发现。共享项目配置发现、插件、MCP、钩子及同步流程不在此变更范围。

## MCP

MCP 设置页和运行时统一使用 ZCode Agent MCP source。旧通用 MCP 配置只迁移一次到 user 级 `.zcode` 主配置，之后不再读取通用位置。

- workspace `.zcode`：`<workspace>/.zcode/config.json` 下的 `mcp.servers`
- workspace `.agents`：`<workspace>/.agents/mcp.json` 下的 `mcpServers`，仅当 workspace `.zcode` 没有 MCP server 时 fallback
- user `.zcode`：`~/.zcode/cli/config.json` 下的 `mcp.servers`
- user `.agents`：`~/.agents/mcp.json` 下的 `mcpServers`，仅当 user `.zcode` 没有 MCP server 时 fallback
- 新建/编辑只写 `.zcode` 主配置，通过下拉选择 user 或 workspace；兼容 fallback 来源保持只读
- 禁用 MCP server 直接写回该 server 所在的 MCP 配置对象：`mcp.servers[serverName].enable = false` 或 `mcpServers[serverName].enable = false`；重新启用时删除该 `enable` 字段

## Hooks

- workspace `.zcode`：`<workspace>/.zcode/config.json` 下的 `hooks`
- workspace `.agents`：`<workspace>/.agents/settings.json` 下的 `hooks`
- workspace `.claude`：`<workspace>/.claude/settings.json` 下的 `hooks`
- user `.zcode`：`~/.zcode/cli/config.json` 下的 `hooks`
- user `.agents`：`~/.agents/settings.json` 下的 `hooks`
- user `.claude`：`~/.claude/settings.json` 下的 `hooks`
- 新建/编辑只写 `.zcode` hooks，通过下拉选择 user 或 workspace；兼容来源 hooks 只读展示
- 表单保留 process hook 的额外 JSON 字段，避免设置页保存时丢失当前 UI 未建模的 hooks 字段
- 禁用 hook 统一写入 `~/.zcode/cli/config.json`：`hooks[配置目录路径][hook 签名].enable = false`；签名由 `event`、`matcher`、`command`、`args` 组成，重新启用时删除该 override
