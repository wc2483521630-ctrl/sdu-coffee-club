# 山东大学青春咖啡社：GitHub Pages 与在线打卡
`site/` 是网站文件，将**目录里的内容**放进独立仓库根目录。不要把项目密钥、投稿备份、原简历或内部通讯录放进仓库。`backend/setup.sql` 在**该社团专用**的 Supabase 项目 SQL 编辑器执行，不要复制到站点目录。当前配置没有连接线上项目；没有接通并跑完以下验收前，不要把它作为可投稿版本公布。

1. 在 Supabase 创建项目，执行 `backend/setup.sql`。在 Authentication 打开匿名登录，启用 Cloudflare Turnstile 验证。Turnstile 允许的主机名填实际 GitHub Pages 主机名；Turnstile secret 只填在 Supabase 控制台。
2. 编辑 `site/checkin-config.js`，填项目 HTTPS URL、公开 publishable key、Turnstile 公开 site key；**不要把 service-role key 或 Turnstile secret 放到网页**。
3. 上传 `site/`，用 GitHub Pages 的 `main` / `root` 发布；打卡入口为站点 URL 加 `#tasting`。正式分享二维码前，先在校园网络和手机流量上测试。
4. 内容审核：负责人从 Supabase 的 `coffee_checkins` 查看投稿；图片在私有存储桶 `coffee-checkins`。只把有公开同意且合适的记录改为 `published`，拒绝则改为 `rejected`。审核通过的标题、笔记和照片会在站点刷新时出现，无需改 HTML。原始照片、未通过记录和用户登录标识不会通过公共列表返回。管理员应在确认撤稿后切换状态并清理照片；此前已签发的图片地址可能继续有效至到期，公开传播过的副本无法保证收回。定期删除未完成提交的孤立文件，监控匿名账户和存储用量。
5. 上线验收：用普通浏览器发一条测试图文；用另一无痕窗口核对未审核前不可见，审核后可见；点一次「有帮助」，重复点击同一账户不加分；删除测试稿。JPEG／PNG／WebP 先由浏览器转成 JPEG 再上传，不保留原图元数据；支持匿名显示，评分可选。匿名登录身份随浏览器保存，不等于是校内身份校验。
