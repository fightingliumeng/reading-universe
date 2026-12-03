# Reading Universe · 我的阅读宇宙

把微信读书里的阅读时间、书单和笔记，做成一份自己的阅读报告。可作为 Agent Skill 安装，也可以直接用 Node.js 生成。统计、网页和长图在本地生成，画像和推荐可由当前 Agent 补充。

**阅读总览** · 按年或月看阅读日历、趋势和分类，点进某一天、某一类或一本书查看明细。新增「时段阅读」：选一个时段，回看最多两本书的笔记、时间和一句有依据的解读；点「换一批」继续回看。

![Reading Universe 阅读总览实际界面，使用模拟数据](docs/reading-overview.png)

**阅读墙** · 把这段时间读完的书排成一张封面墙。按上下半年查看阅读日历，双击封面可从墙上移除。预览后可复制图片或下载高清 PNG。

![Reading Universe 阅读墙实际界面，使用模拟数据](docs/reading-wall.png)

两张图均为实际界面截图，使用内置模拟数据。示例的阅读时间、进度和笔记是模拟的，书封使用[公开书目缩略图](assets/demo-covers/sources.json)。图书封面用于识别书目，版权归原权利人。

## 安装 Skill

需要 **Node.js 22+**。运行报告生成器不需要安装 npm 依赖。

```sh
npx skills add fightingliumeng/reading-universe --skill reading-universe -g
```

选择 Codex 或其他兼容 Agent，然后发一句：

> 用 $reading-universe 生成一份模拟阅读报告，我想先看看阅读总览和阅读墙。

也可以手动把整个仓库复制为兼容 Agent 的 Skill 目录。Codex 可放在 `~/.agents/skills/reading-universe`，目录内保留 `SKILL.md`、`scripts/`、`assets/` 和 `references/`。

## 使用自己的微信读书数据

1. 在[腾讯微信读书授权页](https://weread.qq.com/r/weread-skills)获取自己的 API Key，把它设置为运行环境中的 `WEREAD_API_KEY`。在启动 Agent 的同一终端，可用下列命令输入，输入内容不会显示在屏幕上。

   ```sh
   read -rs WEREAD_API_KEY
   export WEREAD_API_KEY
   ```

2. 请 Agent 运行：

   > 用 $reading-universe 同步我的微信读书，生成阅读总览、阅读墙，并根据我的阅读习惯写画像和推荐。

3. 报告默认同步今年和去年。打开生成的 `output/personal/index.html`，或启动本机预览后，在 Chrome / Edge 打开[真实版](http://127.0.0.1:8765/personal)。更新时重复这条请求即可。分享时可以关闭昵称、头像、私密书封和不想导出的模块。

### 命令行

```sh
git clone https://github.com/fightingliumeng/reading-universe.git
cd reading-universe

node scripts/reading-universe.mjs demo                # 无需授权，生成 output/demo/index.html
node scripts/reading-universe.mjs sync                # 使用你自己的微信读书授权
node scripts/reading-universe.mjs sync --since 2023   # 扩大同步年份
node scripts/reading-universe.mjs sync-shelf           # 补查状态未确认的书
node scripts/preview.mjs                            # 仅监听本机 127.0.0.1:8765
```

预览启动后打开[模拟版](http://127.0.0.1:8765/demo)或[真实版](http://127.0.0.1:8765/personal)。真实版默认读取微信读书头像和昵称，可以用 `--name` 与 `--avatar` 覆盖。若希望单独生成 AI 画像，按[画像规则](references/intelligence.md)让 Agent 读取最小化的 `evidence.json`，再通过 `render --profile` 加载其生成的画像。

## 数据口径

- 默认同步今年和去年。全部时间表示已同步的年份，可用 `--since` 扩大范围。
- 时长包括微信读书统计中的阅读与收听时长，阅读天数沿用微信读书有效阅读天数。趋势及热力格依赖实际的日或月分桶。缺少数据时显示待同步或「—」。
- 「时段阅读」按北京时间分组。笔记和划线时间是创建时间，不是连续阅读区间；片段最多四批，每批最多两本。没有所选范围的小时分布时，若微信读书返回了全历史分布，就明确标注为全历史，片段仍跟随筛选。依据不足时不生成解读。此模块不进入阅读墙或 PNG。
- 当天书单和总览类型分布使用有阅读时长的逐日记录。候选来源是当前书架、分期时长排行和笔记本。排行截断、已移出书架、未返回逐日明细或请求上限都会影响总览覆盖。
- 阅读墙的书封和分类只使用所选时间范围内的已读完书目。优先采用微信读书的分期读完书单，缺少书单时用已经记录的读完日期。双击或点封面上的「×」可移除单本书，「恢复本期书封」可撤销本期的移除。
- 当前书架独立获取每本电子书的进度。80% 到 99% 算「即将读完」，微信读书的完读标记或完成日期确认「已读完」。有阅读记录但无百分比的书放在「阅读中」。微信读书缺少足够信息的条目标为「状态未确认」。
- 「阅读中」和「已读完」按年份分组，新的在前。「已读完」优先显示完成日期或已核对的完成月份，缺少完成日期时用标明的最近阅读日期排位。
- 公众号内容独立列在书架和总览类型分布，不参与读完统计和阅读墙。已识别的导入书会归为「导入书籍」。
- 类型分布优先使用微信读书分类，其次识别期刊期号等明确线索。需要本地补录时，在 `output/personal/category-overrides.json` 中以 `{"书籍 ID 或完整书名":"类别"}` 的形式加上对应项，再重新生成报告。
- 默认最多核对 80 本书的逐日阅读明细，并拉取前 10 本笔记本中的个人笔记和划线。上限可用 `--book-limit`、`--note-limit` 调整，书架进度独立同步。划线及笔记数标注为已同步部分，单本抽屉显示已经拉取的内容。
- 阅读墙的年度日历按上下半年各一行显示完整月份，月度按日期显示。类型默认按书量降序，总览中可按时长或笔记切换。
- 本地阅读墙显示已同步的私密书封。要导出不含这些书封的图片，可在导出设置关闭「显示私密书封」。

推荐排除已经读过、正在读和已加入书架的书。点「我已读过」会补上一项，同一浏览器会记住标记。

## 隐私与开发

报告和个人快照保存在本机。仓库使用模拟数据，密钥、头像、私人笔记和真实报告不随源码分发。更多说明见[隐私说明](PRIVACY.md)。

```sh
node --test
```

代码使用 [MIT License](LICENSE)。示例书封可在本地报告中离线显示。
