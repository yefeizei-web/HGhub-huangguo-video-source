# 黄果视频 · HGhub 独立片源

为 `huangguo.video` 当前页面与游客播放接口编写的 HPP 1.0 单文件片源。插件 ID 为 `personal.huangguo-video`，与 `personal.huangguo` 分开安装。原创适配代码，MIT 许可；非网站或 HGhub 官方插件。

## 导入

在 HGhub 的「我的 → 插件中心 → 导入与订阅」粘贴：

```text
https://raw.githubusercontent.com/yefeizei-web/HGhub-huangguo-video-source/main/manifest.json
```

选择「黄果视频」安装、启用，并在应用设置打开成人内容显示。也可直接导入仓库中的 `huangguo-video.js` 文件。插件标记 `mature: true`，默认显示策略由宿主控制。

## 功能与设置

- 推荐、信息流、分类、搜索、剧集和单集详情、真实分集编号排序。
- 通过网站正常游客接口取得 HLS 播放入口、预览票和播放权限信息；由 HGhub 代理清单、密钥和分片。
- 使用宿主原生 HTML 解析，不执行网站脚本，不依赖外部解析服务。
- 在本插件「设置与日志」里的「国内网址」填写 HTTPS 域名，可留空；在「站点线路」选择生效的线路。这里管理的是本插件，App 中原有的“国内网址与线路”面板仍属于原个人片源。
- 初次初始化读取 `https://huangguo-publish.com/` 的已发布线路；已有列表使用缓存，点击站点线路的刷新按钮重新获取。发布页不可用时，已缓存线路仍可选择；首次无缓存时有内置备用入口。
- 网络请求遵循 HGhub 宿主当前代理。个人 IPA 中选择直连或日本 JPIP 后，本插件使用同一设置；插件本身没有代理账号或凭据。
- 分集 ID 不含签名和票据；播放地址按需重新解析，声明预览票有效期，支持宿主刷新。

## 使用边界

此版本仅实现游客浏览及网站正常开放的播放。网站返回试看时显示试看标签，试看长度、锁定画质及会员内容仍由服务器限制。未实现网站账号登录、会员购买、评论或云端收藏。

网站要求人工验证或拒绝请求时，插件返回明确错误，不自动处理验证码，不轮换身份。可在插件的站点线路中选其他已发布入口。网站改版可能需要更新插件。

`X-Preview-Token` 是网站签发的短时游客预览票，只在播放解析时取得，作为该媒体会话请求头交给宿主。遵循 HPP 静态媒体请求头模型，它会用于该会话的清单及引用资源；没有长期账号凭据，不把票据写入订阅、源码或日志。

## 验证

研究日期：2026-11-26；实现与验证日期：2026-11-27。候选与许可结论见 `research.json`。

使用 HGhub 官方 v0.0.5 基线的真实 Rust/QuickJS 宿主，测试入口为 `tests/native.mjs` 和 `tests/live.mjs`。先构建 HGhub 的 `dev_host`，设置 `DEV_HOST` 为其路径，再运行：

```bash
DEV_HOST=/absolute/path/to/dev_host node tests/native.mjs
DEV_HOST=/absolute/path/to/dev_host node tests/live.mjs
```

离线测试使用中性 HTML/JSON/HLS 夹具。只在内存中的测试副本中替换本机 HTTP 夹具地址，不改变分发文件的 HTTPS 限制。实网测试只读取公开页面、清单及正常游客密钥，不下载视频、音频分片或封面图片。

真实宿主通过不等同于 iPhone 安装、视频解码和折叠屏实机验收。测试结果在交付记录中单独说明。
