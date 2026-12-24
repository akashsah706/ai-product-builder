
import { useEffect, useState } from "react";
import {
  FolderKanban,
  Sparkles,
  Code2,
  Clock,
  Plus,
  ArrowRight,
  RefreshCw,
  LoaderCircle,
  AlertCircle,
  Calendar,
  ExternalLink,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

interface Project {
  _id: string;
  title: string;
  prompt: string;
  html: string;
  createdAt: string;
}

interface ApiResponse {
  success?: boolean;
  message?: string;
  projects?: Project[];
}

const API_URL = (
  import.meta.env.VITE_API_URL || "https://ai-product-builder-backend.onrender.com"
).replace(/\/+$/, "");

const PROJECTS_URL = `${API_URL}/api/projects`;

async function readApiResponse(
  response: Response
): Promise<ApiResponse> {
  const contentType = response.headers.get("content-type");

  if (!contentType?.includes("application/json")) {
    throw new Error(
      "Invalid server response. Please try again."
    );
  }

  return (await response.json()) as ApiResponse;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof TypeError) {
    return "Backend server se connection nahi ho pa raha. Please check your backend server.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong. Please try again.";
}

function isValidProject(value: unknown): value is Project {
  if (!value || typeof value !== "object") {
    return false;
  }

  const project = value as Record<string, unknown>;

  return (
    typeof project._id === "string" &&
    typeof project.title === "string" &&
    typeof project.prompt === "string" &&
    typeof project.html === "string" &&
    typeof project.createdAt === "string"
  );
}

function Dashboard() {
  const navigate = useNavigate();

  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // Fetch Projects
  useEffect(() => {
    const controller = new AbortController();

    const loadProjects = async () => {
      try {
        const response = await fetch(PROJECTS_URL, {
          signal: controller.signal,
        });

        const data = await readApiResponse(response);

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Unable to load projects."
          );
        }

        if (
          !Array.isArray(data.projects) ||
          !data.projects.every(isValidProject)
        ) {
          throw new Error(
            "Invalid projects data received from server."
          );
        }

        setProjects(data.projects);
        setError("");
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(getErrorMessage(err));
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    void loadProjects();

    return () => {
      controller.abort();
    };
  }, [reloadKey]);

  // Retry Loading
  const handleRetry = () => {
    setIsLoading(true);
    setError("");
    setReloadKey((previous) => previous + 1);
  };

  // Format Date
  const formatDate = (date: string) => {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Date unavailable";
    }

    return parsedDate.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  // Dashboard Statistics
  const stats = [
    {
      title: "Total Projects",
      value: projects.length,
      icon: FolderKanban,
      description: "Saved projects",
    },
    {
      title: "AI Generations",
      value: "—",
      icon: Sparkles,
      description: "Generation tracking coming soon",
    },
    {
      title: "Code Exports",
      value: "—",
      icon: Code2,
      description: "Export tracking coming soon",
    },
    {
      title: "Time Saved",
      value: "—",
      icon: Clock,
      description: "Time tracking coming soon",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 pb-10">
      {/* Page Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="mb-2 text-sm font-medium text-purple-600 dark:text-purple-400">
            AI Product Builder
          </p>

          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Dashboard
          </h1>

          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            Welcome back! Here's what's happening in your workspace.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate("/builder")}
          className="flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-purple-700"
        >
          <Plus size={18} />
          Create New Project
        </button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.title}
              className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {stat.title}
                  </p>

                  <h2 className="mt-3 text-3xl font-bold text-gray-900 dark:text-white">
                    {stat.value}
                  </h2>
                </div>

                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-100 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400">
                  <Icon size={23} />
                </div>
              </div>

              <p className="mt-4 text-xs text-gray-400 dark:text-gray-500">
                {stat.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* Quick Start Banner */}
      <div className="overflow-hidden rounded-2xl bg-linear-to-r from-purple-700 to-indigo-600 p-6 text-white sm:p-8">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles size={20} />
              <span className="text-sm font-semibold">
                AI Workspace
              </span>
            </div>

            <h2 className="text-2xl font-bold sm:text-3xl">
              Turn your ideas into products
            </h2>

            <p className="mt-3 text-sm leading-6 text-purple-100">
              Describe your idea and let AI generate a website for your next
              project.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate("/builder")}
            className="flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-purple-700 transition hover:bg-purple-50"
          >
            Start Building
            <ArrowRight size={18} />
          </button>
        </div>
      </div>

      {/* Recent Projects */}
      <section>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">
              Recent Projects
            </h2>

            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Your recently saved projects
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate("/history")}
            className="flex items-center gap-2 text-sm font-semibold text-purple-600 hover:text-purple-700 dark:text-purple-400"
          >
            View All
            <ArrowRight size={16} />
          </button>
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="flex min-h-52 flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
            <LoaderCircle
              size={35}
              className="animate-spin text-purple-600"
            />

            <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
              Loading your projects...
            </p>
          </div>
        )}

        {/* Error */}
        {!isLoading && error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900 dark:bg-red-950/20">
            <AlertCircle
              size={35}
              className="mx-auto text-red-500"
            />

            <h3 className="mt-3 font-semibold text-red-700 dark:text-red-400">
              Unable to load projects
            </h3>

            <p className="mx-auto mt-2 max-w-lg text-sm text-red-600 dark:text-red-300">
              {error}
            </p>

            <button
              type="button"
              onClick={handleRetry}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
            >
              <RefreshCw size={16} />
              Try Again
            </button>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !error && projects.length === 0 && (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-5 py-12 text-center dark:border-gray-700 dark:bg-gray-900">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-100 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400">
              <FolderKanban size={27} />
            </div>

            <h3 className="mt-4 text-lg font-semibold text-gray-900 dark:text-white">
              No projects yet
            </h3>

            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
              Create your first AI website to see it here.
            </p>

            <button
              type="button"
              onClick={() => navigate("/builder")}
              className="mt-5 rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white hover:bg-purple-700"
            >
              Create Your First Project
            </button>
          </div>
        )}

        {/* Project List */}
        {!isLoading && !error && projects.length > 0 && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {projects.slice(0, 3).map((project) => (
              <div
                key={project._id}
                className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-100 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400">
                    <Code2 size={22} />
                  </div>

                  <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 dark:bg-green-500/10 dark:text-green-400">
                    Saved
                  </span>
                </div>

                <h3 className="mt-5 truncate text-lg font-bold text-gray-900 dark:text-white">
                  {project.title || "Untitled Project"}
                </h3>

                <p className="mt-2 line-clamp-2 min-h-10 text-sm text-gray-500 dark:text-gray-400">
                  {project.prompt}
                </p>

                <div className="mt-5 flex items-center justify-between border-t border-gray-100 pt-4 dark:border-gray-800">
                  <span className="flex items-center gap-2 text-xs text-gray-400 dark:text-gray-500">
                    <Calendar size={14} />
                    {formatDate(project.createdAt)}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      navigate("/builder", {
                        state: { project },
                      })
                    }
                    className="flex items-center gap-1 text-sm font-semibold text-purple-600 hover:text-purple-700 dark:text-purple-400"
                  >
                    Open
                    <ExternalLink size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default Dashboard;
