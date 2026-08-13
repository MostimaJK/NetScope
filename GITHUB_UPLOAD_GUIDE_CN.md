# 在另一台电脑上传 GitHub 与发布 Release

## 一、复制文件夹

将整个 `NetScope-GitHub-Release` 文件夹复制到另一台电脑。`release-assets/NetScope.exe` 是发布附件；该目录已经写入 `.gitignore`，不会进入源码仓库。

## 二、在 GitHub 新建空仓库

1. 登录 GitHub，点击右上角 **New repository**。
2. Repository name 填 `NetScope`。
3. 选择 Public 或 Private。
4. 不要勾选自动创建 README、License 或 `.gitignore`。
5. 点击 **Create repository**。

## 三、上传源码

在 `NetScope-GitHub-Release` 文件夹打开 PowerShell：

```powershell
git init -b main
git add .
git commit -m "Release NetScope v1.0.0"
git remote add origin https://github.com/你的用户名/NetScope.git
git push -u origin main
```

如果 Git 提示没有用户名和邮箱，先执行：

```powershell
git config --global user.name "你的 GitHub 用户名"
git config --global user.email "你的 GitHub 邮箱"
```

GitHub 现在不接受账号密码执行 Git Push。可以使用浏览器弹出的登录窗口、Personal Access Token，或 GitHub Desktop。

## 四、创建 GitHub Release

1. 打开仓库首页。
2. 点击右侧 **Releases** → **Create a new release**。
3. 点击 **Choose a tag**，输入 `v1.0.0`，选择创建新标签。
4. Release title 填 `NetScope v1.0.0`。
5. 将 `RELEASE_NOTES_v1.0.0.md` 的内容复制到说明框。
6. 把 `release-assets/NetScope.exe` 拖入附件区域。
7. 点击 **Publish release**。

## 五、上传后的检查

- README 中的界面图片能够正常显示。
- 仓库文件列表里没有 `release-assets`、`node_modules` 或构建缓存。
- Release 附件名称是 `NetScope.exe`。
- 下载 Release 附件后，检查文件大小约 9.9 MB。
- 可以在 PowerShell 校验文件：

```powershell
Get-FileHash .\NetScope.exe -Algorithm SHA256
```

正确校验值：

```text
7FA80FAA651525E31A973A7199B76A263A09AC772279BA295CFB7C711A74AD81
```

## 使用 GitHub Desktop（可选）

如果不熟悉命令行，可以在 GitHub Desktop 中选择 **Add an Existing Repository from your Local Drive**。如果提示当前目录不是仓库，选择 **create a repository**，然后 Publish repository。Release 仍然需要在 GitHub 网页中创建并上传 EXE。
