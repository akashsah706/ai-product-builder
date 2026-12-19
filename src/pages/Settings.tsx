
import { useState } from "react";
import {
  User,
  Palette,
  Bell,
  Shield,
  Save,
  RotateCcw,
  CheckCircle2,
} from "lucide-react";

import { useTheme } from "../context/useTheme";

const SETTINGS_KEY = "ai-builder-settings";

interface UserSettings {
  workspaceName: string;
  email: string;
  notifications: boolean;
}

const defaultSettings: UserSettings = {
  workspaceName: "My Workspace",
  email: "",
  notifications: true,
};

function getSavedSettings(): UserSettings {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);

    if (saved) {
      return {
        ...defaultSettings,
        ...JSON.parse(saved),
      };
    }
  } catch (error) {
    console.error("Unable to load settings:", error);
  }

  return defaultSettings;
}

function Settings() {
  const { theme, toggleTheme } = useTheme();

  const [settings, setSettings] = useState<UserSettings>(
    getSavedSettings
  );

  const [isSaved, setIsSaved] = useState(false);

  // Update individual settings
  const updateSetting = <K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K]
  ) => {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }));

    setIsSaved(false);
  };

  // Save settings
  const saveSettings = () => {
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify(settings)
      );

      setIsSaved(true);
    } catch (error) {
      console.error("Unable to save settings:", error);
      alert("Unable to save settings. Please try again.");
    }
  };

  // Reset settings
  const resetSettings = () => {
    const confirmed = window.confirm(
      "Are you sure you want to reset all settings?"
    );

    if (!confirmed) return;

    setSettings(defaultSettings);

    localStorage.removeItem(SETTINGS_KEY);

    if (theme === "dark") {
      toggleTheme();
    }

    setIsSaved(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Settings
        </h1>

        <p className="mt-2 text-gray-500 dark:text-gray-400">
          Manage your workspace preferences.
        </p>
      </div>

      {/* Profile Settings */}
      <section className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-5 flex items-center gap-3">
          <User className="text-violet-600" size={22} />

          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Profile Settings
          </h2>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="workspaceName"
              className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Workspace Name
            </label>

            <input
              id="workspaceName"
              type="text"
              value={settings.workspaceName}
              onChange={(event) =>
                updateSetting("workspaceName", event.target.value)
              }
              placeholder="Enter workspace name"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 outline-none focus:border-violet-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Email Address
            </label>

            <input
              id="email"
              type="email"
              value={settings.email}
              onChange={(event) =>
                updateSetting("email", event.target.value)
              }
              placeholder="Enter email address"
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 outline-none focus:border-violet-500 dark:border-gray-700 dark:bg-gray-950 dark:text-white"
            />
          </div>
        </div>
      </section>

      {/* Appearance Settings */}
      <section className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-5 flex items-center gap-3">
          <Palette className="text-violet-600" size={22} />

          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Appearance
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-medium text-gray-800 dark:text-white">
              Dark Mode
            </p>

            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Change your application theme.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              toggleTheme();
              setIsSaved(false);
            }}
            className={`relative h-7 w-12 rounded-full transition ${
              theme === "dark" ? "bg-violet-600" : "bg-gray-300"
            }`}
            aria-label="Toggle dark mode"
            aria-pressed={theme === "dark"}
          >
            <span
              className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${
                theme === "dark" ? "left-6" : "left-1"
              }`}
            />
          </button>
        </div>

        <p className="mt-3 text-xs text-gray-400">
          Current theme: {theme === "dark" ? "Dark" : "Light"}
        </p>
      </section>

      {/* Notification Settings */}
      <section className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-5 flex items-center gap-3">
          <Bell className="text-violet-600" size={22} />

          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Notifications
          </h2>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-4">
          <div>
            <p className="font-medium text-gray-800 dark:text-white">
              Product Updates
            </p>

            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Enable product update preferences.
            </p>
          </div>

          <input
            type="checkbox"
            checked={settings.notifications}
            onChange={(event) =>
              updateSetting("notifications", event.target.checked)
            }
            className="h-5 w-5 accent-violet-600"
          />
        </label>
      </section>

      {/* Security Settings */}
      <section className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-5 flex items-center gap-3">
          <Shield className="text-violet-600" size={22} />

          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            Security
          </h2>
        </div>

        <p className="text-sm text-gray-500 dark:text-gray-400">
          Account authentication and security management will be
          available after the login system is implemented.
        </p>
      </section>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={resetSettings}
          className="flex items-center gap-2 rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <RotateCcw size={17} />
          Reset Settings
        </button>

        <div className="flex items-center gap-3">
          {isSaved && (
            <span className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400">
              <CheckCircle2 size={17} />
              Saved successfully
            </span>
          )}

          <button
            type="button"
            onClick={saveSettings}
            className="flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 font-semibold text-white transition hover:bg-violet-700"
          >
            <Save size={18} />
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

export default Settings;
