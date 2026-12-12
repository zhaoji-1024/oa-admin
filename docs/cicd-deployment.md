# OA 管理系统 CI/CD 部署指南

> 本文档基于实际搭建过程整理，包含每一步的命令、作用说明，以及真实踩过的坑。
>
> 适用环境：Ubuntu 22.04 + Nginx + GitHub Actions + Windows 本地开发。

---

## 目录

1. [最终效果与整体架构](#1-最终效果与整体架构)
2. [先理解几个概念](#2-先理解几个概念)
3. [阶段一：让服务器托管静态页面](#3-阶段一让服务器托管静态页面)
4. [阶段二：手工部署验证](#4-阶段二手动部署验证)
5. [阶段三：GitHub Actions 自动构建](#5-阶段三github-actions-自动构建)
6. [阶段四：自动部署上线](#6-阶段四自动部署上线)
7. [常见问题排查](#7-常见问题排查)
8. [日常运维与回滚](#8-日常运维与回滚)
9. [进阶：域名与 HTTPS](#9-进阶域名与-https)
10. [命令速查表](#10-命令速查表)
11. [验收清单](#11-验收清单)

---

## 1. 最终效果与整体架构

配置完成后，日常开发只需要三条命令：

```powershell
git add .
git commit -m "feat: 完成员工管理"
git push
```

推送后自动完成：

```text
本地 push
    ↓
GitHub 仓库
    ↓ 触发 workflow
GitHub Actions（云端的 Ubuntu 机器）
    ├─ 拉取代码
    ├─ 安装依赖
    ├─ 类型检查 + 构建（产出 dist/）
    └─ 通过 SSH + rsync 上传到服务器
              ↓
    云服务器 /var/www/oa-admin
              ↓
         Nginx（80 端口）
              ↓
        用户浏览器访问
```

关键设计：**构建在 GitHub 的机器上完成，服务器只负责存放静态文件**。

这样做的好处：

- 服务器不需要安装 Node.js、pnpm，节省内存
- 构建时不会占满服务器 CPU，网站不会卡顿
- 构建失败不会污染线上目录

---

## 2. 先理解几个概念

### 2.1 CI 和 CD 是什么

| 缩写 | 全称 | 含义 |
|---|---|---|
| CI | Continuous Integration | 每次提交代码后，自动安装依赖、检查类型、构建，尽早发现问题 |
| CD | Continuous Deployment | 构建通过后，自动把产物发布到服务器 |

GitHub Actions 是 GitHub 自带的 CI/CD 服务，公开仓库完全免费，私有仓库有免费额度。

### 2.2 为什么必须先把手工流程跑通

自动化的本质是「把已经验证过的手工命令，交给机器重复执行」。

如果手工都跑不通，自动化只会把错误藏进日志里，排查难度成倍增加。

所以部署分四步：

1. 服务器能托管静态页（手工）
2. 本地构建 + 手工上传能成功（手工）
3. 云端只做构建，不部署（自动）
4. 构建 + 部署全自动（自动）

### 2.3 为什么 Nginx 需要 `try_files`

Vue 项目用的是 **history 路由模式**（`createWebHistory`）。

浏览器访问 `/employee` 时，会真的向服务器请求 `/employee` 这个路径。但服务器上不存在这个文件，只有 `index.html`。

`try_files $uri $uri/ /index.html;` 的作用是：

```text
先找有没有同名文件  →  没有就找同名目录  →  还没有就返回 index.html
```

返回 `index.html` 后，Vue Router 接管，根据地址渲染对应页面。

**没有这行配置，刷新任何子页面都会 404。**

---

## 3. 阶段一：让服务器托管静态页面

目标：浏览器访问服务器 IP，能看到一个测试页面。

### 3.1 检查 80 端口是否被占用

```bash
ls -l /etc/nginx/sites-enabled/
sudo nginx -T 2>/dev/null | grep -E "server_name|listen|root"
```

命令说明：

| 命令 | 作用 |
|---|---|
| `ls -l /etc/nginx/sites-enabled/` | 列出已启用的站点配置（软链接） |
| `sudo nginx -T` | 打印 Nginx 的完整生效配置，包含所有 include 的文件 |
| `2>/dev/null` | 丢弃错误输出（没有权限的目录会产生警告） |
| `grep -E` | 用扩展正则筛出关键行 |

如果已经有别的站点在用 `server_name _`，两个站点会抢同一个默认入口，需要改用子路径或独立端口。

### 3.2 创建部署专用用户

```bash
sudo adduser deploy --disabled-password --gecos ""
```

参数说明：

| 参数 | 作用 |
|---|---|
| `adduser` | Ubuntu 封装过的用户创建命令，比 `useradd` 更友好 |
| `deploy` | 新用户名 |
| `--disabled-password` | 不设密码，只允许 SSH 密钥登录，避免密码被爆破 |
| `--gecos ""` | 跳过姓名、电话等交互提问，直接创建 |

验证：

```bash
id deploy
```

预期输出类似：

```text
uid=1001(deploy) gid=1001(deploy) groups=1001(deploy)
```

### 3.3 创建站点目录

```bash
sudo mkdir -p /var/www/oa-admin
sudo chown -R deploy:deploy /var/www/oa-admin
sudo chmod 755 /var/www/oa-admin
```

命令说明：

| 命令 | 作用 |
|---|---|
| `mkdir -p` | 递归创建目录，已存在也不报错 |
| `chown -R deploy:deploy` | 把目录及内部文件的所有者改为 `deploy`，`-R` 表示递归 |
| `chmod 755` | 属主可读写执行，其他用户可读可执行 |

为什么是 `755`：

- `deploy` 需要**写**权限，才能部署文件
- Nginx 的工作进程是 `www-data`，需要**读**权限才能对外提供文件
- `755` 同时满足两者，且不开放写权限给其他人

验证：

```bash
ls -ld /var/www/oa-admin
```

预期：

```text
drwxr-xr-x 2 deploy deploy 4096 ... /var/www/oa-admin
```

### 3.4 本地生成部署密钥

在**本地 PowerShell** 执行：

```powershell
ssh-keygen -t ed25519 -C "github-actions-deploy" -f $env:USERPROFILE\.ssh\oa_deploy -N '""'
```

参数说明：

| 参数 | 作用 |
|---|---|
| `-t ed25519` | 密钥算法，比 RSA 更短更安全，现代系统首选 |
| `-C "..."` | 注释，仅用于标识用途，会出现在公钥末尾 |
| `-f 路径` | 指定生成的文件名，这里是专用密钥，不覆盖个人密钥 |
| `-N '""'` | 空密码。CI 无法交互输入密码，必须无密码 |

生成两个文件：

```text
oa_deploy       ← 私钥，放进 GitHub Secrets，绝不外传
oa_deploy.pub   ← 公钥，放到服务器
```

### 3.5 把公钥装到服务器

在**本地 PowerShell** 执行（把 IP 换成你的服务器公网 IP）：

```powershell
Get-Content $env:USERPROFILE\.ssh\oa_deploy.pub | ssh ubuntu@服务器IP "sudo mkdir -p /home/deploy/.ssh && sudo tee /home/deploy/.ssh/authorized_keys > /dev/null"
```

命令说明：

| 部分 | 作用 |
|---|---|
| `Get-Content ...` | 读取本地公钥内容 |
| `\|` | 管道，把内容作为远程命令的标准输入 |
| `ssh ubuntu@IP "..."` | 以 ubuntu 用户登录服务器并执行引号内命令 |
| `mkdir -p` | 确保 `.ssh` 目录存在 |
| `tee 文件` | 把标准输入写入文件，同时输出到屏幕；`> /dev/null` 丢弃屏幕输出 |

回到**服务器**修正权限：

```bash
sudo chown -R deploy:deploy /home/deploy/.ssh
sudo chmod 700 /home/deploy/.ssh
sudo chmod 600 /home/deploy/.ssh/authorized_keys
sudo chmod 755 /home/deploy
```

为什么权限这么严格：SSH 规定私钥、`authorized_keys`、`.ssh` 目录如果对其他用户可读写，会**直接拒绝使用**，这是防止密钥被窃取的安全机制。

| 对象 | 权限 | 含义 |
|---|---|---|
| `.ssh` 目录 | 700 | 只有属主可进入 |
| `authorized_keys` | 600 | 只有属主可读写 |
| 用户家目录 | 755 | 其他用户可读，但不能写（可写会被 SSH 拒绝） |

### 3.6 验证密钥登录

在**本地 PowerShell**：

```powershell
ssh -i $env:USERPROFILE\.ssh\oa_deploy deploy@服务器IP "whoami && ls -ld /var/www/oa-admin"
```

参数说明：

| 参数 | 作用 |
|---|---|
| `-i 私钥路径` | 指定用哪把私钥认证 |
| `deploy@IP` | 登录用户和目标主机 |
| 引号内的命令 | 登录后立即执行，执行完就退出 |

预期输出：

```text
deploy
drwxr-xr-x 2 deploy deploy 4096 ... /var/www/oa-admin
```

### 3.7 配置 Nginx 站点

在**服务器**创建配置文件：

```bash
sudo tee /etc/nginx/sites-available/oa-admin > /dev/null <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name _;

    root /var/www/oa-admin;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|svg|ico|woff2?)$ {
        expires 7d;
        add_header Cache-Control "public, max-age=604800";
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
    }
}
EOF
```

命令与配置说明：

| 部分 | 作用 |
|---|---|
| `tee 文件 <<'EOF'` | 把 heredoc 中的多行内容写入文件，带引号的 `EOF` 表示不做变量替换 |
| `listen 80` | 监听 80 端口（HTTP） |
| `listen [::]:80` | 同时监听 IPv6 |
| `server_name _` | 匹配所有域名，没有域名时用这个兜底 |
| `root` | 网站文件根目录 |
| `index index.html` | 默认首页文件 |
| `try_files` | SPA 路由回退，见 2.3 节 |
| `expires 7d` | 静态资源让浏览器缓存 7 天，减少重复下载 |
| `location = /index.html` | `index.html` 不缓存，保证发版后立刻拿到新版本 |

启用站点并检查配置：

```bash
sudo ln -sf /etc/nginx/sites-available/oa-admin /etc/nginx/sites-enabled/oa-admin
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

命令说明：

| 命令 | 作用 |
|---|---|
| `ln -sf` | 创建软链接，`-s` 软链接，`-f` 已存在则覆盖 |
| `rm -f` | 删除默认站点，避免它抢占 `server_name _` |
| `nginx -t` | 只检查配置语法，不重载服务，**每次改完必跑** |
| `systemctl reload` | 平滑重载配置，不中断现有连接（`restart` 会短暂断连） |

看到以下输出才能继续：

```text
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

### 3.8 放测试页验证

```bash
sudo -u deploy bash -c 'echo "<h1>oa-admin deploy ok</h1>" > /var/www/oa-admin/index.html'
```

命令说明：

| 部分 | 作用 |
|---|---|
| `sudo -u deploy` | 以 deploy 用户身份执行，保证文件属主正确 |
| `bash -c '...'` | 执行引号内的完整命令 |
| `>` | 覆盖写入文件 |

浏览器访问 `http://服务器IP`，看到 `oa-admin deploy ok` 即阶段一完成。

**提醒**：这一步用 `sudo -u deploy` 而不是 `sudo`，就是为了避免文件变成 root 所有。后面 CI 部署失败的常见原因就是属主被改成了 root。

---

## 4. 阶段二：手工部署验证

目标：把真实项目传到服务器，确认线上能正常使用。

### 4.1 本地构建

```powershell
cd e:\赵吉\web-train\xiaozhao-reading\oa-admin
pnpm build
```

`build` 脚本内容（见 `package.json`）：

```text
run-p type-check "build-only {@}" --
```

含义：并行执行「类型检查」和「构建」。类型有错会直接失败，相当于免费的质量门禁。

### 4.2 检查产物

```powershell
dir dist
```

预期结构：

```text
dist/
├─ assets/        # js、css、字体等带哈希的文件
├─ favicon.ico
└─ index.html
```

`index.html` 中的资源路径应以 `/assets/...` 开头（绝对路径），对应根路径部署。

### 4.3 上传到服务器临时目录

```powershell
scp -i $env:USERPROFILE\.ssh\oa_deploy -r .\dist deploy@服务器IP:/tmp/oa-admin-dist
```

参数说明：

| 参数 | 作用 |
|---|---|
| `-i` | 指定私钥 |
| `-r` | 递归复制目录 |
| `.\dist` | 本地源路径，复制的是整个目录 |
| `deploy@IP:/tmp/oa-admin-dist` | 远程目标路径 |

为什么不直接 `scp dist\*`：**PowerShell 不会替 `scp` 展开通配符**，`dist\*` 会原样传给 scp 导致找不到文件。上传整个目录更可靠。

### 4.4 服务器上替换文件

在**服务器**执行：

```bash
find /var/www/oa-admin -mindepth 1 -delete
cp -r /tmp/oa-admin-dist/. /var/www/oa-admin/
rm -rf /tmp/oa-admin-dist
```

命令说明：

| 命令 | 作用 |
|---|---|
| `find ... -mindepth 1 -delete` | 删除目录内所有内容，但保留目录本身（`-mindepth 1` 排除目录自身） |
| `cp -r 源/. 目标/` | 复制目录内的内容；末尾的 `/.` 是关键，表示复制内容而非目录本身 |
| `rm -rf` | 递归强制删除临时目录 |

为什么先清空：旧版本带哈希的 `index-abc123.js` 不会被同名覆盖，会一直堆积。先清空再写入，保证服务器和本地完全一致。

这也是后面 `rsync --delete` 的等价动作。

### 4.5 检查权限

```bash
ls -l /var/www/oa-admin
ls -l /var/www/oa-admin/assets | head
```

预期：

- 文件 `-rw-r--r--`（644）
- 目录 `drwxr-xr-x`（755）
- 属主 `deploy`

权限不对会返回 403，修正命令：

```bash
sudo chown -R deploy:deploy /var/www/oa-admin
sudo find /var/www/oa-admin -type d -exec chmod 755 {} \;
sudo find /var/www/oa-admin -type f -exec chmod 644 {} \;
```

命令说明：

| 部分 | 作用 |
|---|---|
| `find ... -type d -exec chmod 755 {} \;` | 对所有目录执行 chmod |
| `-type f` | 只针对普通文件 |
| `{}` | 占位符，代表 find 找到的每个路径 |
| `\;` | 结束 `-exec`，分号需转义 |

### 4.6 浏览器验证

| 测试项 | 操作 | 预期 |
|---|---|---|
| 首页 | 访问 `/` | 跳转到 `/dashboard` |
| 菜单 | 点击侧边栏 | 页面正常切换 |
| **刷新子路由** | 在 `/employee` 按 F5 | 正常显示，不 404 |
| 静态资源 | F12 → Network | js/css 全部 200 |
| 强刷 | Ctrl + F5 | 仍是最新版本 |

---

## 5. 阶段三：GitHub Actions 自动构建

目标：push 后 GitHub 自动构建，先不部署。

### 5.1 创建 workflow

文件路径：

```text
.github/workflows/build.yml
```

```yaml
name: Build

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          version: 11

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Type check and build
        run: pnpm build

      - name: Upload dist
        uses: actions/upload-artifact@v4
        with:
          name: dist
          path: dist
          retention-days: 7
```

关键点说明：

| 配置 | 作用 |
|---|---|
| `on.push.branches: [main]` | 只有推送到 main 才触发 |
| `workflow_dispatch` | 允许在 GitHub 页面手动点按钮运行 |
| `runs-on: ubuntu-latest` | 使用 GitHub 提供的临时 Ubuntu 机器 |
| `pnpm/action-setup` **在** `setup-node` **之前** | `cache: pnpm` 依赖 pnpm 已安装，顺序反了会报错 |
| `--frozen-lockfile` | 锁文件与 package.json 不一致时直接失败，保证依赖一致 |
| `upload-artifact@v4` | 把构建产物打包，可在运行页面下载检查 |

### 5.2 提交并观察

```powershell
git add .github
git commit -m "ci: 添加 GitHub Actions 构建流水线"
git push
```

在 GitHub 仓库的 **Actions** 标签页可以看到运行记录，全部步骤变绿即成功。

在运行详情页最底部的 **Artifacts** 区域下载 `dist`，解压后应与本地 `dist` 结构一致。

> 注意：Artifacts 只在**运行详情页**底部，不在任务日志页。

---

## 6. 阶段四：自动部署上线

目标：push 后自动构建并更新线上网站。

### 6.1 配置 Secrets

路径：仓库 → `Settings` → `Secrets and variables` → `Actions` → `New repository secret`

| Name | 值 |
|---|---|
| `SSH_HOST` | 服务器公网 IP |
| `SSH_USER` | `deploy` |
| `SSH_PORT` | `22` |
| `SSH_PRIVATE_KEY` | 私钥 `oa_deploy` 的完整内容 |

获取私钥内容（本地 PowerShell）：

```powershell
Get-Content $env:USERPROFILE\.ssh\oa_deploy | Set-Clipboard
```

必须包含首尾两行：

```text
-----BEGIN OPENSSH PRIVATE KEY-----
...
-----END OPENSSH PRIVATE KEY-----
```

**私钥只能放在 Secrets 里，不能提交到仓库，也不要发给任何人。**

### 6.2 合并 workflow

把 `build.yml` 改名为 `deploy.yml` 并替换内容，避免两个文件同时触发重复构建。

```powershell
git mv .github/workflows/build.yml .github/workflows/deploy.yml
```

完整内容：

```yaml
name: Deploy

on:
  push:
    branches: [main]
  workflow_dispatch:

concurrency:
  group: deploy-production
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          version: 11

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Type check and build
        run: pnpm build

      - name: Setup SSH
        env:
          SSH_HOST: ${{ secrets.SSH_HOST }}
          SSH_PORT: ${{ secrets.SSH_PORT }}
          SSH_PRIVATE_KEY: ${{ secrets.SSH_PRIVATE_KEY }}
        run: |
          mkdir -p ~/.ssh
          printf '%s\n' "$SSH_PRIVATE_KEY" > ~/.ssh/deploy_key
          chmod 600 ~/.ssh/deploy_key
          ssh-keyscan -p "$SSH_PORT" -H "$SSH_HOST" >> ~/.ssh/known_hosts 2>/dev/null

      - name: Deploy via rsync
        env:
          SSH_HOST: ${{ secrets.SSH_HOST }}
          SSH_USER: ${{ secrets.SSH_USER }}
          SSH_PORT: ${{ secrets.SSH_PORT }}
        run: |
          rsync -rlptz --delete \
            -e "ssh -i ~/.ssh/deploy_key -p $SSH_PORT -o StrictHostKeyChecking=yes" \
            dist/ "$SSH_USER@$SSH_HOST:/var/www/oa-admin/"
```

关键配置说明：

| 配置 | 作用 |
|---|---|
| `concurrency` | 同一时间只允许一个部署，新的 push 会取消正在跑的旧任务，避免交叉覆盖 |
| `printf '%s\n'` | 按原样输出私钥并补一个换行，避免 `echo` 吞掉特殊字符 |
| `chmod 600` | 私钥权限必须严格，否则 SSH 拒绝使用 |
| `ssh-keyscan` | 预先把服务器指纹写入 `known_hosts`，避免首次连接交互确认 |
| `-H` | 对主机名做哈希存储 |
| `StrictHostKeyChecking=yes` | 严格校验主机指纹，防止中间人攻击 |

`rsync` 参数说明：

| 参数 | 含义 |
|---|---|
| `-r` | 递归 |
| `-l` | 保留软链接 |
| `-p` | 保留权限 |
| `-t` | 保留修改时间 |
| `-z` | 传输时压缩 |
| `--delete` | 删除目标目录中源目录没有的文件 |

**为什么不用 `-a`**：`-a` 等价于 `-rlptgoD`，其中 `-o`（属主）和 `-g`（属组）需要 root 权限。CI 用 `deploy` 用户登录，会报：

```text
rsync: failed to set times ... Operation not permitted
```

去掉 `-o -g` 后，rsync 只改内容、权限和时间，`deploy` 用户完全够用。

### 6.3 推送并验证

```powershell
git add .github
git commit -m "ci: push 后自动构建并部署到服务器"
git push
```

Actions 中看到 7 个步骤全部变绿后，浏览器强刷服务器 IP，确认页面更新。

---

## 7. 常见问题排查

### 7.1 `kex_exchange_identification: Connection closed by remote host`

**场景**：本地 `git push` 时报错。

**含义**：TCP 连接建立了，但 SSH 握手阶段被对端关闭。

**常见原因**：

1. 网络对 22 端口干扰（国内访问 GitHub 最常见）
2. 短时间大量连接被 GitHub 限流
3. 代理软件干扰

**判断方法**：

```powershell
ssh -T -p 443 git@ssh.github.com
```

如果返回 `Hi 用户名! You've successfully authenticated`，说明密钥没问题，只是 22 端口不通。

**解决**：创建 `C:\Users\用户名\.ssh\config`：

```text
Host github.com
  HostName ssh.github.com
  Port 443
  User git
  ServerAliveInterval 30
  ServerAliveCountMax 3
```

之后所有对 `github.com` 的 SSH 访问都会走 443 端口，`git remote` 不需要修改。

### 7.2 `rsync: failed to set times ... Operation not permitted`

**场景**：Actions 的 Deploy 步骤失败。

**原因**：目标目录里有 root 所有的文件，`deploy` 用户无权修改时间戳。通常是之前手工部署时用了 `sudo cp`。

**解决**：

```bash
sudo chown -R deploy:deploy /var/www/oa-admin
```

同时把 rsync 参数从 `-a` 改为 `-rlptz`，避免再尝试修改属主。

### 7.3 `Permission denied (publickey)`

| 可能原因 | 排查 |
|---|---|
| Secret 里的私钥不完整 | 检查是否包含 BEGIN/END 两行 |
| 公钥没装到正确用户 | 确认写进了 `/home/deploy/.ssh/authorized_keys` |
| 密钥有密码 | 重新生成无密码密钥 |
| 文件权限过宽 | `.ssh` 700，`authorized_keys` 600 |

服务器端日志能给出精确原因：

```bash
sudo tail -n 30 /var/log/auth.log
```

### 7.4 403 Forbidden

```bash
ls -l /var/www/oa-admin
```

- 文件不是 644 或目录不是 755 → 用 `find ... -exec chmod` 修正
- 属主不是 deploy → `chown -R deploy:deploy`
- `index.html` 不存在 → 部署没成功

### 7.5 刷新子页面 404

Nginx 缺少回退配置。检查：

```bash
sudo nginx -T | grep try_files
```

应包含：

```nginx
try_files $uri $uri/ /index.html;
```

### 7.6 Actions 报 `ERR_PNPM_OUTDATED_LOCKFILE`

本地 `pnpm-lock.yaml` 和 `package.json` 不一致。

```powershell
pnpm install
git add pnpm-lock.yaml
git commit -m "chore: 更新锁文件"
git push
```

### 7.7 Actions 报 `pnpm: command not found`

workflow 中 `pnpm/action-setup` 缺失，或写在了 `setup-node` 之后。顺序必须是先 pnpm 再 node。

### 7.8 部署成功但页面没变化

| 原因 | 处理 |
|---|---|
| 浏览器缓存 | Ctrl + F5 强刷 |
| 推送的不是 main 分支 | `git branch --show-current` |
| 构建用了旧缓存 | 检查 Actions 运行的是哪个 commit |
| 部署目录不对 | 服务器上 `ls -l /var/www/oa-admin` 看时间戳 |

---

## 8. 日常运维与回滚

### 8.1 日常开发流程

```powershell
git status
git add .
git commit -m "feat: 新增请假审批"
git push
```

推送后 1 分钟左右上线，可在 Actions 页面查看进度。

### 8.2 回滚方式

**方式一：代码回滚（推荐）**

```powershell
git log --oneline -5
git revert <坏提交的哈希>
git push
```

`revert` 会生成一个新提交，把改动反向抵消，然后自动触发一次重新部署。历史记录完整，适合团队协作。

**方式二：重跑历史任务**

Actions 的 `Re-run all jobs` 只能重跑**同一次提交**，不能回到更早的版本，所以不能用来回滚。

**方式三：保留历史版本目录（进阶）**

把静态文件放成多版本，用软链接切换：

```text
/var/www/oa-admin/
├─ releases/
│  ├─ 20261203-101500/
│  ├─ 20261203-143000/
│  └─ 20261204-090000/
└─ current -> releases/20261204-090000
```

Nginx 的 `root` 指向 `/var/www/oa-admin/current`。回滚只需重建软链接，秒级生效。

学习阶段先用方式一即可。

### 8.3 查看部署日志

- **构建日志**：GitHub → Actions → 选一次运行 → 点步骤展开
- **Nginx 日志**：`sudo tail -f /var/log/nginx/access.log`、`error.log`
- **SSH 登录日志**：`sudo tail -f /var/log/auth.log`（排查密钥问题）

### 8.4 安全约定

- 部署密钥只用于 CI，不用于日常登录
- 私钥只存在于 GitHub Secrets，绝不进仓库
- 不用 root 部署，`deploy` 用户权限刚好够用
- 服务器防火墙只开放必要端口（22、80、443）
- 怀疑私钥泄露：服务器删除对应公钥 → 重新生成密钥 → 更新 Secret

---

## 9. 进阶：域名与 HTTPS

当前用 IP 访问，后续买了域名并备案通过后：

### 9.1 域名解析

在域名服务商添加 A 记录：

```text
主机记录  @      记录类型 A    记录值 服务器公网IP
主机记录  www    记录类型 A    记录值 服务器公网IP
```

### 9.2 修改 Nginx 配置

把 `server_name _;` 改成你的域名：

```nginx
server_name example.com www.example.com;
```

重载：

```bash
sudo nginx -t && sudo systemctl reload nginx
```

### 9.3 申请免费证书

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com
```

certbot 会自动：

- 申请 Let's Encrypt 免费证书
- 修改 Nginx 配置，加入 443 监听和证书路径
- 自动把 HTTP 重定向到 HTTPS

证书 90 天有效，certbot 会自动续期，可用 `sudo certbot renew --dry-run` 测试。

### 9.4 前端访问后端

前后端同域名时，Nginx 增加反向代理：

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3000/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

前端把接口地址配置成 `/api` 即可，同域访问不存在跨域问题。

后端用 PM2 守护：

```bash
sudo npm install -g pm2
pm2 start dist/main.js --name oa-server
pm2 save
pm2 startup
```

---

## 10. 命令速查表

### 服务器端

| 命令 | 作用 |
|---|---|
| `id deploy` | 查看用户信息 |
| `ls -ld 目录` | 查看目录属主和权限 |
| `chown -R deploy:deploy 路径` | 递归修改属主 |
| `chmod 755 目录` | 目录：属主读写执行，其他人读执行 |
| `chmod 644 文件` | 文件：属主读写，其他人只读 |
| `find 路径 -mindepth 1 -delete` | 清空目录内容 |
| `find 路径 -type d -exec chmod 755 {} \;` | 批量设置目录权限 |
| `nginx -t` | 检查配置语法 |
| `systemctl reload nginx` | 平滑重载 |
| `systemctl status nginx` | 查看服务状态 |
| `nginx -T \| grep try_files` | 查看生效配置中的指定项 |
| `tail -f /var/log/nginx/error.log` | 实时看错误日志 |
| `tail -n 30 /var/log/auth.log` | 查看最近的登录记录 |

### 本地端

| 命令 | 作用 |
|---|---|
| `ssh-keygen -t ed25519 -f 路径 -N '""'` | 生成无密码密钥 |
| `ssh -i 私钥 user@ip "命令"` | 用指定密钥登录并执行命令 |
| `ssh -T git@github.com` | 测试 GitHub SSH 认证 |
| `scp -i 私钥 -r 目录 user@ip:目标` | 递归上传目录 |
| `git status` | 查看工作区状态 |
| `git log --oneline -5` | 查看最近 5 条提交 |
| `git remote -v` | 查看远程仓库地址 |
| `git revert 哈希` | 生成反向提交，用于回滚 |

### rsync

| 参数 | 含义 |
|---|---|
| `-r` | 递归目录 |
| `-l` | 保留软链接 |
| `-p` | 保留权限 |
| `-t` | 保留时间 |
| `-z` | 压缩传输 |
| `--delete` | 删除目标中多余文件 |
| `-e "ssh ..."` | 指定远程 shell 及参数 |

---

## 11. 验收清单

### 阶段一

- [ ] `deploy` 用户创建成功
- [ ] `/var/www/oa-admin` 属主为 `deploy`
- [ ] `ssh -i oa_deploy deploy@IP` 能登录
- [ ] `nginx -t` 通过
- [ ] 浏览器访问 IP 能看到测试页

### 阶段二

- [ ] 本地 `pnpm build` 成功
- [ ] 上传后浏览器能看到真实页面
- [ ] 刷新 `/employee` 不 404
- [ ] F12 无资源 404

### 阶段三

- [ ] push 后 Actions 自动运行
- [ ] 所有步骤绿色
- [ ] 能下载 dist 产物

### 阶段四

- [ ] 4 个 Secrets 配置完成
- [ ] push 后自动部署成功
- [ ] 强刷页面看到新内容
- [ ] 连续 push 两次，旧任务被自动取消

### 安全

- [ ] 私钥未提交到仓库
- [ ] 服务器使用 `deploy` 而非 root
- [ ] 防火墙仅开放必要端口
- [ ] `.env` 等敏感文件已在 `.gitignore` 中

---

## 附：完整 workflow 文件

最终使用的 `.github/workflows/deploy.yml`：

```yaml
name: Deploy

on:
  push:
    branches: [main]
  workflow_dispatch:

concurrency:
  group: deploy-production
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          version: 11

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Type check and build
        run: pnpm build

      - name: Setup SSH
        env:
          SSH_HOST: ${{ secrets.SSH_HOST }}
          SSH_PORT: ${{ secrets.SSH_PORT }}
          SSH_PRIVATE_KEY: ${{ secrets.SSH_PRIVATE_KEY }}
        run: |
          mkdir -p ~/.ssh
          printf '%s\n' "$SSH_PRIVATE_KEY" > ~/.ssh/deploy_key
          chmod 600 ~/.ssh/deploy_key
          ssh-keyscan -p "$SSH_PORT" -H "$SSH_HOST" >> ~/.ssh/known_hosts 2>/dev/null

      - name: Deploy via rsync
        env:
          SSH_HOST: ${{ secrets.SSH_HOST }}
          SSH_USER: ${{ secrets.SSH_USER }}
          SSH_PORT: ${{ secrets.SSH_PORT }}
        run: |
          rsync -rlptz --delete \
            -e "ssh -i ~/.ssh/deploy_key -p $SSH_PORT -o StrictHostKeyChecking=yes" \
            dist/ "$SSH_USER@$SSH_HOST:/var/www/oa-admin/"
```
