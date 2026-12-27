import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@meltdown/tokens/fonts.css";
import "@meltdown/tokens/winter.css";
import { App } from "./App";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { ForceErrorTrigger } from "./components/ForceErrorTrigger";

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found");

createRoot(root).render(
  <StrictMode>
    <AppErrorBoundary>
      {import.meta.env.DEV && <ForceErrorTrigger />}
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
