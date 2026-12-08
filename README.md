# 鹿茸猫鸡 · 乐队主页

静态站，需要用本地服务器打开（页面脚本是 ES 模块，直接双击 `index.html` 加载不了），例如 `python -m http.server`；需要联网加载 Google Fonts 和 B 站播放器。

- `index.html`：主页（翻唱、全部 42 支曲目、乐手、留言板）
- `recruit.html`：招募乐手页
- `site.css`：两个页面共用的样式（配色、字体、曲目单、留言板、招募）
- `img/`：从 B 站封面裁出的不露脸局部照（672×378 / 1080p 小图，待换原图）
- `assets/`：design-taste-frontend skill 的样式与脚本套件
- `data/鹿茸猫鸡-B站资料包.zip`：B 站资料包（视频列表、播放数据、成员、封面）

## 待填的占位

- **留言板（Twikoo）**：按 [Twikoo 后端文档](https://twikoo.js.org/backend.html) 在腾讯云 CloudBase 或 Vercel 部署后端，把环境 id（或 Vercel 地址）填进 `index.html` 底部的 `TWIKOO_ENV_ID`。没填之前留言板显示“还在搭”。
- **招募微信**：`recruit.html` 里的“二维码待上传”和“待填写”，换成二维码图片（如 `img/wechat-qr.png`）和真实微信号。
- **社媒矩阵**：两个页面页脚的微信视频号、小红书、抖音现在是“即将开通”，账号开通后把对应的 `<span>` 换成链接。
- **新翻唱**：曲目单是从资料包生成后写进 `index.html` 的，以后发新视频，在 `#songs` 对应年份的列表最前面加一行，编号接着往上数；同时把那个 `<ol>` 上的 `--rows` 改成该年支数除以 2 向上取整（两栏排版靠它分栏），标题里的支数也一起改。
