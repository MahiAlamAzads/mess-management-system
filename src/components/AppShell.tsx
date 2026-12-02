"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertOctagon,
  ArrowLeftRight,
  CalendarRange,
  FileSpreadsheet,
  Home,
  LogOut,
  Menu,
  ReceiptText,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { LanguageToggle, useLang } from "./LanguageProvider";
import { ThemeToggle } from "./ThemeToggle";

const NAV_ITEMS = [
  { href: "/", en: "Dashboard", bn: "ড্যাশবোর্ড", icon: Home },
  { href: "/daily-expenses", en: "Daily Expenses", bn: "দৈনিক খরচ", icon: CalendarRange },
  { href: "/members", en: "Members", bn: "সদস্যবৃন্দ", icon: Users },
  { href: "/deposits", en: "Deposits & Refunds", bn: "টাকা জমা ও ফেরত", icon: Wallet },
  { href: "/fines", en: "Fines", bn: "জরিমানা", icon: AlertOctagon },
  { href: "/other-transactions", en: "Shared & Other", bn: "শেয়ার্ড খরচ ও আয়", icon: ReceiptText },
  { href: "/transactions", en: "Transactions", bn: "লেনদেনের ইতিহাস", icon: ArrowLeftRight },
  { href: "/reports", en: "Monthly Reports", bn: "মাসিক রিপোর্ট", icon: FileSpreadsheet },
  { href: "/settings", en: "Settings & Periods", bn: "সেটিংস ও মাস", icon: Settings },
];

export function AppShell({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { bi } = useLang();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const renderNavLinks = () => (
    <ul className="space-y-1 list-none p-0 m-0">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === "/"
            ? pathname === "/"
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors min-h-[44px]"
              style={{
                backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
                color: isActive ? "var(--accent-text)" : "var(--text-secondary)",
              }}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{bi(item.en, item.bn)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row">
      <a href="#main-content" className="skip-link">
        {bi("Skip to main content", "মূল অংশে যান")}
      </a>

      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-68 lg:shrink-0 border-r sticky top-0 h-dvh"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-default)",
        }}
      >
        <div
          className="px-5 py-5 border-b flex items-center gap-3"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-lg text-white shrink-0"
            style={{ backgroundColor: "var(--accent)" }}
            aria-hidden="true"
          >
            ৳
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-base tracking-tight truncate">
              {bi("MessKhata", "মেসখাতা")}
            </div>
            <div className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>
              {bi("Mess Management System", "মেস ম্যানেজমেন্ট সিস্টেম")}
            </div>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-3">
          {renderNavLinks()}
        </nav>

        <div
          className="p-4 border-t space-y-3"
          style={{ borderColor: "var(--border-default)" }}
        >
          <div className="px-1">
            <div className="text-sm font-semibold truncate">{user.name}</div>
            <div className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>
              {user.email}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle mode="compact" />
            <ThemeToggle mode="compact" />
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="btn btn-secondary btn-sm w-full"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>
              {signingOut
                ? bi("Signing out...", "সাইন আউট হচ্ছে...")
                : bi("Sign out", "সাইন আউট")}
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header
        className="lg:hidden sticky top-0 z-30 border-b px-4 py-3 flex items-center justify-between gap-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="btn btn-secondary btn-sm !p-2 !min-w-[44px] !min-h-[44px]"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <Link href="/" className="flex items-center gap-2 min-w-0">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center font-extrabold text-white shrink-0"
              style={{ backgroundColor: "var(--accent)" }}
              aria-hidden="true"
            >
              ৳
            </span>
            <span className="font-extrabold text-base truncate">{bi("MessKhata", "মেসখাতা")}</span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <LanguageToggle mode="compact" />
          <ThemeToggle mode="compact" />
          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="btn btn-ghost btn-sm !p-2 !min-w-[44px] !min-h-[44px]"
            aria-label={bi("Sign out", "সাইন আউট")}
          >
            <LogOut className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Close navigation menu backdrop"
            className="fixed inset-0 bg-black/50 border-0 p-0 cursor-default"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            id="mobile-nav-drawer"
            className="relative z-10 w-72 max-w-[85vw] h-full flex flex-col border-r shadow-2xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-default)",
            }}
          >
            <div
              className="px-4 py-4 border-b flex items-center justify-between"
              style={{ borderColor: "var(--border-default)" }}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-white"
                  style={{ backgroundColor: "var(--accent)" }}
                  aria-hidden="true"
                >
                  ৳
                </span>
                <div>
                  <div className="font-extrabold text-sm">{bi("MessKhata", "মেসখাতা")}</div>
                  <div className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    {user.name}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="btn btn-ghost btn-sm !p-2 !min-w-[40px] !min-h-[40px]"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto p-3">
              {renderNavLinks()}
            </nav>
            <div
              className="p-4 border-t"
              style={{ borderColor: "var(--border-default)" }}
            >
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                className="btn btn-secondary w-full"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>{bi("Sign out", "সাইন আউট")}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto"
      >
        {children}
      </main>
    </div>
  );
}
