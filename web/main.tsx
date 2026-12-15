import React from "react";
import { createRoot } from "react-dom/client";
import "../src/app/globals.css";
import { AppShell } from "@/components/shell/app-shell";

document.documentElement.classList.add("dark");
createRoot(document.getElementById("root")!).render(<AppShell />);
