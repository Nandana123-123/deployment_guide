import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { App } from "./App";
import { LoginGate } from "./components/LoginGate";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      <LoginGate>
        <AppErrorBoundary>
          <App />
        </AppErrorBoundary>
      </LoginGate>
    </AppErrorBoundary>
  </StrictMode>,
);