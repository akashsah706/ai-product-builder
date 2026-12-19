
import {
  Bell,
  Moon,
  Sun,
  UserCircle,
} from "lucide-react";

import { useTheme } from "../context/useTheme";

function Navbar() {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="flex h-20 items-center justify-between border-b border-gray-200 bg-white px-6 dark:border-gray-800 dark:bg-gray-950">
      <div>
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
          AI Product Builder
        </h2>

        <p className="text-sm text-gray-500 dark:text-gray-400">
          Turn your ideas into products
        </p>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggleTheme}
          title="Toggle theme"
          className="rounded-xl border border-gray-200 p-2.5 text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          {theme === "dark" ? (
            <Sun size={19} />
          ) : (
            <Moon size={19} />
          )}
        </button>

        <button
          type="button"
          title="Notifications"
          className="relative rounded-xl border border-gray-200 p-2.5 text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <Bell size={19} />

          <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
        </button>

        <div className="flex items-center gap-2 border-l border-gray-200 pl-3 dark:border-gray-700">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-400">
            <UserCircle size={23} />
          </div>

          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              My Workspace
            </p>

            <p className="text-xs text-gray-500 dark:text-gray-400">
              Free Plan
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Navbar;
