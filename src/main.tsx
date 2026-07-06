import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { queryClient } from "./lib/queryClient";
import "./styles/globals.css";

// 单一 Signal Desk 主题，清掉可能残留的旧 data-theme。
document.documentElement.removeAttribute("data-theme");

// Global fallback: surface non-React unhandled errors to the console for devtools.
window.addEventListener("error", (e) => {
  console.error("[SkillRouter] window.error:", e.error || e.message);
});
window.addEventListener("unhandledrejection", (e) => {
  console.error("[SkillRouter] unhandled promise rejection:", e.reason);
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
