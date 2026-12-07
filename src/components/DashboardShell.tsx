"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  LineChart,
  Flame,
  GitCompare,
  ClipboardCheck,
  BookOpen,
  Table2,
  UploadCloud,
  Sun,
  Moon,
  Search,
  GraduationCap,
  Menu,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import { StudentDrawer } from "./StudentDrawer";

interface DashboardContextType {
  openStudent: (studentId: string) => void;
  showRealIdentity: boolean;
  toggleRealIdentity: () => void;
}

const DashboardContext = createContext<DashboardContextType>({
  openStudent: () => {},
  showRealIdentity: false,
  toggleRealIdentity: () => {},
});

export function useDashboard() {
  return useContext(DashboardContext);
}

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/analytics", label: "Deep Analysis", icon: LineChart },
  { href: "/misconceptions", label: "Misconceptions & Clusters", icon: Flame },
  { href: "/llm-comparison", label: "LLM Single vs Multiple", icon: GitCompare },
  { href: "/review", label: "Review Workbench", icon: ClipboardCheck },
  { href: "/questions", label: "Question Bank", icon: BookOpen },
  { href: "/explorer", label: "Data Explorer", icon: Table2 },
  { href: "/upload", label: "Add Data (Upload)", icon: UploadCloud },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [quickNim, setQuickNim] = useState("");
  const [showRealIdentity, setShowRealIdentity] = useState(false);

  const toggleRealIdentity = () => setShowRealIdentity((prev) => !prev);

  useEffect(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "dark") {
      setDark(true);
      document.documentElement.classList.add("dark");
    }
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  };

  const handleQuickLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickNim.trim()) {
      setSelectedStudent(quickNim.trim());
      setQuickNim("");
    }
  };

  return (
    <DashboardContext.Provider
      value={{
        openStudent: (id) => setSelectedStudent(id),
        showRealIdentity,
        toggleRealIdentity,
      }}
    >
      <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950">
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transform transition-transform duration-200 lg:translate-x-0 lg:static lg:flex lg:flex-col ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
            <Link href="/" className="flex items-center gap-2.5 font-bold text-slate-900 dark:text-white">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-bold">Respone Analytics</div>
                <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  Misconception & LLM
                </div>
              </div>
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            SQLite Local Engine • 17-Sheet Dataset
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Menu className="w-5 h-5" />
              </button>
              <form onSubmit={handleQuickLookup} className="relative hidden sm:block">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={quickNim}
                  onChange={(e) => setQuickNim(e.target.value)}
                  placeholder="Lookup by MHS-xxx or NIM..."
                  className="pl-9 pr-4 py-1.5 w-72 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </form>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={toggleRealIdentity}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  showRealIdentity
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
                title="Toggle anonymized student IDs (MHS-xxx) vs real NIM & name"
              >
                {showRealIdentity ? (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Identitas Asli</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">ID Disamarkan</span>
                  </>
                )}
              </button>
              <button
                onClick={toggleTheme}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Toggle light/dark mode"
              >
                {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
            {children}
          </main>
        </div>

        <StudentDrawer
          studentId={selectedStudent}
          showRealIdentity={showRealIdentity}
          onClose={() => setSelectedStudent(null)}
        />
      </div>
    </DashboardContext.Provider>
  );
}
