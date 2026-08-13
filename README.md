# NetScope

一个本地运行、无需登录的浏览器网络质量测试工具。

![NetScope](public/og.png)

## 功能

- 下载速度、上传速度
- 空载延迟、网络抖动和负载延迟
- `Mb/s` 与 `MB/s` 单位切换
- 网络质量评分和使用场景建议
- 当前设备最多 8 条历史记录与趋势图
- 深色响应式界面，支持桌面和移动浏览器
- 页面和测速历史均在本机运行及保存

## 普通用户

前往仓库右侧的 **Releases**，下载 `NetScope.exe`，双击运行即可。

- 仅支持 64 位 Windows 10/11。
- 不需要 Python、Node.js 或 ChatGPT 账号。
- 关闭程序的状态窗口即可停止本地服务。
- 测速需要联网连接 Cloudflare 测试节点。
- 未签名的 EXE 可能触发 Windows SmartScreen，可选择“更多信息 → 仍要运行”。

## 从源码运行

方式一：已安装 Python 3 时，双击 `start-local.bat`。仓库已包含构建好的 `local-dist`，不需要 Node.js。

方式二：开发前端。

```powershell
npm install
npm run dev
```

修改完成后生成本地静态资源：

```powershell
npm run build
```

## 打包 Windows EXE

```powershell
python -m pip install pyinstaller
python -m PyInstaller --noconfirm --clean --onefile --console --name NetScope --distpath dist-exe --workpath build-exe --add-data "local-dist;local-dist" local_server.py
```

成品位于 `dist-exe/NetScope.exe`。

## 测速说明

结果表示当前设备浏览器到 Cloudflare 测试节点之间的链路表现，适合判断当下的网络使用体验，不等同于运营商套餐的绝对理论上限。测试期间请暂时关闭 VPN，并避免其他设备或程序占用大量带宽。

## 隐私

测速历史通过浏览器 `localStorage` 保存在当前设备。项目没有账号系统，也不会把测速历史上传到项目自己的服务器。

## License

[MIT](LICENSE)
