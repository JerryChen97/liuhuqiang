# CLAUDE.md（贡献说明）

祁东六胡抢（跑胡子/字牌）浏览器游戏，四人局，玩家对三个电脑。纯静态页面，页面本身没有构建步骤（package.json 只用来跑测试）。
规则引擎和电脑出牌在 engine.js，界面在 ui.js 和 style.css，检查脚本在 test/。线上是 GitHub Pages，从 main 发布。
页面标题是“湖南字牌”；“祁东六胡抢”“冷江字牌”是开局页上选的两套规则（冷江三人局，也由 PR #3 引入）。

规则怎么打、界面怎么样由维护者决定。每个 PR 只做一件事，做小，说清楚没测过什么。

## 开始之前

- 从最新的 main 开分支，名字 `<区域>/<目的>`，区域取 rules、ui、phone、ai、infra 之一，例如 `rules/xing-score`。一个分支只做一件事。
- 不要直接推 main，不要自己合并 PR，不要 force push。
- 只改自己区域的文件。README 只是简短的玩家介绍；规则写在 docs/rules.md，界面和测试的细节写在 docs/development.md，只改自己区域的小节。

## 提 PR 之前在本地跑什么（几分钟），结果写进 PR 描述

本地只跑快的。完整的量和全套浏览器检查由 CI 跑，不用在本地再跑一遍。

- 改了 `engine.js`、`tutorial.js` 或 `test/` 下不开浏览器的检查：跑 `npm run test:quick`（`npm test` 里的每个检查各跑一遍，随机模拟按大约十分之一的量；一台笔记本上约 7 分钟）。最后一行必须是 `quick: all … checks passed`，退出码 0，把这一行贴进 PR 描述；有 `FAILED` 就先修，不要提 PR。
- 改了页面文件（`ui.js`、`style.css` 等）或浏览器检查：只跑和改动有关的那几部分（`ONLY=<部分名> node test/ui.js`，Chromium；部分名写错时脚本会列出全部，装浏览器的命令见 docs/development.md），并说明在哪些屏幕尺寸看了什么。改的是 `ui.js`、`stacks.js`、`view.js` 时再跑 `node test/quick.js tutorial stacks view`（几秒）。本地装不上浏览器就直说，交给 CI。
- 把 main 并进分支之后：只重跑和冲突有关的那个脚本（例如重新生成 fixture 之后跑 `node test/quick.js scorer`），其余推上去让 CI 在合并后的代码上跑。

改了规则：同时更新对应的测试和 docs/rules.md。

GitHub 的 CI（.github/workflows/ci.yml）：PR 按改动的文件挑着跑（分档见 docs/development.md）；每次推 main 跑全部（`npm test` 和 `npm run test:ui`，Chromium 和 WebKit）。CI 是红的 PR 不合并。CI 绿不等于在真机或微信里试过。

## PR 描述（模板会自动带出）

目的；改了哪些文件；跑了哪些检查和结果；**没测过什么**（必填，例如“没有真机测过”“没测横屏”）；需要维护者裁定的规则问题；可能和别的分支冲突的地方。

## 红线

- 不要自己决定玩法规则。拿不准的写进 PR 描述的“规则问题”，不要靠猜写进代码。已有的规则开关（mingPao、dealerDoubleTiDraw）不要改默认值。
- 界面锁定项：牌是长条字牌；手牌按门子成摞再扇形展开；对手牌背同样成摞扇形；不要网格式，也不要麻将式一字排开。要改，先问维护者。
  （唯一的例外：手机竖屏布局不画对手牌背、只写张数，见 PR #2。桌面版仍按上面这条。）
- 不要顺手改无关的东西，不要重排或格式化整个文件（会制造冲突）。

## 冲突

和 main 冲突时不用自己处理，在 PR 描述里说一声，维护者会处理，可能往你的分支推一个“把 main 并进来”的合并提交：继续干活之前先 `git pull`。任何时候都不要为了消冲突丢掉别人的测试或功能。

如果你的 PR 叠在另一个 PR 上（基底是别人的分支），在描述第一行写明。基底 PR 被 squash 合并之后，历史对不上，GitHub 会报冲突，但文件内容其实没有分歧：不要自己 rebase，也不要 force push，在 PR 里说明，维护者会把基线改到 main 并推一个合并提交。

## 提交信息和 PR 描述

这是公开仓库。提交信息、PR 标题和描述只写改了什么、为什么、怎么验证。不要写内部流程和人员分工（谁派的活、谁审的、谁拍板）、内部文档或待办编号、AI 模型名和用量、会话或项目链接，也不要加 Co-Authored-By 或会话链接一类的署名行。
