# 鹿茸猫鸡 · 乐队主页

静态站，需要用本地服务器打开（页面脚本是 ES 模块，直接双击 `index.html` 加载不了），例如 `python -m http.server`；B 站播放器和唱机音源需要联网。

- `index.html`：主页（翻唱、全部 42 支曲目、乐手、留言板）
- `recruit.html`：招募乐手页
- `site.css`：两个页面共用的样式（配色、字体、曲目单、留言板、招募）
- `vinyl.css`、`vinyl.js`：首页的拟真唱机（唱片、转盘、唱臂和播放）
- `fonts/`：自托管的 Noto Serif SC / Noto Sans SC，只含站上用到的字（由 `scripts/subset_fonts.py` 生成）
- `scripts/`：生成字体子集（`subset_fonts.py`）和 AVIF 照片（`make_avif.py`）的脚本，留言板本地调试（`dev_server.mjs`）和接口测试（`test_guestbook.mjs`）
- `edge-functions/`、`guestbook.js`：留言板（见下文）
- `img/`：从 B 站封面裁出的不露脸局部照（672×378 / 1080p 小图，待换原图）
- `assets/`：design-taste-frontend skill 套件里两个页面实际用到的 16 个文件（布局、动效、导航卡片、“播放最多”旁的渐显照片）。其余没用到的组件、特效、背景已删掉；以后要用套件的其他效果（`data-ui`、`data-ground`、`data-glow` 或别的 `data-moment`），从 skill 里把对应目录拷回来，或在提交 `70a07be` 里找
- `data/鹿茸猫鸡-B站资料包.zip`：B 站资料包（视频列表、播放数据、成员、封面）

## 唱机

首页背景里的唱机（`vinyl.css`、`vinyl.js`，唱片压在文字下面，唱臂浮在上面好点）：点唱臂会抬起、摆到唱片上再落针，落针后开始播放，唱臂随进度往内圈走；再点抬臂暂停，转盘惯性减速。播放 indigo la End「通り恋」（网易云歌曲 id 1394600476，免费歌，能放整首）。浏览器按顺序试两个音源：

1. 网易云外链 `music.163.com/song/media/outer/url?id=<id>.mp3`：只对免费歌有效，VIP 歌会报错。
2. [Meting](https://github.com/metowolf/Meting) 公共接口 `api.injahow.cn`：备用；非官方接口，VIP 歌只能拿到 30 秒试听。

两个都取不到时唱臂旁显示“暂时放不了”。歌曲本身没有授权。

换歌：只能换网易云上免费的歌。把 `index.html` 底部 `.tonearm` 里两个 `<source>` 的 id 换掉，再把唱臂按钮的 `aria-label` 和 `.tonearm__now` 里的歌名一起改掉。

## 字体

页面用的 Noto Serif SC（标题）和 Noto Sans SC（正文）放在 `fonts/`，只保留了两个页面和站内脚本里出现过的字，四个字重一共约 600 KB（从 Google Fonts 加载要 3 MB 多）。**页面加了新字（新歌名、新成员 ID）之后要重新生成**，否则新字会用系统字体显示：

1. 装工具（放在临时虚拟环境里就行，不用进仓库）：`pip install fonttools brotli`
2. 从 [google/fonts](https://github.com/google/fonts) 取源字体 `ofl/notoserifsc/NotoSerifSC[wght].ttf` 和 `ofl/notosanssc/NotoSansSC[wght].ttf`
3. `python scripts/subset_fonts.py <NotoSerifSC[wght].ttf> <NotoSansSC[wght].ttf>`，它会重写 `fonts/` 里的 woff2 和 `fonts.css`，并打印每个字重缺了哪些字

字体是 SIL Open Font License 1.1，可以自由托管，协议原文在 `fonts/OFL-*.txt`（随字体一起分发，别删）。

## 照片

`img/` 里每张照片有 JPEG 和 AVIF 两份，页面用 `<picture>` 先给 AVIF（小一半以上），不支持的旧浏览器自动用 JPEG。换照片或加照片后跑一次 `python scripts/make_avif.py`（需要支持 AVIF 的 Pillow），再像现有照片那样在 `<img>` 外面包一层 `<picture><source srcset="img/名字.avif" type="image/avif">…</picture>`。例外：套件有些样式要求 `<img>` 是直接子元素，包了 `<picture>` 会变形，这些位置只用 JPEG——“播放最多”旁边的渐显照片（`data-moment="picture-develops"`），和导航下拉里的三张卡片图（`.panel > .frame__img`）。所以 `guitars.jpg`、`hero-mic.jpg` 没有 AVIF。

## 留言板

首页「留言板」是自己写的，没有用第三方评论系统：填昵称就能留言，留言显示成墙上的便利贴。

- **后端**：`edge-functions/api/guestbook.js`，部署在 EdgeOne Makers（Pages）上，地址 `/api/guestbook`，和网站同一个域名。留言存在 KV 命名空间里，项目里的绑定变量名必须叫 `guestbook_kv`。
- **环境变量**（在 EdgeOne 控制台的项目设置里配）：`ADMIN_TOKEN` 是乐队的管理口令；`IP_SALT` 填一串随机字符，用来给访客 IP 打散列，库里不存原始 IP。
- **前端**：`guestbook.js` 加上 `site.css` 里的 `.gb-*` 样式。留言一律按纯文本显示。
- **防刷**：昵称最多 20 字，留言最多 500 字；同一 IP 每分钟最多 3 条；表单里有一个真人看不见的蜜罐输入框。
- **管理**：打开 `https://band.dazaiosamu.me/#admin`，输入管理口令，每张便利贴下面会出现「回复」和「删除」。回复以「鹿茸猫鸡」的名义写在同一张便利贴的下半截。
- **注意**：KV 是最终一致的，别的地区的访客最多晚 60 秒才看到新留言。
- **本地调试**：`ADMIN_TOKEN=test node scripts/dev_server.mjs`，然后打开 http://127.0.0.1:8931 。KV 用内存模拟，停掉就清空。接口测试：`node scripts/test_guestbook.mjs`。

## 待填的占位

- **社媒矩阵**：两个页面页脚的微信视频号、小红书、抖音现在是“即将开通”，账号开通后把对应的 `<span>` 换成链接。
- **新翻唱**：曲目单是从资料包生成后写进 `index.html` 的，以后发新视频，在 `#songs` 对应年份的列表最前面加一行，编号接着往上数；同时把那个 `<ol>` 上的 `--rows` 改成该年支数除以 2 向上取整（两栏排版靠它分栏），标题里的支数也一起改。
