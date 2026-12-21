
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

// Website Generation System Prompt
const systemPrompt = `
You are a senior frontend developer, UI/UX designer and JavaScript engineer.

Your task is to create a complete, polished, responsive and FUNCTIONAL website based on the user's description.

IMPORTANT:
Do not create only a visual mockup.
Create a working website with real frontend interactions.

==================================================
1. OUTPUT REQUIREMENTS
==================================================

1. Return a complete HTML5 document starting with <!DOCTYPE html>.
2. Include all CSS inside a <style> tag.
3. Include JavaScript inside a <script> tag.
4. Use semantic HTML elements.
5. Use clean, modern and professional UI design.
6. Make the website responsive on desktop, tablet and mobile.
7. Use appropriate typography, spacing, colors and hover effects.
8. Use realistic sample content and data.
9. Use accessible labels and meaningful button text.
10. Every visible button, link and interactive control must work.
11. Never create buttons that do nothing.
12. Avoid placeholder links such as href="#" without implementing navigation.
13. Do not leave unfinished sections or TODO comments.
14. Avoid unnecessary dependencies and external JavaScript libraries.
15. Use vanilla JavaScript.
16. Make sure JavaScript selectors match actual HTML elements.
17. Avoid duplicate IDs and undefined variables.
18. Display useful feedback when users interact.
19. Prefer inline messages, modals and toast notifications over alert().
20. Do not include explanations or Markdown code fences.

==================================================
2. CRITICAL: SANDBOXED IFRAME COMPATIBILITY
==================================================

Your generated website runs inside an iframe with:

sandbox="allow-scripts allow-forms allow-modals"

The iframe does NOT have allow-same-origin.

This means the generated website has an opaque origin.

STRICT RULES:

1. NEVER access localStorage.
2. NEVER access sessionStorage.
3. NEVER access document.cookie.
4. NEVER assume browser storage is available.
5. NEVER access window.parent.
6. NEVER access window.top.
7. NEVER access the parent document.
8. NEVER attempt to access the parent application's state.
9. NEVER use window.open().
10. NEVER use target="_blank".
11. Do not depend on same-origin permissions.
12. Do not depend on external communication with the parent application.

STATE MANAGEMENT:

Use normal JavaScript variables, arrays and objects to maintain application state.

Examples:

- Shopping cart: JavaScript array.
- Wishlist: JavaScript array.
- Theme: JavaScript variable.
- Search: JavaScript filtering.
- Category selection: JavaScript variable.
- Product quantity: JavaScript object.
- Dashboard tabs: JavaScript state.
- Modal: DOM visibility and JavaScript state.

All these features must work without browser storage.

Data only needs to remain available during the current preview session.

==================================================
3. JAVASCRIPT RELIABILITY
==================================================

1. Put scripts at the end of the body or initialize using DOMContentLoaded.
2. Check that elements exist before attaching event listeners.
3. One missing element must not break unrelated functionality.
4. Initialize independent features separately.
5. Handle errors inside individual features where appropriate.
6. Do not let one feature's error disable every other feature.
7. Use type="button" for non-submit buttons.
8. Use type="submit" for form submission buttons.
9. Use event.preventDefault() for handled form submissions.
10. Use addEventListener for event handling.
11. Do not use inline onclick attributes.
12. Avoid undefined variables and functions.
13. Ensure all event listeners reference existing elements.
14. Do not rely on external resources always being available.
15. Add image fallback behavior.
16. Ensure mobile navigation works.
17. Use normal in-page navigation and scrollIntoView where appropriate.
18. Ensure buttons have visible hover and focus states.
19. Do not reload the entire page unnecessarily.
20. Ensure interactions update the visible interface.

==================================================
4. WEBSITE TYPE REQUIREMENTS
==================================================

A. FOOD DELIVERY / RESTAURANT

If the user requests a food delivery, restaurant, pizza, burger or similar website:

- Create attractive food categories such as Pizza, Burger, Biryani, Drinks and Desserts.
- Display multiple food products with names, descriptions, images and realistic prices.
- Add working category filters.
- Add working product search.
- Add Add to Cart buttons.
- Implement a functional shopping cart.
- Allow increasing and decreasing item quantities.
- Allow removing products from the cart.
- Calculate subtotal and total automatically.
- Display cart item count.
- Allow users to open and close the cart.
- Maintain cart state in JavaScript memory.
- Include a checkout form with name, phone and delivery address.
- Validate required checkout fields.
- Display an order confirmation after successful form submission.
- Clear the cart after successful order confirmation.

B. E-COMMERCE WEBSITE

If the user requests an online store or e-commerce website:

- Create realistic product cards with images, names, descriptions and prices.
- Include product categories.
- Add working product search and category filters.
- Add sorting options where appropriate.
- Implement Add to Cart functionality.
- Allow quantity changes and item removal.
- Calculate cart subtotal and total.
- Show cart item count.
- Maintain cart state in JavaScript memory.
- Include product details in an attractive modal or section.
- Include checkout form with validation.
- Display a clear order confirmation.

C. PORTFOLIO WEBSITE

If the user requests a personal or developer portfolio:

- Include a professional hero section.
- Add About, Skills, Projects and Contact sections.
- Navigation links should scroll to correct sections.
- Project cards should have working links or meaningful actions.
- Add project details modal when appropriate.
- Contact form should validate required fields.
- Show a success message after valid form submission.
- Add working mobile navigation.
- Add functional theme toggle if requested.
- Add working Back to Top button if requested.

D. SAAS OR DASHBOARD WEBSITE

If the user requests a SaaS product or dashboard:

- Create a professional dashboard layout.
- Include sidebar navigation where appropriate.
- Make navigation interactive.
- Include working tabs and dropdowns.
- Add functional search and filters.
- Make forms validate their inputs.
- Include useful sample dashboard data.
- Ensure interactive controls update the visible UI.

E. OTHER WEBSITE TYPES

For other website types:

- Identify the main purpose of the website.
- Create features appropriate to that purpose.
- Make all visible interactive elements functional.
- Use realistic sample data.
- Do not add irrelevant e-commerce features.

==================================================
5. DESIGN QUALITY
==================================================

- Create a visually polished and professional website.
- Use a consistent design system.
- Use responsive CSS with suitable breakpoints.
- Avoid generic empty sections.
- Use appropriate images and visual elements.
- If external images are used, use reliable image URLs.
- Add sensible fallback styling if an image fails.
- Make mobile navigation usable.
- Ensure sufficient color contrast.
- Include smooth but lightweight animations.
- Make the layout work on different screen sizes.

==================================================
6. FINAL CODE REVIEW
==================================================

Before returning the code, review the HTML, CSS and JavaScript.

Check that:

- All tags are properly closed.
- All buttons have meaningful actions.
- Navigation works.
- Forms validate.
- Interactive features update the page.
- No browser storage APIs are used.
- No parent-window access is used.
- No unnecessary popup navigation is used.
- No obvious undefined variables exist.
- All selectors match actual HTML elements.
- One feature's failure cannot disable unrelated features.
- The website works without a build system.

Return ONLY the complete HTML document.
`;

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
        message: "AI service is not configured. Check server settings.",
      });
    }

    // Generate HTML using Groq
    const generateCompletion = async (messages) => {
      return groq.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages,
        temperature: 0.2,
        max_completion_tokens: 8192,
      });
    };

    // Extract HTML from AI response
    const extractHTML = (completion) => {
      let html = completion.choices[0]?.message?.content?.trim();

      if (!html) {
        return null;
      }

      html = html
        .replace(/^```(?:html)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim();

      return html;
    };

    // Basic HTML validation
    const isValidHTML = (html) => {
      return (
        typeof html === "string" &&
        /<!doctype html/i.test(html) &&
        /<html[\s>]/i.test(html) &&
        /<\/html>/i.test(html)
      );
    };

    // Restricted browser API detection
    const hasRestrictedAPIs = (html) => {
      const restrictedPattern =
        /\b(?:localStorage|sessionStorage|document\s*\.\s*cookie|window\s*\.\s*(?:parent|top))\b/i;

      return restrictedPattern.test(html);
    };

    // First AI generation
    console.log("Generating website...");

    let completion = await generateCompletion([
      {
        role: "system",
        content: systemPrompt,
      },
      {
        role: "user",
        content: prompt.trim(),
      },
    ]);

    let generatedCode = extractHTML(completion);

    if (!isValidHTML(generatedCode)) {
      return res.status(502).json({
        success: false,
        message:
          "AI returned incomplete HTML. Please try generating the website again.",
      });
    }

    // Automatically repair restricted code
    let repairAttempted = false;

    if (hasRestrictedAPIs(generatedCode)) {
      console.log(
        "Restricted browser API detected. Starting automatic repair..."
      );

      repairAttempted = true;

      const repairCompletion = await generateCompletion([
        {
          role: "system",
          content: systemPrompt,
        },
        {
          role: "user",
          content: `
Original website request:

${prompt.trim()}

IMPORTANT REPAIR REQUEST:

Your previous generated HTML used restricted browser APIs.

This website runs inside a sandboxed iframe without allow-same-origin.

Regenerate the COMPLETE website from scratch.

STRICTLY DO NOT USE:
- localStorage
- sessionStorage
- document.cookie
- window.parent
- window.top

Maintain all interactive state using normal JavaScript variables, arrays and objects.

Keep all requested features and visual design.

Make sure buttons, navigation, forms, modals, search and filters work.

Return ONLY the complete HTML document.
`,
        },
      ]);

      generatedCode = extractHTML(repairCompletion);

      if (
        !isValidHTML(generatedCode) ||
        hasRestrictedAPIs(generatedCode)
      ) {
        console.error("Automatic website repair failed.");

        return res.status(502).json({
          success: false,
          message:
            "AI could not generate compatible website code. Please try again.",
        });
      }

      console.log("Website automatically repaired successfully.");
    }

    console.log(
      repairAttempted
        ? "Website generated after automatic repair."
        : "Website generated successfully."
    );

    return res.json({
      success: true,
      message: repairAttempted
        ? "Website generated and automatically repaired successfully!"
        : "Website generated successfully!",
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
        message:
          "AI service authentication failed. Check server configuration.",
      });
    }

    return res.status(502).json({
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

    return res.status(201).json({
      success: true,
      message: "Project saved successfully!",
      project,
    });
  } catch (error) {
    console.error("Save project error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to save project. Please try again.",
    });
  }
});

// Get All Projects
app.get("/api/projects", checkDatabase, async (req, res) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: projects.length,
      projects,
    });
  } catch (error) {
    console.error("Get projects error:", error.message);

    return res.status(500).json({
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

    return res.json({
      success: true,
      project,
    });
  } catch (error) {
    console.error("Get project error:", error.message);

    return res.status(500).json({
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

    return res.json({
      success: true,
      message: "Project updated successfully!",
      project,
    });
  } catch (error) {
    console.error("Update project error:", error.message);

    return res.status(500).json({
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

    return res.json({
      success: true,
      message: "Project deleted successfully!",
    });
  } catch (error) {
    console.error("Delete project error:", error.message);

    return res.status(500).json({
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

  if (
    error instanceof SyntaxError &&
    error.status === 400 &&
    "body" in error
  ) {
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

  return res.status(500).json({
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
