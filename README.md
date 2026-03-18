# ChatGLM MCP Monitor

实时监控 ChatGLM Agent 执行情况的 MCP 服务器。

## 功能特点

- ✅ **创建监控会话**：为每个任务创建独立的聊天会话
- ✅ **实时更新**：自动检测页面上的新消息
- ✅ **状态追踪**：跟踪每个聊天的状态（发送中、等待、完成、错误）
- ✅ **消息持久化**：所有对话记录保存到本地
- ✅ **流式感知**：虽然没有真流式，但可以频繁调用 `get_updates` 获取最新进度

## 工具列表

| 工具名 | 描述 |
|--------|------|
| `create_chat` | 创建新的聊天会话，返回 chat_id |
| `send_message` | 向指定聊天发送消息 |
| `get_updates` | 获取指定聊天的新消息（增量） |
| `get_chat_status` | 获取聊天状态和统计 |
| `list_chats` | 列出所有聊天会话 |
| `monitor_chat` | **监控模式**：创建+发送+自动等待+返回最新状态 |

## 快速开始

### 1. 安装依赖

```bash
npm install
npm run build
```

### 2. 配置 MCP 客户端

```json
{
  "mcpServers": {
    "chatglm-monitor": {
      "command": "node",
      "args": ["/root/.openclaw/workspace/ctz168-glmmcp-monitor/dist/index.js"],
      "env": {
        "CONFIG_DIR": "/root/.openclaw/workspace/ctz168-glmmcp-monitor-data"
      }
    }
  }
}
```

### 3. 使用示例

#### 模式1：完整监控（推荐）
```
tool: monitor_chat
arguments:
  message: "请分析这个GitHub仓库: https://github.com/ctz168/servermodel"
  timeout_seconds: 120
```

这个工具会：
1. 自动创建新聊天
2. 发送消息
3. 每2秒检查一次新响应
4. 返回最新的 Agent 输出
5. 完成后返回完整对话

#### 模式2：分步控制
```
# 1. 创建聊天
tool: create_chat
→ 返回: chat_123456789

# 2. 发送消息
tool: send_message
arguments:
  chat_id: "chat_123456789"
  message: "你的问题..."
→ 返回: 消息已发送

# 3. 循环获取更新（每5秒一次）
tool: get_updates
arguments:
  chat_id: "chat_123456789"
→ 返回: 新消息或状态

# 4. 检查状态
tool: get_chat_status
arguments:
  chat_id: "chat_123456789"
```

## 工作原理

1. **浏览器连接**：自动连接到 Chrome 远程调试端口（默认 9222）
2. **会话管理**：每个聊天有独立 ID，状态持久化到 JSON
3. **消息检测**：通过多种 CSS 选择器识别页面上的消息气泡
4. **智能去重**：基于内容哈希避免重复记录
5. **状态推断**：根据页面文本（"回答中"、"生成中"）推断 Agent 状态

## 故障排除

### Chrome 未启动
```bash
google-chrome --remote-debugging-port=9222 --user-data-dir=/tmp/chrome-debug https://chatglm.cn
```

### 登录问题
首次使用前，需在浏览器中手动登录 ChatGLM。

### 消息检测失败
如果页面结构变化，可能需要更新 `captureNewMessages` 中的 CSS 选择器。

## 技术实现

- **MCP 协议**：使用 StdioServerTransport
- **浏览器控制**：puppeteer-core 连接到远程 Chrome
- **消息识别**：多选择器策略，优先 `[data-message]`, `.message`, `.chat-message`
- **轮询间隔**：monitor_chat 每2秒，get_updates 按需调用
- **数据存储**：JSON 文件，支持会话恢复

## 开发

```bash
# 开发模式
npm run dev

# 构建
npm run build

# 运行
npm start
```

## 注意事项

- MCP 本身不支持流式，通过频繁调用模拟"近实时"监控
- `monitor_chat` 是阻塞性的，会等待直到超时或完成
- 建议超时时间设置为 60-120 秒
- 对于长时间任务，可以多次调用 `get_updates` 手动轮询

## License

MIT
