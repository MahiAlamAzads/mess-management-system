"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { LanguageToggle, useLang } from "@/components/LanguageProvider";
import { ThemeToggle } from "@/components/ThemeToggle";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const { bi } = useLang();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            bi(
              "Sign in failed. Please verify your credentials.",
              "লগইন ব্যর্থ হয়েছে। ইমেইল ও পাসওয়ার্ড যাচাই করুন।"
            )
        );
        return;
      }
      router.push(nextPath.startsWith("/") ? nextPath : "/");
      router.refresh();
    } catch {
      setError(
        bi(
          "Network error. Please check your connection and try again.",
          "নেটওয়ার্ক সমস্যা হয়েছে। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।"
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col justify-between p-4 sm:p-6">
      <div className="flex justify-end gap-2">
        <LanguageToggle mode="compact" />
        <ThemeToggle mode="compact" />
      </div>

      <main className="w-full max-w-md mx-auto my-auto py-8">
        <div className="card p-6 sm:p-8 shadow-lg">
          <div className="flex items-center gap-3 mb-6">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center font-extrabold text-2xl text-white shrink-0"
              style={{ backgroundColor: "var(--accent)" }}
              aria-hidden="true"
            >
              ৳
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">
                {bi("MessKhata", "মেসখাতা")}
              </h1>
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                {bi("Administrator Sign In", "অ্যাডমিন লগইন")}
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium"
              style={{
                backgroundColor: "var(--danger-bg)",
                color: "var(--danger)",
                borderColor: "var(--danger-border)",
              }}
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-sm font-semibold">
                {bi("Email address", "ইমেইল ঠিকানা")} <span aria-hidden="true">*</span>
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                  aria-hidden="true"
                />
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={bi("Enter admin email", "অ্যাডমিন ইমেইল লিখুন")}
                  className="w-full !pl-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-sm font-semibold">
                {bi("Password", "পাসওয়ার্ড")} <span aria-hidden="true">*</span>
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                  aria-hidden="true"
                />
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={bi("Enter your password", "পাসওয়ার্ড লিখুন")}
                  className="w-full !pl-10 !pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-pressed={showPassword}
                  aria-label={
                    showPassword
                      ? bi("Hide password", "পাসওয়ার্ড লুকান")
                      : bi("Show password", "পাসওয়ার্ড দেখুন")
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary w-full mt-2"
            >
              {loading
                ? bi("Signing in...", "লগইন হচ্ছে...")
                : bi("Sign in to Mess Dashboard", "ড্যাশবোর্ডে প্রবেশ করুন")}
            </button>
          </form>

          <div
            className="mt-6 pt-5 border-t text-xs"
            style={{
              borderColor: "var(--border-default)",
              color: "var(--text-secondary)",
            }}
          >
            {bi(
              "Sign in with your administrator email and password. You can update your password anytime from Settings.",
              "আপনার অ্যাডমিন ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন। যেকোনো সময় সেটিংস থেকে পাসওয়ার্ড পরিবর্তন করা যাবে।"
            )}
          </div>
        </div>
      </main>

      <footer
        className="text-center text-xs py-2"
        style={{ color: "var(--text-muted)" }}
      >
        {bi(
          "MessKhata · Bangladeshi Taka (৳) Shared Living Ledger",
          "মেসখাতা · বাংলাদেশি টাকা (৳) মেস হিসাব ব্যবস্থাপনা"
        )}
      </footer>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh flex items-center justify-center">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
