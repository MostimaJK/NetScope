import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SpeedTestApp } from "./speed-test-app";
import "./globals.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("找不到页面挂载节点");
}

createRoot(root).render(
  <StrictMode>
    <SpeedTestApp />
  </StrictMode>,
);
