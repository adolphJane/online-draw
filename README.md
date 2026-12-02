# 签个吧

一个移动端优先的在线抽签应用。支持颜色、事件、数字、日期、人员、分组、是/否和自定义内容八种模式。发起者可以设置参与人数、结果是否允许重复，以及同一参与者能否多次抽取和每人次数上限，生成链接后邀请其他人参与。

参与者抽取后，在分享页即可查看自己的签面与当前全部参与记录；再次打开同一链接会恢复结果并显示最新记录。活动满员或结束后，持有分享链接的人也能查看整体结果。

## 本地体验

```bash
npm install
npm run dev
```

浏览器打开 `http://localhost:5173`。默认使用内存数据，无需提前配置数据库；服务重启后体验数据会清空。

## 使用 MySQL

复制 `.env.example` 为 `.env`，填写数据库连接，并设置：

```env
DB_MODE=mysql
```

应用启动时会执行幂等建表语句。新库需要当前数据库的 `CREATE`、`SELECT`、`INSERT`、`UPDATE` 权限；若从旧版本的抽签表升级，还需要 `ALTER` 权限。当前远程账号没有 `REFERENCES` 权限，因此表间关联由服务端事务维护。

## 构建与运行

```bash
npm run typecheck
npm run build
npm start
```

生产构建由 Fastify 在同一端口提供 API、Vue 静态文件和前端路由回退。

发布到域名子目录时，构建和运行使用同一个 `IDEPLOY_BASE_PATH`，例如 `/online-draw/`。iDeploy 会根据发布页面选择的路径自动传入；项目不再固定绑定某个目录。手动部署可执行：

```bash
docker build --build-arg IDEPLOY_BASE_PATH=/online-draw/ -t online-draw .
docker run -d --name online-draw --restart unless-stopped -p 8080:3000 --env IDEPLOY_BASE_PATH=/online-draw/ --env-file .env online-draw
```

若不设置该变量，应用在网站根路径 `/` 运行。更换目录需要重新构建镜像，以更新前端资源地址。

## 单镜像部署

```bash
docker build -t online-draw .
docker run -d --name online-draw --restart unless-stopped -p 8080:3000 --env-file .env online-draw
```

容器只运行一个 Node.js 进程，MySQL 使用外部数据库。
# online-draw
