# DQ QuestionBank Core

[English](README.md) | **简体中文** | [中文产品站](https://wzsisshadiao-crypto.github.io/dq-questionbank-core/zh-CN/)

一个本地优先、开放、可扩展的可视化题库，围绕一道题从来源文档到经过核对的 Word 试卷构建完整工作流。

这是一个面向数学与教育场景的开源题库基础设施：支持中文题库、数学题库、题目管理、
可视化编辑、题库导入、LaTeX 公式、DOCX/Word、PDF、结构化表格、组卷、题库质检、
AI 辅助修正和多格式导出。题目内容可以使用中文或其他语言，公共技术接口仍以英文版本为准。

![公开工作区中的合成题示例](docs/assets/question-bank-workspace.png)

## 快速开始

需要 Python 3.10 或更新版本。三条路径任选其一：

1. **下载即用**：下载仓库 ZIP 或 clone → 解压 → 双击 `start.bat`（macOS/Linux 运行 `sh start.sh`）；
2. **安装 GitHub 发行包**：从 [Releases](https://github.com/wzsisshadiao-crypto/dq-questionbank-core/releases) 下载 wheel，在下载目录执行 `python -m pip install dq_questionbank_core-1.8.0-py3-none-any.whl`，然后运行 `dq-local`（`dq` 命令行工具同包提供）；
3. **源码终端**：进入仓库目录执行 `python run.py`。

浏览器自动打开 `http://127.0.0.1:8766`——程序仅在本机回环地址启动服务，
首次启动进入空工作区。点击 **Open public case** 可从 JSON 在内存中生成十道原创合成题，并保存一份可编辑的 JSON 题集。
所有数据留在你的电脑上。第一次使用的完整走查见
[Wiki Getting Started](https://github.com/wzsisshadiao-crypto/dq-questionbank-core/wiki/Getting-Started)。

## v1.8.0 教学索引

进入 **Teaching Index**，按标签、分类体系、学科或题源浏览当前题集。点击 **View question** 可展开答案和解析、加入组卷草稿或前往编辑。返回时保留原分组和页码，也可以从详情切换到同题的其他分组。题库卡片的 **Teaching Index** 按钮可以反向定位。索引从题集已有元数据生成，升级无需数据迁移。[教学索引操作说明](docs/product-workflow.md#browse-the-teaching-index)

## v1.7.0 质检复核与纠错

在 **Quality Center** 运行检查。选择 **Open in Editor** 可定位到对应题目和字段，保存修正后会重新检查并返回队列。可以标记已复核的警告，再从 **Reviewed warnings** 将其重新打开。复核记录按浏览器、工作区、题集及保存版本区分，已有题库无需迁移。

## v1.6.0 题集和试卷下载为 Word

安装可选的 `docx` 依赖后，可在 **Export Center** 下载题集和试卷草稿，也可在 **Saved papers** 下载已保存的试卷。导出的试卷显示分节和分值。重新导入由 DQ 生成的 Word 文件时，可核对公式、PNG 和 JPEG 题图。公式在 Word 中以 LaTeX 文本呈现，档案和分值数据用 JSON 迁移。

## v1.5.0 试卷分节、计分与存档

在 **Paper Center** 选题，添加分节，为每道题设置分值并在节内调整顺序。点击 **Save paper** 保存副本。通过 **Saved papers** 按标题或 ID 找回试卷，核对题序和总分并导出 JSON。迁移工作区时一并复制 `papers/` 和 `question_sets/` 目录。

## v1.4.0 入库前核对题目与来源

1. 点击 **Import file**，可用仓库中的[原创合成题集](examples/sample_questions.json)试用。也可选符合约定的 Markdown、LaTeX 或 Word 文件。选择文件后先预览和校验，按 **Esc** 可取消。
2. 逐题检查题干、公式、选项、答案及内嵌图片，勾选要入库的题，填写题源标题、年份和位置。**Fill missing titles and years** 仅补齐空缺，遇到标题或年份冲突会跳过该题，题源位置仍需单独填写。
3. 确认后写入勾选的题目。同名 ID 会阻止覆盖，可在预览中更换 ID。重新打开后，用 **Exact ID** 或 **Exact source title** 配合年份检索。

单文件及转换后的题集上限为 5 MiB。Word 导入需要安装可选依赖。安装 wheel 时，可执行 `python -m pip install "dq_questionbank_core-1.8.0-py3-none-any.whl[docx]"`。支持的文档约定见[导入说明](docs/product-workflow.md#review-a-file-before-import)。小型内嵌 PNG、JPEG 和 WebP 可在预览和题库中查看。外部地址与本机文件仅显示引用。取消或刷新会丢弃预览中的修改。已入库的题集无需迁移。

## v1.3.0 从空库开始编辑

1. 选择 **Create collection**，设置题集 ID 和标题。输入题干 `求 $x=3$ 时 $x^2$ 的值。`，在 **Answer → Edit source** 填入 `9`。用 **Add question** 继续录入。
2. 刷新并确认离开页面，打开侧栏 **Drafts → Restore draft**，点击变更区的题号，可逐题检查新增和修改的内容。按 **Ctrl/Cmd+S** 或点击 **Save changes** 后，题集才写入本机工作区。
3. 按题号搜回这道题。若另一个标签页已先保存，选择 **Save as copy** 并指定新 ID，或导出草稿后用 **Reload latest** 载入最新版本。新建与导入遇到重名 ID 也会停止写入。

草稿保存在当前浏览器配置中，需使用相同地址、端口和工作区路径。清除站点数据会丢失草稿，共用设备上请及时删除。旧版草稿只能先导出 JSON，核对内容并换用新 ID 后再导入。浏览器存储不可用时请直接保存或导出。

## 当前可以使用的功能

在 **Contains text** 模式下，搜索范围可选择 **Exact ID**（精确题号）或 **Exact source title**（精确题源标题）。比较完整字段，忽略大小写和首尾空格。遇到同名题源时可再按年份筛选。

从题目卡片进入编辑器后，点击 **Question Bank** 返回，可在原页继续浏览，键盘焦点会回到原题的编辑按钮。

- 题库、编辑、组卷、导入、数据和质检工作区；
- 规范且带版本的题目 Schema；
- JSON、Markdown、LaTeX 和约定式 DOCX 导入导出；
- 带版本指纹的 Word 引用块导出、本机桥接与可审计 VBA 模板；
- 离线 KaTeX 公式、结构化表格、答案与解析；
- 原子文件存储和只读 SQLite 公共案例；
- 插件发现、稳定公共 API 与兼容性 fixtures。
- 五条可执行导入案例：人工网页、网页 AI、常规 AI Coding、PDF AI Coding、考研 OMML 定制；
- 共用的来源证据、字段映射、AI 提案边界、人工接受/驳回与导出状态机。

直接运行案例：

```bash
dq intake cases
dq intake run coding-exam-omml -o workspace/coding-exam-omml
```

每条路径都会输出候选会话、复核会话和规范题集，不会自动写入题库。自定义来源只需在
bundle 边界提供提取记录和证据，后续校验、AI 字段边界、人工复核和导出逻辑完全共用。
详见[可复核导入案例](docs/import-cases.md)。

将复核后的规范题集发布为可刷新的 Word 引用块：

```bash
dq word-publish reviewed.json -o paper.docx --envelope paper.envelope.json
dq word-macro -o DQWordPublishing.bas
dq word-serve reviewed.json
```

宏只连接本机回环服务；题目缺失、版本指纹不匹配或刷新失败时保留原块。
技术契约及 Word 兼容性边界见[英文 Word 发布文档](docs/word-publishing-envelope.md)。

## 想参与贡献

不需要访问私有应用，也不一定需要编程经验：

- 有中文或多语言数学题：可以提交原创、合成或明确允许再分发的测试题；
- 熟悉 LaTeX：可以提供复杂公式、异常公式或公式渲染边界案例；
- 熟悉 Word：可以提供最小化的 DOCX 表格、分页、图片或公式案例；
- 熟悉 Python 或前端：可以认领小型测试、搜索体验和编辑器提示任务。

请先查看置顶的[测试题目征集 Issue](https://github.com/wzsisshadiao-crypto/dq-questionbank-core/issues/28)，
并阅读[测试 fixture 提交规范](docs/test-fixture-contributions.md)。所有材料都必须有清晰的来源、
许可证和再分发权；网上能看到的题目不等于可以复制到仓库。

## 题目工作流

```text
来源文档
  → 可定制导入
  → 结构化与校验
  → 人工核对
  → 编辑与题库质检
  → 组卷
  → JSON / DOCX 导出
```

公开仓库现已提供可执行的 Word/PDF/OMML 合成导入案例、候选题核对、受约束的 AI 提案边界，以及不依赖私有数据库的 Word 宏发布实现。私有提取规则、生产题目、供应商接线与应用专用渲染配置不会直接复制；后续兼容性继续通过合成 fixture 和公共契约扩展。

## 架构与机制

系统分三层：**核心库** `dq_questionbank`（规范模型、校验、迁移、可复核导入、
质检、三套 LaTeX 引擎、格式与存储适配器）→ **可视化工作台**
`dq_questionbank_local`（仅本机回环服务）→ **你自己的数据**（本地文件，永不上传）。
依赖方向单向：应用层只用核心库的稳定公共 API，核心库默认不做任何网络与磁盘副作用。

题目数据流也是单向显式的：来源文档 → 候选题（什么都不落库）→ 人工逐字段核对
（摘要绑定，防止对旧版本的决策套到新版本上）→ 规范题集 → 质检循环 → 组卷与
可刷新的 Word 发布。每一步都是调用方显式选择的转移，不存在自动贯通。

完整指南（英文，社区规范语言）：

- [Architecture](https://github.com/wzsisshadiao-crypto/dq-questionbank-core/wiki/Architecture)
  ——架构总览：三层结构、模块地图、数据流、硬边界、扩展点；
- [Mechanisms](https://github.com/wzsisshadiao-crypto/dq-questionbank-core/wiki/Mechanisms)
  ——机制原理：Schema 版本化、原子存储、可复核导入、质检与安全修复门禁、
  三套 LaTeX 引擎、Word 发布信封与指纹刷新、PDF 工具链与 AI Coding 门禁、
  确定性验证栈、安全姿态。

对应的中文可读材料：[题目工作流](#题目工作流)、[当前可以使用的功能](#当前可以使用的功能)。

## 中文入口与英文规范

中文 README 和[中文产品站](https://wzsisshadiao-crypto.github.io/dq-questionbank-core/zh-CN/)
用于产品介绍、快速开始和社区沟通；产品站可以随时切换到 English。公共 API、CLI、Schema、Issue、
贡献规范和技术文档仍以英文版本为唯一规范来源，避免出现两套不一致的技术契约。

## 语言与开放边界

中文站和本文件是面向用户的本地化入口。公共 API 名称、CLI、Schema、Issue、贡献规范和技术文档仍以英文版本为唯一规范来源。题目内容本身支持多语言。

仓库绝不包含生产题库、真实用户数据、凭据、供应商配置或业务维护记录。详细边界见 [OPEN_SOURCE_BOUNDARY.md](OPEN_SOURCE_BOUNDARY.md)，贡献前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。
