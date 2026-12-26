import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@meltdown/tokens/fonts.css";
import "@meltdown/tokens/winter.css";
import { App } from "./App";

const root = document.getElementById("root");
if (!root) throw new Error("Root element #root not found");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
