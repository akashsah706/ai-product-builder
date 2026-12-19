
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  WandSparkles,
  Settings,
  Sparkles,
  PanelLeftClose,
  History,
} from "lucide-react";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const navigation = [
    {
      name: "Dashboard",
      path: "/",
      icon: LayoutDashboard,
    },
    {
      name: "AI Builder",
      path: "/builder",
      icon: WandSparkles,
    },
    {
      name: "Project History",
      path: "/history",
      icon: History,
    },
    {
      name: "Settings",
      path: "/settings",
      icon: Settings,
    },
  ];

  return (
    <aside
      className={`flex h-screen flex-col border-r border-gray-200 bg-white transition-all duration-300 dark:border-gray-800 dark:bg-gray-950 ${
        collapsed ? "w-20" : "w-64"
      }`}
    >
      <div className="flex h-20 items-center justify-between border-b border-gray-200 px-5 dark:border-gray-800">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
            <Sparkles size={22} />
          </div>

          {!collapsed && (
            <div>
              <h1 className="whitespace-nowrap text-lg font-bold text-gray-900 dark:text-white">
                ProductAI
              </h1>
              <p className="whitespace-nowrap text-xs text-gray-500">
                Builder Studio
              </p>
            </div>
          )}
        </div>

        <button
          onClick={onToggle}
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
          title="Toggle sidebar"
        >
          <PanelLeftClose size={19} />
        </button>
      </div>

      <div className="flex-1 px-3 py-6">
        {!collapsed && (
          <p className="mb-4 px-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
            Workspace
          </p>
        )}

        <nav className="space-y-2">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/"}
                title={collapsed ? item.name : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
                    isActive
                      ? "bg-violet-600 text-white shadow-lg shadow-violet-500/20"
                      : "text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
                  }`
                }
              >
                <Icon size={20} className="shrink-0" />
                {!collapsed && <span>{item.name}</span>}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-gray-200 p-4 dark:border-gray-800">
        {!collapsed && (
          <p className="text-center text-xs text-gray-400">
            AI Product Builder v1.0
          </p>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;
