---
name: code-documentation
description: 为 Aideaon Web 新增或维护中文函数注释、文件头和源码职责说明时使用；独立功能、工程、架构和接口文档由 documentation 负责。
---

# 代码注释与源码说明

## Overview

本技能由 DeerFlow 的 code-documentation 适配，来源见[项目技能](../../../docs/engineering/development.md#项目技能)。在本项目负责代码附近的中文职责与业务意图说明，范围及约束遵循 [AGENTS.md](../../../AGENTS.md#代码注释与文件说明)。

独立功能、工程、架构、接口文档及 README 等说明交由 [documentation](../documentation/SKILL.md)，按 [docs/README.md](../../../docs/README.md) 定位归属。注释与对应说明分别维护，不能互相替代。

## Core Capabilities

- 说明本次新增或修改函数、组件、Hook 和类方法的职责，以及必要的参数前提、返回值、副作用与错误处理。
- 维护新文件头部、复杂分支和异步处理附近的原因或约束说明，更新失效注释。
- 使用文件所属语言合法的注释格式；保留原有代码逻辑、签名、命名和写法，不为补注释顺带重构。

## When to Use This Skill

用于函数注释、文件头、源码职责说明，以及代码变更涉及的注释维护。单独维护功能或工程文档时使用 `documentation`，不要求所有文档任务都加载本技能。

## Documentation Workflow

### Phase 1: Codebase Analysis

先读取本次差异、相关定义及必要调用方，理解需要解释的业务意图；不因局部注释任务扫描或补齐全仓库。

#### Step 1.1: Project Discovery

仅在任务需要时核对以下信息，不把表格当作每次必须执行的全仓库调查：

| Field | How to Determine |
|-------|-----------------|
| **Language(s)** | Check file extensions, `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, etc. |
| **Framework** | Look at dependencies for known frameworks (React, Django, Express, Spring, etc.) |
| **Build System** | Check for `Makefile`, `CMakeLists.txt`, `webpack.config.js`, `build.gradle`, etc. |
| **Package Manager** | npm/yarn/pnpm, pip/uv/poetry, cargo, go modules, etc. |
| **Project Structure** | Map out the directory tree to understand the architecture |
| **Entry Points** | Find main files, CLI entry points, exported modules |
| **Existing Docs** | Check for existing README, docs/, wiki, or inline documentation |

#### Step 1.2: Code Structure Analysis

从当前仓库读取目标文件、类型和调用方，使用当前宿主实际提供的读取与搜索工具；文本与文件定位优先用 `rg`。脚本、工具和路径先核实，不套用其他环境的上传目录或专用读取命令。

#### Step 1.3: Identify Documentation Scope

按用户任务和项目规则确定范围：检查新增文件的文件头、本次新增或修改函数的职责注释、必要行注释及已有注释是否失效；未修改的存量函数不批量补齐。需要同步独立说明时交由 `documentation`，不按项目大小自动扩展输出。

### Phase 2: Documentation Generation

本技能主要执行 Step 2.4 的代码注释维护。Step 2.1–2.3 保留为独立说明的可选格式参考，由 `documentation` 按任务需要选用；示例中的英文、字段、默认值和文件名仅为占位，不要求创建这些文档，实际内容使用中文并以源码和协议为准。

#### Step 2.1: README Generation

只有任务涉及 README 时才参考以下结构，沿用项目已有说明归属，不为注释任务新增 README：

```markdown
# Project Name

[One-line project description — what it does and why it matters]

[![Badge](link)](#) [![Badge](link)](#)

## Features

- [Key feature 1 — brief description]
- [Key feature 2 — brief description]
- [Key feature 3 — brief description]

## Quick Start

### Prerequisites

- [Prerequisite 1 with version requirement]
- [Prerequisite 2 with version requirement]

### Installation

[Installation commands with copy-paste-ready code blocks]

### Basic Usage

[Minimal working example that demonstrates core functionality]

## Documentation

- [Link to full API reference if separate]
- [Link to architecture docs if separate]
- [Link to examples directory if applicable]

## API Reference

[Inline API reference for smaller projects OR link to generated docs]

## Configuration

[Environment variables, config files, or runtime options]

## Examples

[2-3 practical examples covering common use cases]

## Development

### Setup

[How to set up a development environment]

### Testing

[How to run tests]

### Building

[How to build the project]

## Contributing

[Contribution guidelines or link to CONTRIBUTING.md]

## License

[License information]
```

#### Step 2.2: API Reference Generation

只在任务需要接口说明时记录涉及的公共 API，以下是格式参考，不要求覆盖全部导出：

**Function / Method Documentation**:

```markdown
### `functionName(param1, param2, options?)`

Brief description of what this function does.

**Parameters:**

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `param1` | `string` | Yes | — | Description of param1 |
| `param2` | `number` | Yes | — | Description of param2 |
| `options` | `Object` | No | `{}` | Configuration options |
| `options.timeout` | `number` | No | `5000` | Timeout in milliseconds |

**Returns:** `Promise<Result>` — Description of return value

**Throws:**
- `ValidationError` — When param1 is empty
- `TimeoutError` — When the operation exceeds the timeout

**Example:**

\`\`\`javascript
const result = await functionName("hello", 42, { timeout: 10000 });
console.log(result.data);
\`\`\`
```

**Class Documentation**:

```markdown
### `ClassName`

Brief description of the class and its purpose.

**Constructor:**

\`\`\`javascript
new ClassName(config)
\`\`\`

| Parameter | Type | Description |
|-----------|------|-------------|
| `config.option1` | `string` | Description |
| `config.option2` | `boolean` | Description |

**Methods:**

- [`method1()`](#method1) — Brief description
- [`method2(param)`](#method2) — Brief description

**Properties:**

| Property | Type | Description |
|----------|------|-------------|
| `property1` | `string` | Description |
| `property2` | `number` | Read-only. Description |
```

#### Step 2.3: Architecture Documentation

只有任务涉及架构说明时才参考以下结构，不按仓库大小自动生成：

```markdown
# Architecture Overview

## System Diagram

[Include a Mermaid diagram showing the high-level architecture]

\`\`\`mermaid
graph TD
    A[Client] --> B[API Gateway]
    B --> C[Service A]
    B --> D[Service B]
    C --> E[(Database)]
    D --> E
\`\`\`

## Component Overview

### Component Name
- **Purpose**: What this component does
- **Location**: `src/components/name/`
- **Dependencies**: What it depends on
- **Public API**: Key exports or interfaces

## Data Flow

[Describe how data flows through the system for key operations]

## Design Decisions

### Decision Title
- **Context**: What situation led to this decision
- **Decision**: What was decided
- **Rationale**: Why this approach was chosen
- **Trade-offs**: What was sacrificed
```

#### Step 2.4: Inline Code Documentation

在定义前使用中文说明本次新增或修改的具名函数、组件、Hook 和类方法的职责；按需要说明非显然的前提、副作用、返回值和错误处理。新文件维护合法的文件头说明；复杂分支与异步处理补充原因和约束，简单匿名回调按需说明。

下列上游示例仅说明不同语言的注释格式；实际文案与业务事实按当前项目编写，不复制示例中的默认值和错误条件，也不为采用某种注释格式改变代码写法。

**Python (Docstrings — Google style)**:
```python
def process_data(input_path: str, options: dict | None = None) -> ProcessResult:
    """Process data from the given file path.

    Reads the input file, applies transformations based on the provided
    options, and returns a structured result object.

    Args:
        input_path: Absolute path to the input data file.
            Supports CSV, JSON, and Parquet formats.
        options: Optional configuration dictionary.
            - "validate" (bool): Enable input validation. Defaults to True.
            - "format" (str): Output format ("json" or "csv"). Defaults to "json".

    Returns:
        A ProcessResult containing the transformed data and metadata.

    Raises:
        FileNotFoundError: If input_path does not exist.
        ValidationError: If validation is enabled and data is malformed.

    Example:
        >>> result = process_data("/data/input.csv", {"validate": True})
        >>> print(result.row_count)
        1500
    """
```

**TypeScript (JSDoc / TSDoc)**:
```typescript
/**
 * Fetches user data from the API and transforms it for display.
 *
 * @param userId - The unique identifier of the user
 * @param options - Configuration options for the fetch operation
 * @param options.includeProfile - Whether to include the full profile. Defaults to `false`.
 * @param options.cache - Cache duration in seconds. Set to `0` to disable.
 * @returns The transformed user data ready for rendering
 * @throws {NotFoundError} When the user ID does not exist
 * @throws {NetworkError} When the API is unreachable
 *
 * @example
 * ```ts
 * const user = await fetchUser("usr_123", { includeProfile: true });
 * console.log(user.displayName);
 * ```
 */
```

**Go (GoDoc)**:
```go
// ProcessData reads the input file at the given path, applies the specified
// transformations, and returns the processed result.
//
// The input path must be an absolute path to a CSV or JSON file.
// If options is nil, default options are used.
//
// ProcessData returns an error if the file does not exist or cannot be parsed.
func ProcessData(inputPath string, options *ProcessOptions) (*Result, error) {
```

### Phase 3: Quality Assurance

#### Step 3.1: Documentation Completeness Check

只核对本次涉及范围：

- [ ] 新增或修改函数的职责与非显然约束说明完整。
- [ ] 新文件头部、必要行注释及已有失效注释已按项目规则处理。
- [ ] 注释没有虚构默认值、错误行为或调用前提，未引起额外代码改动。
- [ ] 对应说明按 `docs/README.md` 定位并同步，实际验证与限制如实记录。

#### Step 3.2: Quality Standards

| Standard | Check |
|----------|-------|
| **Accuracy** | Every code example must actually work with the described API |
| **Completeness** | 本次任务涉及的注释与对应说明完整，不扩展为全仓库公共 API 覆盖 |
| **Consistency** | Same formatting and structure throughout |
| **Freshness** | Documentation matches the current code, not an older version |
| **Accessibility** | No jargon without explanation, acronyms defined on first use |
| **Examples** | Every complex concept has at least one practical example |

#### Step 3.3: Cross-reference Validation

Ensure:
- All mentioned file paths exist in the project
- All referenced functions and classes exist in the code
- All code examples use the correct function signatures
- Version numbers match the project's actual version
- All links (internal and external) are valid

## Documentation Style Guide

### Writing Principles

1. **Lead with the "why"** — Before explaining how something works, explain why it exists
2. **Progressive disclosure** — Start simple, add complexity gradually
3. **Show, don't tell** — Prefer code examples over lengthy explanations
4. **Active voice** — "The function returns X" not "X is returned by the function"
5. **Present tense** — "The server starts on port 8080" not "The server will start on port 8080"
6. **Second person** — "You can configure..." not "Users can configure..."

### Formatting Rules

- Use ATX-style headers (`#`, `##`, `###`)
- Use fenced code blocks with language specification (` ```python `, ` ```bash `)
- Use tables for structured information (parameters, options, configuration)
- Use admonitions for important notes, warnings, and tips
- Keep line length readable (wrap prose at ~80-100 characters in source)
- Use `code formatting` for function names, file paths, variable names, and CLI commands

### Language-Specific Conventions

| Language | Doc Format | Style Guide |
|----------|-----------|-------------|
| Python | Google-style docstrings | PEP 257 |
| TypeScript/JavaScript | TSDoc / JSDoc | TypeDoc conventions |
| Go | GoDoc comments | Effective Go |
| Rust | Rustdoc (`///`) | Rust API Guidelines |
| Java | Javadoc | Oracle Javadoc Guide |
| C/C++ | Doxygen | Doxygen manual |

## Output Handling

注释直接写回所属源码；独立说明由 `documentation` 按 `docs/README.md` 定位后更新。使用当前宿主可用的文件操作与展示能力，不要求固定输出目录或专用展示工具。

验证遵循[开发与验证](../../docs/testing-validation.md)。交付说明列出修改范围、同步说明、实际检查及限制，不把注释或文档任务扩大为业务修复。

## Notes

- Always analyze the actual code before writing documentation — never guess at API signatures or behavior
- When existing documentation exists, preserve its structure unless the user explicitly asks for a rewrite
- 只处理任务涉及的源码和说明；未修改的存量函数不因同文件其他改动而批量补注释。
- 实际注释、文档使用中文和 UTF-8；保留技术标识符、路径与命令原文，不能把上游英文示例当作输出语言要求。
- When generating changelogs, use the [Keep a Changelog](https://keepachangelog.com/) format
- 第三方协议说明以已核实的源码或权威资料为依据；不假定当前环境提供额外研究技能。
