"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Phase = "idle" | "latency" | "download" | "upload" | "done" | "error";
type Unit = "Mb/s" | "MB/s";
type Result = {
  id: number;
  date: string;
  download: number;
  upload: number;
  ping: number;
  jitter: number;
  loadedLatency: number;
};

const DOWNLOAD_URL = "https://speed.cloudflare.com/__down";
const UPLOAD_URL = "https://speed.cloudflare.com/__up";

const phaseCopy: Record<Phase, { eyebrow: string; label: string }> = {
  idle: { eyebrow: "网络质量测试", label: "准备就绪" },
  latency: { eyebrow: "正在测试", label: "测量延迟" },
  download: { eyebrow: "正在测试", label: "下载速度" },
  upload: { eyebrow: "正在测试", label: "上传速度" },
  done: { eyebrow: "测试完成", label: "网络评分" },
  error: { eyebrow: "连接异常", label: "测试未完成" },
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function convert(value: number, unit: Unit) {
  return unit === "MB/s" ? value / 8 : value;
}

function formatSpeed(value: number, unit: Unit) {
  const converted = convert(value, unit);
  return converted >= 100 ? converted.toFixed(0) : converted.toFixed(1);
}

async function ping(signal: AbortSignal) {
  const started = performance.now();
  const response = await fetch(`${DOWNLOAD_URL}?bytes=0&t=${Date.now()}-${Math.random()}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("测速节点暂时无法响应");
  await response.arrayBuffer();
  return performance.now() - started;
}

async function transferDownload(bytes: number, connections: number, signal: AbortSignal) {
  const started = performance.now();
  await Promise.all(
    Array.from({ length: connections }, async (_, index) => {
      const response = await fetch(`${DOWNLOAD_URL}?bytes=${bytes}&t=${Date.now()}-${index}-${Math.random()}`, {
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error("下载测试失败");
      await response.arrayBuffer();
    }),
  );
  const seconds = (performance.now() - started) / 1000;
  return { mbps: (bytes * connections * 8) / seconds / 1_000_000, duration: seconds };
}

async function transferUpload(bytes: number, connections: number, signal: AbortSignal) {
  const body = new Uint8Array(bytes);
  crypto.getRandomValues(body.subarray(0, Math.min(body.length, 65_536)));
  const started = performance.now();
  await Promise.all(
    Array.from({ length: connections }, async () => {
      const response = await fetch(`${UPLOAD_URL}?t=${Date.now()}-${Math.random()}`, {
        method: "POST",
        body,
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error("上传测试失败");
      await response.text();
    }),
  );
  const seconds = (performance.now() - started) / 1000;
  return { mbps: (bytes * connections * 8) / seconds / 1_000_000, duration: seconds };
}

function scoreFor(result: Result | null) {
  if (!result) return { score: 0, word: "--", detail: "完成测试后查看网络质量" };
  let score = 100;
  if (result.download < 100) score -= 8;
  if (result.download < 30) score -= 18;
  if (result.upload < 20) score -= 10;
  if (result.upload < 5) score -= 14;
  if (result.ping > 40) score -= 10;
  if (result.ping > 100) score -= 15;
  if (result.jitter > 15) score -= 12;
  if (result.loadedLatency > 100) score -= 14;
  score = Math.max(12, score);
  return {
    score,
    word: score >= 90 ? "优秀" : score >= 75 ? "良好" : score >= 55 ? "一般" : "需改善",
    detail: score >= 90 ? "适合 4K 视频、游戏与视频会议" : score >= 75 ? "足以满足多数日常使用场景" : "建议检查 Wi-Fi 信号与后台占用",
  };
}

function Gauge({ value, unit, phase, score }: { value: number; unit: string; phase: Phase; score: number }) {
  const maximum = phase === "done" ? 100 : Math.max(100, value <= 100 ? 100 : value <= 500 ? 500 : 1000);
  const progress = phase === "idle" || phase === "error" ? 0.02 : Math.min(value / maximum, 1);
  const degrees = Math.max(8, progress * 270);

  return (
    <div className={`gauge ${phase !== "idle" && phase !== "done" ? "is-testing" : ""}`}>
      <div className="gauge-orbit orbit-one" />
      <div className="gauge-orbit orbit-two" />
      <div className="gauge-face" style={{ "--gauge-deg": `${degrees}deg` } as React.CSSProperties}>
        <div className="gauge-inner">
          <span className="gauge-status">{phaseCopy[phase].label}</span>
          <strong>{phase === "idle" || phase === "error" ? "--" : Math.round(value)}</strong>
          <span className="gauge-unit">{phase === "done" ? "分" : unit}</span>
        </div>
      </div>
      <span className="tick tick-a">0</span>
      <span className="tick tick-b">{Math.round(maximum / 2)}</span>
      <span className="tick tick-c">{maximum}</span>
      {phase === "done" && <span className="gauge-score-label">综合网络质量 · {score} 分</span>}
    </div>
  );
}

function MiniChart({ results, unit }: { results: Result[]; unit: Unit }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.scale(ratio, ratio);
    context.clearRect(0, 0, width, height);

    const points = [...results].reverse().slice(-8);
    const max = Math.max(20, ...points.flatMap((item) => [convert(item.download, unit), convert(item.upload, unit)]));
    context.strokeStyle = "rgba(255,255,255,.08)";
    context.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((line) => {
      context.beginPath(); context.moveTo(0, height * line); context.lineTo(width, height * line); context.stroke();
    });

    const draw = (key: "download" | "upload", color: string) => {
      if (!points.length) return;
      context.beginPath();
      context.strokeStyle = color;
      context.lineWidth = 2.5;
      context.lineJoin = "round";
      context.lineCap = "round";
      points.forEach((item, index) => {
        const x = points.length === 1 ? width / 2 : (index / (points.length - 1)) * width;
        const y = height - (convert(item[key], unit) / max) * (height - 12) - 6;
        if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
      });
      context.stroke();
    };
    draw("download", "#38d7ff");
    draw("upload", "#a67cff");
  }, [results, unit]);

  return <canvas ref={canvasRef} className="history-chart" aria-label="最近测速趋势图" />;
}

export function SpeedTestApp() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [unit, setUnit] = useState<Unit>("Mb/s");
  const [liveValue, setLiveValue] = useState(0);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);
  const [error, setError] = useState("");
  const [showDetails, setShowDetails] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const unitRef = useRef(unit);
  unitRef.current = unit;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("netscope-history") || "[]") as Result[];
      setHistory(saved.slice(0, 8));
      const savedUnit = localStorage.getItem("netscope-unit");
      if (savedUnit === "MB/s") setUnit("MB/s");
    } catch { /* device-local history is optional */ }
  }, []);

  const quality = useMemo(() => scoreFor(result), [result]);
  const currentGaugeValue = phase === "done" ? quality.score : liveValue;

  const cancelTest = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("idle");
    setLiveValue(0);
    setProgress(0);
    setError("");
  }, []);

  const startTest = useCallback(async () => {
    if (["latency", "download", "upload"].includes(phase)) {
      cancelTest();
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;
    setError("");
    setResult(null);
    setPhase("latency");
    setProgress(5);
    setLiveValue(0);
    let probing = false;

    try {
      await ping(signal); // warm up DNS/TLS and exclude it from the result
      const latencyPoints: number[] = [];
      for (let index = 0; index < 7; index += 1) {
        latencyPoints.push(await ping(signal));
        setLiveValue(median(latencyPoints));
        setProgress(8 + index * 3);
      }
      const measuredPing = median(latencyPoints);
      const measuredJitter = average(latencyPoints.slice(1).map((point, index) => Math.abs(point - latencyPoints[index])));

      setPhase("download");
      setProgress(32);
      const loadedPoints: number[] = [];
      probing = true;
      const probePromise = (async () => {
        while (probing && !signal.aborted) {
          try { loadedPoints.push(await ping(signal)); } catch { break; }
          await new Promise((resolve) => setTimeout(resolve, 180));
        }
      })();

      const downloadResults: number[] = [];
      for (const [bytes, connections] of [[1_000_000, 2], [4_000_000, 3], [8_000_000, 4]]) {
        const sample = await transferDownload(bytes, connections, signal);
        downloadResults.push(sample.mbps);
        setLiveValue(convert(sample.mbps, unitRef.current));
        setProgress((value) => Math.min(63, value + 11));
        if (sample.duration > 3.5) break;
      }
      const download = Math.max(...downloadResults);

      setPhase("upload");
      setProgress(69);
      const uploadResults: number[] = [];
      for (const [bytes, connections] of [[500_000, 2], [2_000_000, 3], [4_000_000, 4]]) {
        const sample = await transferUpload(bytes, connections, signal);
        uploadResults.push(sample.mbps);
        setLiveValue(convert(sample.mbps, unitRef.current));
        setProgress((value) => Math.min(94, value + 9));
        if (sample.duration > 3.5) break;
      }
      probing = false;
      await probePromise;

      const completed: Result = {
        id: Date.now(),
        date: new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date()),
        download,
        upload: Math.max(...uploadResults),
        ping: measuredPing,
        jitter: measuredJitter,
        loadedLatency: loadedPoints.length ? median(loadedPoints) : measuredPing,
      };
      setResult(completed);
      setPhase("done");
      setProgress(100);
      setLiveValue(0);
      setHistory((current) => {
        const next = [completed, ...current].slice(0, 8);
        localStorage.setItem("netscope-history", JSON.stringify(next));
        return next;
      });
    } catch (caught) {
      probing = false;
      if (signal.aborted) return;
      setError(caught instanceof Error ? caught.message : "无法连接测速节点，请稍后重试");
      setPhase("error");
      setProgress(0);
    } finally {
      abortRef.current = null;
    }
  }, [cancelTest, phase]);

  const switchUnit = () => {
    const next = unit === "Mb/s" ? "MB/s" : "Mb/s";
    setUnit(next);
    localStorage.setItem("netscope-unit", next);
    if (phase === "download" || phase === "upload") {
      setLiveValue((value) => next === "MB/s" ? value / 8 : value * 8);
    }
  };

  const isTesting = ["latency", "download", "upload"].includes(phase);
  const connection = typeof navigator !== "undefined" ? (navigator as Navigator & { connection?: { effectiveType?: string } }).connection : undefined;

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <nav className="topbar" aria-label="主导航">
        <a className="brand" href="#top" aria-label="NetScope 首页"><span className="brand-mark">N</span><span>NetScope</span></a>
        <div className="nav-meta">
          <span className="node-status"><i /> 测试节点 · 自动就近</span>
          <button className="unit-toggle" type="button" role="switch" aria-checked={unit === "MB/s"} onClick={switchUnit}>
            <span className={unit === "Mb/s" ? "active" : ""}>Mb/s</span>
            <i><b /></i>
            <span className={unit === "MB/s" ? "active" : ""}>MB/s</span>
          </button>
        </div>
      </nav>

      <section className="hero" id="top">
        <div className="hero-copy">
          <span className="kicker"><i /> 浏览器网络质量诊断</span>
          <h1>速度只是开始，<br /><em>体验</em>才是答案。</h1>
          <p>一次测试，看懂网速、响应和稳定性。数据只在你的浏览器中计算，历史记录保存在当前设备。</p>
          <div className="hero-notes"><span>无需安装</span><span>约 30 秒</span><span>预计使用 30–80 MB 流量</span></div>
        </div>

        <div className="test-stage" aria-live="polite">
          <span className="stage-eyebrow">{phaseCopy[phase].eyebrow}</span>
          <Gauge value={currentGaugeValue} unit={phase === "latency" ? "ms" : unit} phase={phase} score={quality.score} />
          <div className="test-action">
            <button className={`start-button ${isTesting ? "cancel" : ""}`} type="button" onClick={startTest}>
              <span>{isTesting ? "×" : "↗"}</span>
              {isTesting ? "取消测试" : phase === "done" || phase === "error" ? "再次测试" : "开始测试"}
            </button>
            {isTesting && <div className="progress-track"><i style={{ width: `${progress}%` }} /></div>}
            {phase === "idle" && <small>建议关闭 VPN 和占用带宽的应用</small>}
            {phase === "error" && <small className="error-copy">{error}</small>}
            {phase === "done" && <small>{quality.word} · {quality.detail}</small>}
          </div>
        </div>
      </section>

      <section className="metrics" aria-label="测速结果">
        <article className="metric-card cyan">
          <div className="metric-top"><span className="metric-icon">↓</span><span>下载速度</span><i>DOWNLOAD</i></div>
          <strong>{result ? formatSpeed(result.download, unit) : "--"}<small>{unit}</small></strong>
          <p>影响视频、网页与文件下载</p>
        </article>
        <article className="metric-card violet">
          <div className="metric-top"><span className="metric-icon">↑</span><span>上传速度</span><i>UPLOAD</i></div>
          <strong>{result ? formatSpeed(result.upload, unit) : "--"}<small>{unit}</small></strong>
          <p>影响直播、云盘与视频会议</p>
        </article>
        <article className="metric-card warm">
          <div className="metric-top"><span className="metric-icon">⌁</span><span>空载延迟</span><i>LATENCY</i></div>
          <strong>{result ? result.ping.toFixed(0) : "--"}<small>ms</small></strong>
          <p>越低，操作响应越及时</p>
        </article>
        <article className="metric-card green">
          <div className="metric-top"><span className="metric-icon">≈</span><span>网络抖动</span><i>JITTER</i></div>
          <strong>{result ? result.jitter.toFixed(1) : "--"}<small>ms</small></strong>
          <p>越低，语音和游戏越稳定</p>
        </article>
      </section>

      <section className="insights-grid">
        <article className="panel quality-panel">
          <div className="panel-heading"><div><span className="section-kicker">连接诊断</span><h2>不止看带宽</h2></div><span className="connection-pill"><i /> {connection?.effectiveType?.toUpperCase() || "在线"}</span></div>
          <div className="quality-rows">
            <div><span>负载延迟</span><strong>{result ? `${result.loadedLatency.toFixed(0)} ms` : "等待测试"}</strong><i><b style={{ width: result ? `${Math.max(8, Math.min(100, 100 - result.loadedLatency / 2))}%` : "0%" }} /></i><small>反映下载或上传时，网页和游戏是否会卡顿</small></div>
            <div><span>日常体验</span><strong>{result ? quality.word : "等待测试"}</strong><i><b style={{ width: result ? `${quality.score}%` : "0%" }} /></i><small>{result ? quality.detail : "完成测试后生成针对使用场景的建议"}</small></div>
          </div>
          <button className="details-button" type="button" onClick={() => setShowDetails((value) => !value)} aria-expanded={showDetails}>如何理解这些数据 <span>{showDetails ? "−" : "+"}</span></button>
          {showDetails && <div className="details-copy">带宽代表传输能力；空载延迟代表网络空闲时的响应速度；负载延迟则反映线路繁忙时的响应。对于游戏和视频会议，稳定的低延迟往往比峰值网速更重要。</div>}
        </article>

        <article className="panel history-panel">
          <div className="panel-heading"><div><span className="section-kicker">本机记录</span><h2>最近趋势</h2></div><div className="legend"><span className="down">● 下载</span><span className="up">● 上传</span></div></div>
          <MiniChart results={history} unit={unit} />
          {history.length ? (
            <div className="history-list">
              {history.slice(0, 3).map((item) => <div key={item.id}><time>{item.date}</time><span>↓ {formatSpeed(item.download, unit)}</span><span>↑ {formatSpeed(item.upload, unit)}</span><small>{unit}</small></div>)}
            </div>
          ) : <div className="empty-history"><span>⌁</span><p>完成第一次测试后，这里会显示趋势</p></div>}
        </article>
      </section>

      <section className="trust-strip">
        <div><span>01</span><p><strong>结果更透明</strong>展示空载与负载状态，而不只追求一个峰值数字。</p></div>
        <div><span>02</span><p><strong>本地保存</strong>测速历史仅保存在当前浏览器，可随时通过浏览器清除。</p></div>
        <div><span>03</span><p><strong>正确解读</strong>结果代表本设备到 Cloudflare 测试节点的当前链路表现。</p></div>
      </section>

      <footer><a className="brand footer-brand" href="#top"><span className="brand-mark">N</span><span>NetScope</span></a><p>测量当下，看懂连接。</p><div><a href="https://github.com/cloudflare/speedtest" target="_blank" rel="noreferrer">测试方法</a><span>·</span><button type="button" onClick={() => { localStorage.removeItem("netscope-history"); setHistory([]); }}>清除记录</button></div></footer>
    </main>
  );
}
