# 个人信息聚合台 · 本地 M1

这是一个无后端的静态网页应用：HTML、CSS 和原生 ES Modules 直接在浏览器运行，数据保存在当前浏览器的 IndexedDB 中。

## 本地运行

```bash
python3 -m http.server 4173 --directory prototype
```

打开 <http://127.0.0.1:4173>。

## 数据

数据库名称为 `personal-information-hub`，包含 `items`、`goals`、`projects`、`milestones`、`relations`、`areas`、`settings` 七个业务仓库。

数据只存在于当前浏览器。清除站点数据会删除本地内容，请先在“设置 → 导出 JSON”保存备份。

导入备份会先校验版本和数据结构，再让用户确认替换；校验或事务失败时，现有数据保持不变。普通删除会进入回收站，可恢复。

## 测试

```bash
node --test prototype/tests/model.test.mjs prototype/tests/prototype.test.mjs
```

浏览器 QA 需要本机安装 Google Chrome，并使用项目提供的静态服务器脚本：

```bash
NODE_PATH=/Users/doria/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules \
python3 /Users/doria/.codex/skills/webapp-testing/scripts/with_server.py \
  --server "python3 -m http.server 4173 --directory prototype" \
  --port 4173 \
  -- node prototype/tests/browser-qa.cjs
```

## 本阶段不包含

AI 自动分类、历史文件批量导入、账户、云端数据库、端到端同步和第三方连接器。
