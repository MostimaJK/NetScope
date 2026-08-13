"""Serve the pre-built NetScope site locally and open it in a browser."""

from __future__ import annotations

import argparse
import contextlib
import http.server
import socket
import sys
import threading
import webbrowser
from pathlib import Path


ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
SITE_DIR = ROOT / "local-dist"


class LocalSiteHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, format_string, *args):
        # Keep the launcher window readable; only report errors.
        if args and str(args[1]).startswith(("4", "5")):
            super().log_message(format_string, *args)


def available_port(preferred: int) -> int:
    for port in range(preferred, preferred + 20):
        with contextlib.closing(socket.socket(socket.AF_INET, socket.SOCK_STREAM)) as probe:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
            return port
    raise RuntimeError("没有找到可用的本地端口")


def main() -> int:
    parser = argparse.ArgumentParser(description="启动 NetScope 本地版")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    if not (SITE_DIR / "local.html").exists():
        print("本地页面资源缺失，请重新构建 local-dist。", file=sys.stderr)
        return 1

    port = available_port(args.port)
    url = f"http://127.0.0.1:{port}/local.html"
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), LocalSiteHandler)

    print("=" * 54)
    print(" NetScope 本地网络质量测试")
    print(f" 地址：{url}")
    print(" 页面仅在本机开放；关闭此窗口即可停止。")
    print("=" * 54)

    if not args.no_browser:
        threading.Timer(0.45, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
