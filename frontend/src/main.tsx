import { QueryClientProvider } from "@tanstack/react-query";
import { SessionGate } from "./app/providers/SessionGate";
import { client } from "./services/http";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AppRoutes } from "./app/router/AppRoutes";
import "./styles/theme.css";
const root = document.getElementById("root");
if (!root) throw new Error("Missing application root");
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={client}>
        <SessionGate>
          <AppRoutes />
        </SessionGate>
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
);
