import { useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Sparkles,
  WandSparkles,
  Globe,
  Smartphone,
  Monitor,
  Tablet,
  Code2,
  Eye,
  Copy,
  Download,
  RefreshCw,
  Send,
  Lightbulb,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
  Save,
} from "lucide-react";

type Device = "desktop" | "tablet" | "mobile";

interface Project {
  _id: string;
  title: string;
  prompt: string;
  html: string;
  createdAt?: string;
  updatedAt?: string;
}

interface ApiResponse {
  success?: boolean;
  message?: string;
  html?: string;
  project?: Project;
}

const API_URL =
  import.meta.env.VITE_API_URL ||
  "https://ai-product-builder-backend.onrender.com";

const fixHtml = (html: string) =>
  html.replace(/http:\/\/localhost:5000/g, API_URL);

async function readApiResponse(response: Response): Promise<ApiResponse> {
  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    throw new Error(
      response.ok
        ? "Server returned an invalid response. Please try again."
        : `Server error (${response.status}). Please try again.`,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new Error("Unable to read server response. Please try again.");
  }
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof TypeError) {
    return "Cannot connect to backend. Please check whether the backend server is running.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

function Builder() {
  const location = useLocation();
  const previewFrameRef = useRef<HTMLIFrameElement>(null);

  const existingProject = (location.state as { project?: Project } | null)
    ?.project;

  const [editingProjectId, setEditingProjectId] = useState<string | null>(
    existingProject?._id ?? null,
  );

  const [prompt, setPrompt] = useState(existingProject?.prompt ?? "");
  const [device, setDevice] = useState<Device>("desktop");
  const [activeTab, setActiveTab] = useState<"preview" | "code">("preview");

  const [generatedHtml, setGeneratedHtml] = useState<string | null>(
    existingProject ? fixHtml(existingProject.html) : null,
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSaved, setIsSaved] = useState(Boolean(existingProject));

  const generateWebsite = async () => {
    if (!prompt.trim()) {
      setError("Please enter a website description first.");
      return;
    }

    if (prompt.trim().length > 4000) {
      setError("Prompt cannot be longer than 4000 characters.");
      return;
    }

    setIsGenerating(true);
    setError("");
    setSaveError("");
    setSuccessMessage("");
    setIsSaved(false);

    try {
      const generateResponse = await fetch(`${API_URL}/api/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt: prompt.trim() }),
      });

      const generateData = await readApiResponse(generateResponse);

      if (!generateResponse.ok || !generateData.success) {
        throw new Error(
          generateData.message || "Website generation failed.",
        );
      }

      if (
        typeof generateData.html !== "string" ||
        !generateData.html.trim()
      ) {
        throw new Error("AI did not return valid website HTML.");
      }

      const html = generateData.html;

      setGeneratedHtml(html);
      setActiveTab("preview");

      const title =
        prompt.trim().length > 45
          ? `${prompt.trim().slice(0, 45)}...`
          : prompt.trim();

      const projectData = {
        title,
        prompt: prompt.trim(),
        html,
      };

      const saveUrl = editingProjectId
        ? `${API_URL}/api/projects/${editingProjectId}`
        : `${API_URL}/api/projects`;

      const saveMethod = editingProjectId ? "PUT" : "POST";

      try {
        const saveResponse = await fetch(saveUrl, {
          method: saveMethod,
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(projectData),
        });

        const saveData = await readApiResponse(saveResponse);

        if (!saveResponse.ok || !saveData.success) {
          throw new Error(saveData.message || "Project could not be saved.");
        }

        if (saveData.project?._id) {
          setEditingProjectId(saveData.project._id);
        }

        setIsSaved(true);
        setSuccessMessage("Website generated and project saved successfully!");
      } catch (saveErr) {
        setSaveError(
          `Website generated, but project saving failed: ${getErrorMessage(
            saveErr,
            "Please try saving again.",
          )}`,
        );
      }
    } catch (err) {
      setError(getErrorMessage(err, "Website generation failed."));
    } finally {
      setIsGenerating(false);
    }
  };

  const saveProject = async () => {
    if (!generatedHtml || !prompt.trim()) {
      setSaveError("Website HTML and prompt are required.");
      return;
    }

    setIsSaving(true);
    setSaveError("");
    setError("");
    setSuccessMessage("");

    const title =
      prompt.trim().length > 45
        ? `${prompt.trim().slice(0, 45)}...`
        : prompt.trim();

    try {
      const url = editingProjectId
        ? `${API_URL}/api/projects/${editingProjectId}`
        : `${API_URL}/api/projects`;

      const method = editingProjectId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          prompt: prompt.trim(),
          html: generatedHtml,
        }),
      });

      const data = await readApiResponse(response);

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to save project.");
      }

      if (data.project?._id) {
        setEditingProjectId(data.project._id);
      }

      setIsSaved(true);
      setSuccessMessage("Project changes saved successfully!");
    } catch (err) {
      setSaveError(getErrorMessage(err, "Unable to save project."));
    } finally {
      setIsSaving(false);
    }
  };

  const copyCode = async () => {
    if (!generatedHtml) return;

    try {
      await navigator.clipboard.writeText(generatedHtml);
      setError("");
      setSaveError("");
      setSuccessMessage("HTML code copied successfully!");
    } catch {
      setError(
        "Unable to copy code. Please use a secure browser connection and try again.",
      );
    }
  };

  const downloadCode = () => {
    if (!generatedHtml) return;

    try {
      const blob = new Blob([generatedHtml], {
        type: "text/html;charset=utf-8",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "generated-website.html";

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(url);

      setError("");
      setSuccessMessage("HTML file downloaded successfully!");
    } catch {
      setError("Unable to download HTML file. Please try again.");
    }
  };

  const resetBuilder = () => {
    setPrompt("");
    setGeneratedHtml(null);
    setError("");
    setSaveError("");
    setSuccessMessage("");
    setIsSaved(false);
    setActiveTab("preview");
    setDevice("desktop");
    setEditingProjectId(null);
  };

  const refreshPreview = () => {
    const iframe = previewFrameRef.current;

    if (iframe && generatedHtml) {
      iframe.srcdoc = generatedHtml;
    }
  };

  const deviceWidth = {
    desktop: "w-full",
    tablet: "w-full max-w-[768px]",
    mobile: "w-full max-w-[375px]",
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <div className="rounded-lg bg-violet-100 p-2 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400">
              <WandSparkles size={22} />
            </div>

            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              {editingProjectId ? "Edit Your Project" : "AI Website Builder"}
            </h1>
          </div>

          <p className="text-sm text-gray-500 dark:text-gray-400">
            Describe your idea and let AI build your website.
          </p>
        </div>

        <button
          onClick={resetBuilder}
          disabled={isGenerating || isSaving}
          className="flex items-center justify-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <RefreshCw size={16} />
          New Project
        </button>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-4 flex items-center gap-2">
          <Sparkles className="text-violet-500" size={20} />
          <h2 className="font-semibold text-gray-900 dark:text-white">
            Describe Your Website
          </h2>
        </div>

        <textarea
          value={prompt}
          onChange={(e) => {
            setPrompt(e.target.value);
            setError("");
            setSaveError("");
            setSuccessMessage("");
            setIsSaved(false);
          }}
          placeholder="Example: Create a modern portfolio website for a frontend developer with a dark theme, project section, skills, and contact form..."
          rows={7}
          maxLength={4000}
          className="w-full resize-y rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
        />

        <div className="mt-2 flex justify-between text-xs text-gray-400">
          <span>Be specific to get better results.</span>
          <span>{prompt.length}/4000</span>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-600 dark:bg-red-500/10 dark:text-red-400">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {saveError && (
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <p>{saveError}</p>
          </div>
        )}

        {successMessage && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-700 dark:bg-green-500/10 dark:text-green-400">
            <CheckCircle2 size={18} />
            <p>{successMessage}</p>
          </div>
        )}

        {isSaved && generatedHtml && (
          <div className="mt-2 flex items-center gap-2 text-xs text-green-600 dark:text-green-400">
            <CheckCircle2 size={14} />
            Saved to MongoDB
          </div>
        )}

        <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <Lightbulb size={16} className="text-amber-500" />
            Tip: Mention layout, colors, sections and design style.
          </div>

          <button
            onClick={generateWebsite}
            disabled={isGenerating || isSaving || !prompt.trim()}
            className="flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <LoaderCircle size={18} className="animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <Send size={17} />
                {editingProjectId ? "Update Website" : "Generate Website"}
              </>
            )}
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-col justify-between gap-4 border-b border-gray-200 p-4 dark:border-gray-800 sm:flex-row sm:items-center">
          <div className="flex items-center gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-800">
            <button
              onClick={() => setActiveTab("preview")}
              className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${
                activeTab === "preview"
                  ? "bg-white text-violet-600 shadow-sm dark:bg-gray-700 dark:text-violet-400"
                  : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              }`}
            >
              <Eye size={16} />
              Preview
            </button>

            <button
              onClick={() => setActiveTab("code")}
              className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${
                activeTab === "code"
                  ? "bg-white text-violet-600 shadow-sm dark:bg-gray-700 dark:text-violet-400"
                  : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              }`}
            >
              <Code2 size={16} />
              Code
            </button>
          </div>

          {generatedHtml && (
            <div className="flex flex-wrap items-center gap-2">
              {activeTab === "preview" && (
                <div className="flex items-center gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-800">
                  <button
                    onClick={() => setDevice("desktop")}
                    title="Desktop preview"
                    className={`rounded-md p-2 transition ${
                      device === "desktop"
                        ? "bg-white text-violet-600 shadow-sm dark:bg-gray-700 dark:text-violet-400"
                        : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                    }`}
                  >
                    <Monitor size={17} />
                  </button>

                  <button
                    onClick={() => setDevice("tablet")}
                    title="Tablet preview"
                    className={`rounded-md p-2 transition ${
                      device === "tablet"
                        ? "bg-white text-violet-600 shadow-sm dark:bg-gray-700 dark:text-violet-400"
                        : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                    }`}
                  >
                    <Tablet size={17} />
                  </button>

                  <button
                    onClick={() => setDevice("mobile")}
                    title="Mobile preview"
                    className={`rounded-md p-2 transition ${
                      device === "mobile"
                        ? "bg-white text-violet-600 shadow-sm dark:bg-gray-700 dark:text-violet-400"
                        : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                    }`}
                  >
                    <Smartphone size={17} />
                  </button>
                </div>
              )}

              <button
                onClick={copyCode}
                title="Copy HTML code"
                className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                <Copy size={17} />
              </button>

              <button
                onClick={downloadCode}
                title="Download HTML"
                className="rounded-lg border border-gray-200 p-2 text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                <Download size={17} />
              </button>

              <button
                onClick={saveProject}
                disabled={isSaving || isGenerating || isSaved}
                title="Save project changes"
                className="flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSaving ? (
                  <LoaderCircle size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                Save
              </button>
            </div>
          )}
        </div>

        {activeTab === "preview" && generatedHtml && (
          <div className="flex items-center gap-2 border-b border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-800 dark:bg-gray-950">
            <div className="flex gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" />
              <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
            </div>

            <div className="ml-3 flex flex-1 items-center gap-2 rounded-md bg-gray-100 px-3 py-1 text-xs text-gray-400 dark:bg-gray-800">
              <Globe size={13} />
              <span className="flex-1">ai-generated-website.com</span>

              <button
                onClick={refreshPreview}
                title="Refresh preview"
                className="rounded p-1 text-gray-500 hover:bg-gray-200 hover:text-violet-600 dark:hover:bg-gray-700"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>
        )}

        <div className="min-h-112.5 bg-gray-100 p-4 dark:bg-gray-950">
          {!generatedHtml ? (
            <div className="flex min-h-100 flex-col items-center justify-center text-center">
              <div className="mb-4 rounded-2xl bg-violet-100 p-5 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400">
                <WandSparkles size={38} />
              </div>

              <h3 className="text-lg font-semibold text-gray-800 dark:text-white">
                Your Website Preview
              </h3>

              <p className="mt-2 max-w-sm text-sm text-gray-500 dark:text-gray-400">
                Enter a prompt above and click Generate Website. Your
                AI-generated website will appear here.
              </p>
            </div>
          ) : activeTab === "preview" ? (
            <div className="flex justify-center">
              <div
                className={`${deviceWidth[device]} overflow-hidden rounded-lg bg-white shadow-lg transition-all duration-300`}
              >
                <iframe
                  ref={previewFrameRef}
                  title="AI Generated Website Preview"
                  srcDoc={generatedHtml}
                  sandbox="allow-scripts allow-forms allow-modals"
                  className="block h-162.5 w-full border-0 bg-white"
                />
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg bg-gray-950">
              <div className="flex items-center justify-between border-b border-gray-800 px-4 py-3">
                <span className="text-xs font-medium text-gray-400">
                  generated-website.html
                </span>
                <span className="text-xs text-gray-500">HTML</span>
              </div>

              <textarea
                value={generatedHtml}
                onChange={(e) => {
                  setGeneratedHtml(e.target.value);
                  setIsSaved(false);
                  setSuccessMessage("");
                  setSaveError("");
                }}
                spellCheck={false}
                className="min-h-137.5 w-full resize-y overflow-auto bg-gray-950 p-5 font-mono text-sm leading-6 text-green-300 outline-none"
                placeholder="Your generated HTML code will appear here..."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Builder;