"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type ThemePref = "system" | "light" | "dark";

function applyScheme(pref: ThemePref) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", pref === "system" ? "light dark" : pref);
  }
  try {
    if (pref === "system") {
      localStorage.removeItem("color-scheme");
    } else {
      localStorage.setItem("color-scheme", pref);
    }
  } catch {
    // Ignore storage block; scheme is still applied to DOM
  }
}

export function ThemeToggle({ mode = "compact" }: { mode?: "compact" | "tri-state" }) {
  const [pref, setPref] = useState<ThemePref>("system");
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(mq.matches);

    const readStored = () => {
      try {
        const stored = localStorage.getItem("color-scheme");
        if (stored === "light" || stored === "dark") {
          setPref(stored);
        } else {
          setPref("system");
        }
      } catch {
        setPref("system");
      }
    };

    readStored();

    const onMediaChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") {
        readStored();
        const val = e.newValue;
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) {
          meta.setAttribute(
            "content",
            val === "light" || val === "dark" ? val : "light dark"
          );
        }
      }
    };

    mq.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      mq.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const resolvedDark = pref === "dark" || (pref === "system" && systemDark);

  const handleCompactToggle = () => {
    const target: "light" | "dark" = resolvedDark ? "light" : "dark";
    const sysScheme: "light" | "dark" = systemDark ? "dark" : "light";
    const nextPref: ThemePref = target === sysScheme ? "system" : target;
    setPref(nextPref);
    applyScheme(nextPref);
  };

  if (mode === "tri-state") {
    const options: { value: ThemePref; label: string; icon: React.ReactNode }[] = [
      {
        value: "system",
        label: `System (${systemDark ? "Dark" : "Light"})`,
        icon: <Monitor className="w-4 h-4" aria-hidden="true" />,
      },
      {
        value: "light",
        label: "Light",
        icon: <Sun className="w-4 h-4" aria-hidden="true" />,
      },
      {
        value: "dark",
        label: "Dark",
        icon: <Moon className="w-4 h-4" aria-hidden="true" />,
      },
    ];

    return (
      <fieldset className="border-0 p-0 m-0">
        <legend className="text-sm font-semibold mb-2">Color Theme</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((opt) => {
            const active = pref === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setPref(opt.value);
                  applyScheme(opt.value);
                }}
                className={`btn btn-sm ${active ? "btn-primary" : "btn-secondary"}`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }

  return (
    <button
      type="button"
      onClick={handleCompactToggle}
      className="btn btn-secondary btn-sm"
      aria-label={resolvedDark ? "Switch to light theme" : "Switch to dark theme"}
    >
      {resolvedDark ? (
        <>
          <Sun className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Light</span>
        </>
      ) : (
        <>
          <Moon className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Dark</span>
        </>
      )}
    </button>
  );
}
