"use client";

import { useEffect, useState } from "react";
import { Sun, Moon } from "lucide-react";
import Tooltip from "@/components/tooltip";

type Theme = "light" | "dark";

function getSystemTheme(): Theme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("theme");
    setTheme(stored === "light" || stored === "dark" ? stored : getSystemTheme());
  }, []);

  function toggle() {
    const next: Theme = (theme ?? getSystemTheme()) === "dark" ? "light" : "dark";
    setTheme(next);
    const html = document.documentElement;
    // Fundido breve en vez de un corte seco al cambiar de tema — se saca solo
    // apenas termina, así no queda transicionando todo para siempre.
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      html.classList.add("tema-transicion");
      window.setTimeout(() => html.classList.remove("tema-transicion"), 320);
    }
    html.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
  }

  const isDark = (theme ?? getSystemTheme()) === "dark";

  return (
    <Tooltip label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}>
      <button
        type="button"
        onClick={toggle}
        className="icon-btn"
        aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      >
        <span className="theme-toggle-icons">
          <Sun size={16} strokeWidth={2} className={`theme-toggle-icon ${isDark ? "is-shown" : "is-hidden"}`} />
          <Moon size={16} strokeWidth={2} className={`theme-toggle-icon ${isDark ? "is-hidden" : "is-shown"}`} />
        </span>
      </button>
    </Tooltip>
  );
}
