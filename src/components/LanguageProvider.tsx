"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Languages } from "lucide-react";

export type AppLang = "en" | "bn";

interface LanguageContextValue {
  lang: AppLang;
  isBn: boolean;
  setLang: (next: AppLang) => void;
  toggleLang: () => void;
  bi: (en: string, bn: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  isBn: false,
  setLang: () => {},
  toggleLang: () => {},
  bi: (en) => en,
});

const STORAGE_KEY = "mess_lang";

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "bn" || saved === "en") {
        setLangState(saved);
        document.documentElement.lang = saved;
      }
    } catch {
      // Ignore storage errors
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === "bn" || e.newValue === "en")) {
        setLangState(e.newValue);
        document.documentElement.lang = e.newValue;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    document.documentElement.lang = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "en" ? "bn" : "en");
  }, [lang, setLang]);

  const bi = useCallback(
    (en: string, bn: string) => (lang === "bn" ? bn : en),
    [lang]
  );

  return (
    <LanguageContext.Provider
      value={{ lang, isBn: lang === "bn", setLang, toggleLang, bi }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  return useContext(LanguageContext);
}

export function LanguageToggle({
  mode = "compact",
}: {
  mode?: "compact" | "segmented";
}) {
  const { lang, setLang, toggleLang } = useLang();

  if (mode === "segmented") {
    return (
      <fieldset className="border-0 p-0 m-0">
        <legend className="text-sm font-semibold mb-2">
          {lang === "bn" ? "ভাষা (Language)" : "Language (ভাষা)"}
        </legend>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={lang === "en"}
            onClick={() => setLang("en")}
            className={`btn btn-sm ${lang === "en" ? "btn-primary" : "btn-secondary"}`}
          >
            English (EN)
          </button>
          <button
            type="button"
            aria-pressed={lang === "bn"}
            onClick={() => setLang("bn")}
            className={`btn btn-sm ${lang === "bn" ? "btn-primary" : "btn-secondary"}`}
          >
            বাংলা (BN)
          </button>
        </div>
      </fieldset>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleLang}
      className="btn btn-secondary btn-sm"
      aria-label={lang === "en" ? "Switch language to Bangla" : "Switch language to English"}
      title={lang === "en" ? "বাংলায় দেখুন" : "Switch to English"}
    >
      <Languages className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{lang === "en" ? "বাংলা" : "EN"}</span>
    </button>
  );
}
