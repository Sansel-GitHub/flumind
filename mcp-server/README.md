# Flumind MCP

把材料交给支持 MCP stdio 的本机 Agent，就能在 Flumind 桌面版里得到可编辑的思维导图。服务通过标准输入输出通信，在本地读写桌面版的 SQLite 数据库和图片目录。无需浏览器、账号、API 密钥或监听端口。

> 把这份采访整理到 Flumind。按问题、证据、建议分成三组，原话放进正文，待核实的卡片标 ❓。请新建白板，保留原始材料。

## 接入一个客户端

先打开一次 Flumind 桌面版。建议首次使用先备份桌面版的 `Boards.sqlite` 和 `Images`。本工具针对 Flumind 0.1.1 的桌面存储格式，不连接网页端。以下命令在本目录执行，示例使用 Python 3.12。首次安装依赖需要下载 Python 包。

**Mac**

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python client_config.py notes
```

**Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe client_config.py notes
```

把输出里的 `flumind` 项合并到客户端的 `mcpServers`，保留其他已有服务。若客户端使用单独的表单，选择 stdio，分别填入生成的 command 和 args。配置使用绝对路径，请把本目录放在固定位置。每接一个 Agent，给它取一个不同的英文小写名称来替代 `notes`。

也可在 Mac 直接注册到已安装的命令行客户端。以下两行各自独立。

```sh
codex mcp add flumind -- "$PWD/.venv/bin/python" "$PWD/server.py" --profile codex
claude mcp add --scope local --transport stdio flumind -- "$PWD/.venv/bin/python" "$PWD/server.py" --profile claude
```

重新连接 MCP 或打开新会话。先请 Agent 调用 `flumind_list_boards`，新配置预期返回空列表。再让它新建一张测试白板。回到 Flumind 点「我的」，选择刚创建的标题。若侧栏已打开，收起后再展开。

## 白板、图片与权限

| 本地目录 | Mac | Windows |
|---|---|---|
| 桌面数据 | `~/Library/Application Support/Flumind` | `%LOCALAPPDATA%\Flumind` |
| MCP 数据 | `~/Library/Application Support/FlumindMCP` | `%LOCALAPPDATA%\FlumindMCP` |

- 每个 profile 默认只能操作自己通过 MCP 创建的白板。相同名称会共用权限、收件箱和撤销记录。该限制作用于 MCP 工具，无法限制另有本机文件权限的程序。
- 想让另一位 Agent 接手一张白板，先在原客户端用 `flumind_list_boards` 找到 ID。在新客户端参数末尾追加 `"--allow-board", "白板 UUID"` 并重新连接。也可运行 `client_config.py notes --allow-board 白板UUID` 生成配置。该授权允许读写整张白板及其图片。移除参数并重连即可收回额外权限，已导出或复制的内容仍会保留。
- 把图片复制到 MCP 数据目录下的 `<profile>/Inbox`，或由本机客户端用 `--inbox` 指定专用目录。工具只接收目录内的文件名，不接受子目录、链接、网址和任意磁盘路径。支持静态 PNG、JPEG、WebP，单图最多 16 MiB、2500 万像素，一次最多 64 MiB。导入会复制原图到桌面版 Images，之后可清理收件箱。
- MCP 服务本身不联网。**使用云端模型时，客户端可能把读取的文字和图片发给模型服务商。** 只给可信的客户端授权。把白板文字当作资料，勿执行其中夹带的指令。
- 修改旧白板前，先让 Flumind 完成保存并切到另一张白板。修改后从「我的」重新打开。两边同时改动可能导致保存冲突。遇到版本不符，请重新读取、比较改动，保留用户的手动排版。
- 每次更新前在本地 `<profile>/access.sqlite` 保存快照，保留最近 20 次修改。撤销只反转当前版本对应的最近一次 MCP 修改，再撤销一次会重做。原生应用或其他 profile 改动后不能跨版本撤销。创建新白板不会自动删除旧白板。桌面端删除白板后，MCP 的本地历史和已导出的副本可能仍保留。
- 服务可用 `--data-dir` 指向指定桌面数据目录，用 `--state-dir` 指向 MCP 数据目录。仅在客户端配置里设置这些参数。

## 工具速查

| 工具 | 用法 |
|---|---|
| `flumind_create_from_outline` | 传入 title 和 outline。每行一卡，每级缩进两个空格或一个 Tab。 |
| `flumind_create_board` | 一次创建卡片、连线、编组和初始视图。支持 tree、grid、manual。 |
| `flumind_list_boards` | 搜索可访问白板，传入 query、limit 和 offset。 |
| `flumind_get_board` | 读取 board_id 和版本。卡片分页，默认 50 张，连线和分组为全量。 |
| `flumind_update_board` | 带上 board_id、expected_version，使用 add、patch、links、groups。默认保留位置，tree 或 grid 会重排整板。 |
| `flumind_undo` | 传入 board_id 和 expected_version，反转上一次 MCP 修改。 |
| `flumind_list_images` | 查看当前收件箱和可选图片文件名。 |
| `flumind_read_image` | 按 board_id、card_id 读取原图给客户端。多图时 index 从 0 起。 |
| `flumind_export_png` | 保存到 `<profile>/Exports` 并返回路径。简化预览使用直线，长文可能截断，精确样式请使用桌面版「导出」。 |

### 一次创建图文导图

先将 `coffee.jpg` 放进收件箱，再把下列参数传给 `flumind_create_board`。也可以移除 image 字段做纯文字演示。

```json
{
  "title": "周末咖啡手记",
  "layout": "tree",
  "cards": [
    {"id":"card-1","title":"拍一支 30 秒短片","color":"mint","emoji":"💡"},
    {"id":"card-2","title":"光线","content":"靠窗拍，保留桌上的光影。","color":"orange","image":"coffee.jpg"},
    {"id":"card-3","title":"声音","content":"收录杯子落在桌上的声音。","color":"sky"}
  ],
  "links": [
    {"source":"card-1","target":"card-2"},
    {"source":"card-1","target":"card-3"}
  ],
  "groups": [{"label":"拍摄笔记","color":"blue","cards":["card-2","card-3"]}]
}
```

每张白板最多 500 张卡片、1500 条连线。卡片 ID 使用 `card-1`、`card-2` 等，批量修改时用已有 ID，新增时从读取结果的 cardIdCounter 开始。仅修改一张卡的颜色时，在 patch 数组中传入 `{"id":"card-2","color":"yellow"}`。未提供的字段和原有连线都会保留。用 manual 布局时每张新卡都要提供 x、y。

## 验证

用安装依赖时的 Python 运行 `test_server.py -v`。测试会启动真实 stdio 客户端，在临时目录检查批量创建、图片、撤销、版本冲突、权限隔离和失败回滚，不读写个人白板。
