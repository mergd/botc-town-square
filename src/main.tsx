import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { TooltipProvider } from "@fldr/ui";
import { UpdateToast } from "./components/UpdateToast";
import HomePage from "./pages/HomePage";
import HostIndexPage from "./pages/HostIndexPage";
import HostRoomPage from "./pages/HostRoomPage";
import JoinPage from "./pages/JoinPage";
import PreviewPage from "./pages/PreviewPage";
import PlayPage from "./pages/PlayPage";
import "./app/globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/host" element={<HostIndexPage />} />
          <Route path="/host/:code" element={<HostRoomPage />} />
          <Route path="/join/:code" element={<JoinPage />} />
          <Route path="/play/:code" element={<PlayPage />} />
          {import.meta.env.DEV && <Route path="/preview" element={<PreviewPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <UpdateToast />
      </BrowserRouter>
    </TooltipProvider>
  </StrictMode>,
);
