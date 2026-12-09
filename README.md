# 鹿茸猫鸡 · 乐队主页

静态站，需要用本地服务器打开（页面脚本是 ES 模块，直接双击 `index.html` 加载不了），例如 `python -m http.server`；B 站播放器和唱机音源需要联网。

- `index.html`：主页（翻唱、全部 42 支曲目、乐手、留言板）
- `recruit.html`：招募乐手页
- `site.css`：两个页面共用的样式（配色、字体、曲目单、留言板、招募）
- `vinyl.css`、`vinyl.js`：首页的拟真唱机（唱片、转盘、唱臂和播放）
- `fonts/`：自托管的 Noto Serif SC / Noto Sans SC，只含站上用到的字（由 `scripts/subset_fonts.py` 生成）
- `scripts/`：生成字体子集（`subset_fonts.py`）和 AVIF 照片（`make_avif.py`）的脚本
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

首页「留言板」用 [Twikoo](https://twikoo.js.org) 1.6.44，嵌在页面里，填昵称就能留言（邮箱、网址选填，不能传图）。

- **后端**：Cloudflare Worker `lurongmaoji-comments`（[twikoo-cloudflare](https://github.com/twikoojs/twikoo-cloudflare)），留言存在 D1 数据库 `lurongmaoji-comments`（亚太区）。接口地址 `https://comments.dazaiosamu.me`；不用 `workers.dev`，那个域名国内打不开。后端代码在本机 `~/Documents/lurongmaoji-comments`，不在这个仓库里；改完在那里跑 `npx wrangler deploy --minify`。
- **前端**：`vendor/twikoo/twikoo.min.js`（自托管，jsDelivr 国内不稳），`index.html` 底部的 `TWIKOO_ENV_ID` 指向上面的接口。前后端版本要一起升。
- **管理**：点留言框右下角的齿轮进管理面板，第一次进去要设管理员密码。在那里可以删留言、开邮件通知（只支持 SendGrid / MailChannels）。已经设好的配置：只有昵称必填、不显示图片上传、只允许 `band.dazaiosamu.me` 调用接口。

## 待填的占位

- **社媒矩阵**：两个页面页脚的微信视频号、小红书、抖音现在是“即将开通”，账号开通后把对应的 `<span>` 换成链接。
- **新翻唱**：曲目单是从资料包生成后写进 `index.html` 的，以后发新视频，在 `#songs` 对应年份的列表最前面加一行，编号接着往上数；同时把那个 `<ol>` 上的 `--rows` 改成该年支数除以 2 向上取整（两栏排版靠它分栏），标题里的支数也一起改。
