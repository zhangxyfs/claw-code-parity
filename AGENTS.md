# AGENTS.md

## 构建 / 代码检查 / 测试

所有 Rust 命令均在 `rust/` 目录下执行。

```bash
cargo fmt --all --check          # 检查格式
cargo fmt --all                  # 修复格式
cargo clippy --workspace --all-targets -- -D warnings  # 代码检查
cargo test --workspace           # 所有测试
cargo test -p <crate-name>       # 单个 crate 测试
cargo test -p <crate> <test_name> # 单个测试（例如 cargo test -p rusty-claude-cli mock_parity）
cargo test -p <crate> <test_name> -- --ignored  # 运行 #[ignore] 测试
cargo build -p rusty-claude-cli  # 构建 `claw` 二进制文件
cargo run -p rusty-claude-cli    # 运行 CLI
cargo check --workspace          # 快速编译检查
```

Python 测试（辅助）：`python3 -m unittest discover -s tests -v`

CI 在 push/PR 时运行 `cargo fmt --all --check` 和 `cargo test -p rusty-claude-cli`。

## 仓库结构

- `rust/` — Rust 工作区（主要实现）
  - `crates/rusty-claude-cli/` — 主二进制（`claw`）
  - `crates/api/` — HTTP API 客户端（Anthropic + OpenAI 兼容）
  - `crates/runtime/` — 核心运行时（会话、权限、MCP、策略）
  - `crates/commands/` — 斜杠命令处理
  - `crates/tools/` — 工具注册与执行
  - `crates/plugins/` — 插件系统
  - `crates/telemetry/` — 遥测/追踪
  - `crates/mock-anthropic-service/` — 测试模拟服务器
  - `crates/compat-harness/` — 兼容性层
- `src/` — Python 移植工作区（需与 Rust 保持一致）
- `tests/` — Python 验证测试

## 代码风格

### 通用规范
- Edition 2021，工作区解析器 "2"。无 `rustfmt.toml` — 使用默认 `cargo fmt`。
- 工作区级别设置 `unsafe_code = "forbid"`。
- Clippy：启用 `pedantic` 警告。允许项：`module_name_repetitions`、`missing_panics_doc`、`missing_errors_doc`。
- 使用 `#![allow(...)]` 在 crate 根目录进行 crate 级别的抑制，其他情况使用 `#[allow(...)]` 逐项抑制。

### 导入
- 分组顺序：标准库 → 外部 crate → 工作区 crate。
- 在 `lib.rs` 中使用 `pub use` 重新导出公共 API。保持内部模块私有（`mod`）。
- 优先使用具名导入，避免通配符导入。

### 命名
- 函数、变量、模块、字段使用 `snake_case`。
- 类型、结构体、枚举、特征使用 `PascalCase`。
- 常量和静态变量使用 `SCREAMING_SNAKE_CASE`。

### 类型
- 内部可落函数使用 `Result<T, String>`，边界处使用 `Box<dyn std::error::Error>`。
- 定义领域特定的错误枚举（如 `RuntimeError`、`ApiError`、`ConfigError`）并实现 `Display`。
- 测试中使用带描述性消息的 `expect()`；库代码中优先使用 `?` 操作符。

### 错误处理
- 使用 `?` 传播错误；在 API 边界处包装上下文信息。
- 测试中使用辅助函数如 `assert_success(output)`，失败时打印 stdout/stderr。

### 格式化
- 使用 `{variable}` 内联格式化语法（而非位置占位符 `{0}`）。
- 尽量保持行宽在 ~100 字符以内。

### 模块
- 在 `lib.rs`/`main.rs` 顶部使用 `mod` 声明模块。
- 公共 API 模块标记为 `pub mod`；实现细节保持私有。
- 测试文件和公共模块使用 `//!` 模块级文档注释。

## 测试模式

- 集成测试位于每个 crate 的 `tests/` 目录中。
- 测试通过 `env!("CARGO_BIN_EXE_claw")` 将实际二进制文件作为子进程启动。
- 使用内联 TCP 模拟服务器（`TcpListener::bind("127.0.0.1:0")`）进行 API 模拟。
- 测试结构使用 `given/when/then` 注释块。
- 使用 `unique_temp_dir(label)` 创建临时目录（PID + 时间戳 + 原子计数器）。
- 使用 `EnvVarGuard` / `ScopedEnvVar` 进行环境变量隔离。
- 使用 `OnceLock<Mutex<()>>`（`env_lock()`）序列化修改全局环境状态的测试。
- 需要真实网络/API 密钥的测试标记为 `#[ignore]`。
- 异步测试使用 `#[tokio::test]`，同步测试使用 `#[test]`。
- 大型测试函数在需要时使用 `#[allow(clippy::too_many_lines)]`。

## 工作约定

- 偏好小型、可审查的更改。
- 行为变更时，保持 `src/`（Python）与 Rust 实现一致。
- 共享默认值保存在 `.claude.json` 中；`.claude/settings.local.json` 仅用于本地覆盖。
- 不要自动覆盖 `CLAUDE.md`；仅在工作流变更时有意更新。
- 不存在 Cursor 规则（`.cursorrules`、`.cursor/rules/`）或 Copilot 规则（`.github/copilot-instructions.md`）。
