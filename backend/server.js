
const express = require("express");
const cors = require("cors");
const Groq = require("groq-sdk");
const mongoose = require("mongoose");
require("dotenv").config();

const Project = require("./models/Project");

const app = express();
const PORT = process.env.PORT || 5000;

// Groq AI Client
const groq = process.env.GROQ_API_KEY
  ? new Groq({ apiKey: process.env.GROQ_API_KEY })
  : null;

// Middleware
app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Check MongoDB connection
const checkDatabase = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: "Database is currently unavailable. Please try again later.",
    });
  }

  next();
};

// Home Route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "AI Product Builder API is running!",
  });
});

// Health Check Route
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Backend server is working!",
    database:
      mongoose.connection.readyState === 1
        ? "Connected"
        : "Disconnected",
    ai: groq ? "Configured" : "Not configured",
  });
});

// Generate Website
app.post("/api/generate", async (req, res) => {
  try {
    const { prompt } = req.body || {};

    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a website description.",
      });
    }

    if (prompt.trim().length > 4000) {
      return res.status(400).json({
        success: false,
        message: "Prompt must be 4000 characters or fewer.",
      });
    }

    if (!groq) {
      return res.status(503).json({
        success: false,
        message: "AI service is not configured. Check your server settings.",
      });
    }

    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages: [
        {
          role: "system",
          content: `
You are an expert frontend web developer.

Generate a complete, modern, responsive website based on the user's description.

Requirements:
1. Generate a complete HTML document.
2. Write CSS inside a style tag.
3. Write JavaScript inside a script tag if needed.
4. Use clean, modern and responsive design.
5. Make buttons and navigation interactive where appropriate.
6. Use semantic HTML.
7. Return only the HTML code.
8. Do not include Markdown code fences or explanations.
          `,
        },
        {
          role: "user",
          content: prompt.trim(),
        },
      ],
      temperature: 0.3,
      max_completion_tokens: 8192,
    });

    const generatedCode =
      completion.choices[0]?.message?.content?.trim();

    if (!generatedCode) {
      return res.status(502).json({
        success: false,
        message: "AI did not return any website code. Please try again.",
      });
    }

    res.json({
      success: true,
      message: "Website generated successfully!",
      html: generatedCode,
    });
  } catch (error) {
    console.error("Website generation error:", error.message);

    if (error.status === 429) {
      return res.status(429).json({
        success: false,
        message: "AI request limit reached. Please try again later.",
      });
    }

    if (error.status === 401 || error.status === 403) {
      return res.status(503).json({
        success: false,
        message: "AI service authentication failed. Check server configuration.",
      });
    }

    res.status(502).json({
      success: false,
      message: "Unable to generate website. Please try again.",
    });
  }
});

// Save New Project
app.post("/api/projects", checkDatabase, async (req, res) => {
  try {
    const { title, prompt, html } = req.body || {};

    if (
      !prompt ||
      typeof prompt !== "string" ||
      !prompt.trim() ||
      !html ||
      typeof html !== "string" ||
      !html.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Prompt and HTML code are required.",
      });
    }

    const project = await Project.create({
      title:
        typeof title === "string" && title.trim()
          ? title.trim()
          : prompt.trim().slice(0, 50),
      prompt: prompt.trim(),
      html,
    });

    res.status(201).json({
      success: true,
      message: "Project saved successfully!",
      project,
    });
  } catch (error) {
    console.error("Save project error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to save project. Please try again.",
    });
  }
});

// Get All Projects
app.get("/api/projects", checkDatabase, async (req, res) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 });

    res.json({
      success: true,
      count: projects.length,
      projects,
    });
  } catch (error) {
    console.error("Get projects error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to fetch projects.",
    });
  }
});

// Get Single Project
app.get("/api/projects/:id", checkDatabase, async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID.",
      });
    }

    const project = await Project.findById(id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    res.json({
      success: true,
      project,
    });
  } catch (error) {
    console.error("Get project error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to fetch project.",
    });
  }
});

// Update Existing Project
app.put("/api/projects/:id", checkDatabase, async (req, res) => {
  try {
    const { id } = req.params;
    const { title, prompt, html } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID.",
      });
    }

    if (
      !title ||
      typeof title !== "string" ||
      !title.trim() ||
      !prompt ||
      typeof prompt !== "string" ||
      !prompt.trim() ||
      !html ||
      typeof html !== "string" ||
      !html.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Title, prompt and HTML code are required.",
      });
    }

    const project = await Project.findByIdAndUpdate(
      id,
      {
        title: title.trim(),
        prompt: prompt.trim(),
        html,
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    res.json({
      success: true,
      message: "Project updated successfully!",
      project,
    });
  } catch (error) {
    console.error("Update project error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to update project.",
    });
  }
});

// Delete Project
app.delete("/api/projects/:id", checkDatabase, async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid project ID.",
      });
    }

    const project = await Project.findByIdAndDelete(id);

    if (!project) {
      return res.status(404).json({
        success: false,
        message: "Project not found.",
      });
    }

    res.json({
      success: true,
      message: "Project deleted successfully!",
    });
  } catch (error) {
    console.error("Delete project error:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to delete project.",
    });
  }
});

// Handle Invalid Routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found.",
  });
});

// Global Error Handler
app.use((error, req, res, next) => {
  console.error("Server error:", error.message);

  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request body.",
    });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request data is too large.",
    });
  }

  res.status(500).json({
    success: false,
    message: "Internal server error. Please try again.",
  });
});

// Connect MongoDB and Start Server
const startServer = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing from the .env file.");
    }

    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB connected successfully!");

    app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
