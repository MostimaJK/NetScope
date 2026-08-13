@echo off
chcp 65001 >nul
cd /d "%~dp0"
title NetScope 本地版

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 local_server.py
) else (
    where python >nul 2>nul
    if %errorlevel%==0 (
        python local_server.py
    ) else (
        echo 未找到 Python，请先安装 Python 3。
        pause
    )
)
