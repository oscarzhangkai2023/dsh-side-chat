# dsh-side-chat

在 [DeepSeek Harness](https://github.com/deepseek-ai) 右侧栏打开一个**并行聊天面板**，与主对话互不干扰。

你可以在主界面继续当前对话的同时，在右侧栏用另一个对话查资料、试想法或整理笔记，两者各自独立、互不覆盖。

## 功能特性

- 在右侧栏新增「侧边聊天」页签，入口同时出现在右侧栏引导页和会话头部工具栏。
- 下拉框选择对话：新建对话，或复用当前工作区里任意一个已有对话。
- 侧边聊天永远**不复用主对话**，避免两个编辑器抢占同一个输入框。
- 内置局部错误边界，即使侧边聊天出错也不会拖垮整个界面。
- 中英双语界面，跟随 DSH 语言设置。

## 安装

### 通过插件市场（Discover）

在 DSH 的 **插件 → 插件市场** 中添加托管在 GitHub 上的索引地址，然后搜索 `@oscarzhangkai2023/dsh-side-chat` 安装。索引 JSON 示例见下文「发布」。

### 本地安装（开发）

```bash
git clone https://github.com/oscarzhangkai2023/dsh-side-chat.git
```

在 DSH 中通过插件管理器安装该目录（本地目录安装以 link 方式挂载，改动会即时反映）。

## 使用

1. 点击窗口右上角打开**右侧栏**。
2. 选择 **侧边聊天** 页签。
3. 用面板顶部的下拉框选择对话：
   - **＋ 新对话**：在当前工作区新建一个空白对话。
   - 下方列表：当前工作区的已有对话。

侧边聊天与主界面共用同一个浏览器会话，因此账号、额度与网络规则一致；关闭插件后该页签消失。

## 发布到 Discover

DSH 插件市场采用去中心化的索引 JSON。在本仓库的 Release 或独立分支上托管一个 `index.json`（`format: 1`），再把它的 HTTPS 地址加到 DSH 的插件市场即可：

```json
{
  "format": 1,
  "title": "dsh-side-chat",
  "metadata": { "categories": [], "labels": [], "sortKeys": [] },
  "plugins": [
    {
      "name": "@oscarzhangkai2023/dsh-side-chat",
      "title": "Side Chat",
      "description": "Chat in the right sidebar, in parallel with the main conversation.",
      "author": "Kai Zhang",
      "repository": { "url": "https://github.com/oscarzhangkai2023/dsh-side-chat.git" },
      "metadata": { "category": "", "keywords": ["chat", "sidebar"], "labels": [], "sortKeys": [] },
      "versions": [
        {
          "version": "0.6.0",
          "publishTimestamp": 0,
          "source": {
            "type": "git",
            "url": "https://github.com/oscarzhangkai2023/dsh-side-chat.git",
            "commit": "0000000000000000000000000000000000000000"
          }
        }
      ]
    }
  ]
}
```

`source.commit` 替换为实际提交的完整 40 位 commit hash。

## 开发

- `index.js`：Host 侧入口（无操作）。
- `client.js`：Web 客户端入口，注册右侧栏页签与嵌入对话。
- `cordis.patch.yml`：Loader 补丁，插入插件条目。
- `locale/`：中英文 `meta` 与界面文案。

## License

[MIT](./LICENSE)
