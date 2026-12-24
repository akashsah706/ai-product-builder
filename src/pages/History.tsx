import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FolderOpen,
  Search,
  Eye,
  Code2,
  Trash2,
  Calendar,
  LoaderCircle,
  AlertCircle,
  X,
  Download,
  Copy,
  RefreshCw,
  Pencil,
  Clock,
  Save,
  CheckCircle2,
} from "lucide-react";

const API_URL =
  import.meta.env.VITE_API_URL ||
  "https://ai-product-builder-backend.onrender.com";

const fixHtml = (html: string) =>
  html.replace(/http:\/\/localhost:5000/g, API_URL);

interface Project {
  _id: string;
  title: string;
  prompt: string;
  html: string;
  createdAt: string;
  updatedAt: string;
}

interface ProjectsResponse {
  success: boolean;
  count?: number;
  projects?: Project[];
  message?: string;
}

interface UpdateResponse {
  success: boolean;
  message?: string;
  project?: Project;
}

interface DeleteResponse {
  success: boolean;
  message?: string;
}

async function readApiResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type");

  if (!contentType?.includes("application/json")) {
    throw new Error("Invalid server response. Please try again.");
  }

  return (await response.json()) as T;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof TypeError) {
    return "Backend server se connection nahi ho pa raha. Please check whether your backend is running.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong. Please try again.";
}

function History() {
  const navigate = useNavigate();

  const [projects, setProjects] = useState<Project[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [editedHtml, setEditedHtml] = useState("");
  const [activeTab, setActiveTab] = useState<"preview" | "code">("preview");

  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [notification, setNotification] = useState("");
  const [notificationType, setNotificationType] = useState<
    "success" | "error"
  >("success");

  // Notification
  const showNotification = (
    message: string,
    type: "success" | "error" = "success"
  ) => {
    setNotification(message);
    setNotificationType(type);
  };

  // Fetch projects
  useEffect(() => {
    const controller = new AbortController();

    fetch(`${API_URL}/api/projects`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await readApiResponse<ProjectsResponse>(response);

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to fetch projects.");
        }

        if (!Array.isArray(data.projects)) {
          throw new Error("Invalid projects data received.");
        }

        return data.projects;
      })
      .then((data) => {
        if (controller.signal.aborted) return;

        setProjects(data.map((p) => ({ ...p, html: fixHtml(p.html) })));
        setError("");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;

        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [reloadKey]);

  // Refresh projects
  const refreshProjects = () => {
    setIsLoading(true);
    setError("");
    setReloadKey((previous) => previous + 1);
  };

  // Edit project in Builder
  const editProject = (project: Project) => {
    navigate("/builder", {
      state: { project },
    });
  };

  // Open project
  const openProject = (project: Project) => {
    setSelectedProject(project);
    setEditedHtml(project.html);
    setActiveTab("preview");
  };

  // Close project
  const closeProject = () => {
    if (selectedProject && editedHtml !== selectedProject.html) {
      const confirmed = window.confirm(
        "You have unsaved changes. Are you sure you want to close without saving?"
      );

      if (!confirmed) return;
    }

    setSelectedProject(null);
    setEditedHtml("");
    setActiveTab("preview");
  };

  // Save edited HTML
  const saveChanges = async () => {
    if (!selectedProject || isSaving) return;

    if (editedHtml === selectedProject.html) {
      showNotification("No changes to save.", "error");
      return;
    }

    setIsSaving(true);
    setNotification("");

    try {
      const response = await fetch(
        `${API_URL}/api/projects/${selectedProject._id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: selectedProject.title,
            prompt: selectedProject.prompt,
            html: editedHtml,
          }),
        }
      );

      const data = await readApiResponse<UpdateResponse>(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save changes.");
      }

      const updatedProject: Project = {
        ...selectedProject,
        ...(data.project || {}),
        html: editedHtml,
        updatedAt: data.project?.updatedAt || new Date().toISOString(),
      };

      setSelectedProject(updatedProject);

      setProjects((previousProjects) =>
        previousProjects.map((project) =>
          project._id === updatedProject._id ? updatedProject : project
        )
      );

      showNotification("Changes saved successfully!");
    } catch (err) {
      showNotification(getErrorMessage(err), "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Delete project
  const deleteProject = async (id: string) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this project?"
    );

    if (!confirmed) return;

    setIsDeleting(id);
    setNotification("");

    try {
      const response = await fetch(`${API_URL}/api/projects/${id}`, {
        method: "DELETE",
      });

      const data = await readApiResponse<DeleteResponse>(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to delete project.");
      }

      setProjects((previousProjects) =>
        previousProjects.filter((project) => project._id !== id)
      );

      if (selectedProject?._id === id) {
        setSelectedProject(null);
        setEditedHtml("");
        setActiveTab("preview");
      }

      showNotification("Project deleted successfully!");
    } catch (err) {
      showNotification(getErrorMessage(err), "error");
    } finally {
      setIsDeleting(null);
    }
  };

  // Copy HTML
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(editedHtml);
      showNotification("Project code copied successfully!");
    } catch {
      showNotification("Unable to copy code.", "error");
    }
  };

  // Download HTML
  const downloadCode = () => {
    if (!selectedProject) return;

    const blob = new Blob([editedHtml], {
      type: "text/html",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${selectedProject.title.replace(
      /[^a-z0-9]/gi,
      "-"
    )}.html`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    showNotification("HTML file downloaded successfully!");
  };

  // Search projects
  const filteredProjects = projects.filter((project) => {
    const search = searchTerm.toLowerCase();

    return (
      project.title.toLowerCase().includes(search) ||
      project.prompt.toLowerCase().includes(search)
    );
  });

  // Format date
  const formatDate = (date: string) => {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Date unavailable";
    }

    return parsedDate.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-6">

      {/* Notification */}
      {notification && (
        <div
          role="status"
          className={`flex items-center gap-3 rounded-xl border p-4 text-sm ${
            notificationType === "success"
              ? "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950/30 dark:text-green-400"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400"
          }`}
        >
          {notificationType === "success" ? (
            <CheckCircle2 size={19} />
          ) : (
            <AlertCircle size={19} />
          )}

          <p className="flex-1">{notification}</p>

          <button
            onClick={() => setNotification("")}
            aria-label="Close notification"
          >
            <X size={17} />
          </button>
        </div>
      )}

      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-violet-600 dark:text-violet-400">
            <FolderOpen size={19} />
            <span className="text-sm font-semibold">YOUR WORKSPACE</span>
          </div>

          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Project History
          </h1>

          <p className="mt-2 text-gray-500 dark:text-gray-400">
            View and manage all your AI-generated websites.
          </p>
        </div>

        <button
          onClick={refreshProjects}
          disabled={isLoading}
          className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <RefreshCw
            size={16}
            className={isLoading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Total Projects
              </p>

              <h2 className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
                {projects.length}
              </h2>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-400">
              <FolderOpen size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Search Results
              </p>

              <h2 className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
                {filteredProjects.length}
              </h2>
            </div>

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
              <Search size={23} />
            </div>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          size={19}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
        />

        <input
          type="text"
          value={searchTerm}
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Search projects by name or description..."
          className="w-full rounded-xl border border-gray-200 bg-white py-3 pl-12 pr-4 text-sm text-gray-900 outline-none transition focus:border-violet-500 dark:border-gray-800 dark:bg-gray-900 dark:text-white"
        />
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex min-h-62.5 flex-col items-center justify-center">
          <LoaderCircle
            size={40}
            className="animate-spin text-violet-600"
          />

          <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">
            Loading your projects...
          </p>
        </div>
      )}

      {/* Error */}
      {!isLoading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-center dark:border-red-900 dark:bg-red-950/30">
          <AlertCircle
            size={30}
            className="mx-auto text-red-500"
          />

          <p className="mt-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>

          <button
            onClick={refreshProjects}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            <RefreshCw size={16} />
            Try Again
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && filteredProjects.length === 0 && (
        <div className="flex min-h-75 flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center dark:border-gray-700 dark:bg-gray-900">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-400">
            <FolderOpen size={32} />
          </div>

          <h3 className="mt-5 text-xl font-bold text-gray-900 dark:text-white">
            {searchTerm ? "No projects found" : "No projects yet"}
          </h3>

          <p className="mt-2 max-w-sm text-sm text-gray-500 dark:text-gray-400">
            {searchTerm
              ? "Try searching with another keyword."
              : "Generate your first website using AI Builder. Your saved projects will appear here."}
          </p>
        </div>
      )}

      {/* Projects Grid */}
      {!isLoading && !error && filteredProjects.length > 0 && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((project) => (
            <div
              key={project._id}
              className="overflow-hidden rounded-2xl border border-gray-200 bg-white transition hover:-translate-y-1 hover:shadow-lg dark:border-gray-800 dark:bg-gray-900"
            >
              <div className="flex h-40 items-center justify-center bg-linear-to-br from-violet-100 to-blue-100 dark:from-violet-950 dark:to-blue-950">
                <GlobeIcon />
              </div>

              <div className="space-y-4 p-5">
                <div>
                  <h3 className="truncate text-lg font-bold text-gray-900 dark:text-white">
                    {project.title}
                  </h3>

                  <p className="mt-2 line-clamp-2 text-sm text-gray-500 dark:text-gray-400">
                    {project.prompt}
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <Calendar size={10} />
                  <span>Created: {formatDate(project.createdAt)}</span>
                </div>

                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <Clock size={10} />
                  <span>
                    Updated: {formatDate(project.updatedAt || project.createdAt)}
                  </span>
                </div>

                <div className="flex gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
                  <button
                    onClick={() => openProject(project)}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-violet-600 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700"
                  >
                    <Eye size={16} />
                    Open
                  </button>

                  <button
                    onClick={() => editProject(project)}
                    title="Edit project"
                    className="flex items-center justify-center gap-2 rounded-lg border border-violet-200 px-3 py-2.5 text-sm font-semibold text-violet-600 transition hover:bg-violet-50 dark:border-violet-900 dark:text-violet-400 dark:hover:bg-violet-950/30"
                  >
                    <Pencil size={16} />
                    Edit
                  </button>

                  <button
                    onClick={() => void deleteProject(project._id)}
                    disabled={isDeleting === project._id}
                    title="Delete project"
                    className="flex items-center justify-center rounded-lg border border-red-200 px-3 py-2.5 text-red-500 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:hover:bg-red-950/30"
                  >
                    {isDeleting === project._id ? (
                      <LoaderCircle size={17} className="animate-spin" />
                    ) : (
                      <Trash2 size={17} />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Project Detail Modal */}
      {selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6">
          <div className="flex max-h-[95vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-gray-900">

            {/* Modal Header */}
             <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-3 py-1 dark:border-gray-800">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-gray-900 dark:text-white">
                  {selectedProject.title}
                </h2>

                <p className="text-[10px] leading-tight text-gray-500 dark:text-gray-400">
                  Created: {formatDate(selectedProject.createdAt)} | Updated:{" "}
                  {formatDate(selectedProject.updatedAt || selectedProject.createdAt)}
                </p>
              </div>

              <button
                onClick={closeProject}
                className=" hidden rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 dark:hover:bg-gray-800"
                title="Close"
              >
                <X size={8} />
              </button>
            </div>

            {/* Modal Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-3 dark:border-gray-800">
              <div className="flex gap-2">
                <button
                  onClick={() => setActiveTab("preview")}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${
                    activeTab === "preview"
                      ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-400"
                      : "text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                  }`}
                >
                  <Eye size={16} />
                  Preview
                </button>

                <button
                  onClick={() => setActiveTab("code")}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${
                    activeTab === "code"
                      ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-400"
                      : "text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                  }`}
                >
                  <Code2 size={16} />
                  Code
                </button>
              </div>

              <div className="flex gap-2">
                {activeTab === "code" && (
                  <button
                    onClick={() => void saveChanges()}
                    disabled={isSaving || editedHtml === selectedProject.html}
                    title="Save changes"
                    className="flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSaving ? (
                      <LoaderCircle size={17} className="animate-spin" />
                    ) : (
                      <Save size={17} />
                    )}
                    Save Changes
                  </button>
                )}

                <button
                  onClick={() => void copyCode()}
                  title="Copy code"
                  className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <Copy size={17} />
                </button>

                <button
                  onClick={downloadCode}
                  title="Download code"
                  className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <Download size={17} />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="min-h-100 flex-1 overflow-auto bg-gray-100 p-3 dark:bg-gray-950 sm:p-5">
              {activeTab === "preview" ? (
                <div className="min-h-137.5 overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-700">
                  <iframe
                    title="Saved Project Preview"
                    srcDoc={editedHtml}
                    sandbox="allow-scripts allow-forms allow-popups"
                    className="min-h-137.5 w-full border-0 bg-white"
                  />
                </div>
              ) : (
                <textarea
                  value={editedHtml}
                  onChange={(event) => setEditedHtml(event.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                  className="min-h-137.5 w-full resize-y overflow-auto rounded-xl bg-gray-900 p-5 font-mono text-sm leading-6 text-green-300 outline-none"
                  placeholder="Edit your HTML code here..."
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Project card icon
function GlobeIcon() {
  return (
    <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white/70 text-violet-600 shadow-sm dark:bg-gray-900/70 dark:text-violet-400">
      <FolderOpen size={38} />
    </div>
  );
}

export default History;