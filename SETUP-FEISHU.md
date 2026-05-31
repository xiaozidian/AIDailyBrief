# 每日简报 → GitHub Actions + 飞书群推送 · 部署清单

目标：每天云端自动生成简报 → 发布到 GitHub Pages 公开网页 → 往飞书群推一条带链接的卡片。
**全程不需要你的电脑开着。** 已改好的两处代码：

- `scripts/notify-feishu.mjs` —— 读当天报告，拼飞书卡片并 POST 到群机器人 webhook
- `.github/workflows/daily.yml` —— 发布 Pages 后新增「Notify Feishu group」步骤；云端 LLM 默认改为 DeepSeek

---

## 你需要做的（约 10 分钟，一次性）

### 1. 把这份代码推到你自己的 GitHub 仓库
本地这份 clone 已包含上面两处改动。推到你账号下的新仓库：

```bash
cd DailyBrief
git checkout -b feishu-daily            # 可选：单独分支
git add scripts/notify-feishu.mjs .github/workflows/daily.yml SETUP-FEISHU.md
git commit -m "feat: push daily brief to Feishu group; default DeepSeek backend"
# 在 GitHub 新建一个仓库（比如 my-daily-brief），然后：
git remote add mine https://github.com/<你的用户名>/<你的仓库>.git
git push -u mine HEAD:main
```

### 2. 申请 DeepSeek API Key
到 platform.deepseek.com → API Keys → 创建，形如 `sk-...`。月成本通常 < $1。

### 3. 建飞书群自定义机器人，拿 webhook
飞书目标群 → 设置 → 群机器人 → 添加「自定义机器人」→ 复制 **Webhook 地址**。
（若开启「签名校验/加签」，再复制那个 **密钥**。）

### 4. 在 GitHub 仓库配置 Secrets / Variables
仓库 → Settings → Secrets and variables → Actions：

**Secrets（必填）**
| 名称 | 值 |
|---|---|
| `DEEPSEEK_API_KEY` | 第 2 步的 key |
| `FEISHU_WEBHOOK` | 第 3 步的 webhook 地址 |
| `FEISHU_WEBHOOK_SECRET` | 仅当群机器人开了「加签」时填，否则不建 |

**Variables（可选，有默认值）**
| 名称 | 默认 | 说明 |
|---|---|---|
| `REPORT_TZ` | `Asia/Shanghai` | 报告时区 |
| `REPORT_HOUR` | `8` | 每天推送的小时（你时区），可写 `8,18` |
| `REPORT_LOCALE` | `zh` | `zh` / `en` |
| `LLM_BACKEND` | `deepseek` | 已默认 DeepSeek，无需改 |

### 5. 开启 Pages 和 Actions
- Settings → Pages → Source: **Deploy from a branch** → 分支 `gh-pages` / `root`
  （第一次跑完才会有 gh-pages 分支；先跑一次再来设也行）
- Settings → Actions → General → 允许 workflow 运行（fork 默认是关的）

### 6. 手动跑一次验证
Actions 标签页 → 「Daily Brief」→ Run workflow。
跑完后：
- 网页：`https://<你的用户名>.github.io/<你的仓库>/`
- 飞书群应收到一张卡片

---

## 验证 / 排查

- **本地预览卡片长啥样**（不发送）：
  ```bash
  REPORT_PUBLIC_BASE="https://<你的用户名>.github.io/<你的仓库>" \
    node scripts/notify-feishu.mjs 2026-05-31
  ```
- **群里没收到**：看 Actions 日志「Notify Feishu group」步骤；常见原因是 webhook 没设（会只打印 payload）、或开了加签但没配 `FEISHU_WEBHOOK_SECRET`。
- **报告生成失败**：看「Generate today's report」步骤，多半是 DeepSeek key 没配或额度问题。
- **调度说明**：GH Actions 的 cron 是 UTC，workflow 用「每小时触发 + 时区门闸」实现按你本地小时推送，并带补偿逻辑（GitHub 偶尔吞 cron）。所以你会看到很多被门闸跳过的运行，这是正常的。

---

## 关于「飞书文档」

你最初想要原生飞书文档。云端 GH Actions 里建飞书文档需要你的用户 OAuth，不便。
当前方案用 **GitHub Pages 完整网页**替代——它就是富文本报告本身，比文档还全，群消息里一键点开。

如果以后确实要每天也落一篇**原生飞书文档**，两条路：
1. **本地补一步**（已验证可行）：本机用 `lark-cli docs +create --doc-format markdown --content "$(cat daily_reports/<date>/<date>.md)"`（需先 `OUTPUT_MARKDOWN=true npm run render` 生成 md）。
2. **云端 bot 身份建文档**：给飞书应用后台开通 `docx:document:create`（应用级），用 app secret 在 CI 里以 bot 身份建，再自动授予你可管理权限。配置较重，需要时再做。
