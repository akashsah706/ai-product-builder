
const express = require("express");
const cors = require("cors");
const Groq = require("groq-sdk");
const mongoose = require("mongoose");
require("dotenv").config();

const Project = require("./models/Project");

const app = express();
const PORT = process.env.PORT || 5000;

const groq = process.env.GROQ_API_KEY
  ? new Groq({ apiKey: process.env.GROQ_API_KEY })
  : null;

// ==================================================
// MIDDLEWARE
// ==================================================

app.use(
  cors({
    origin: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400,
  }),
);

app.use(express.json({ limit: "10mb" }));

// ==================================================
// CONFIGURATION
// ==================================================

const MAX_IMAGE_QUERIES_PER_WEBSITE = 30;
const IMAGE_CACHE_TTL = 24 * 60 * 60 * 1000;
const MAX_IMAGE_RETRIES = 2;

const openverseCache = new Map();
const commonsCache = new Map();

// ==================================================
// DATABASE CHECK
// ==================================================

const checkDatabase = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: "Database is currently unavailable.",
    });
  }

  next();
};

// ==================================================
// BASIC ROUTES
// ==================================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "AI Product Builder API is running!",
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Backend server is working!",
    database:
      mongoose.connection.readyState === 1 ? "Connected" : "Disconnected",
    ai: groq ? "Configured" : "Not configured",
  });
});

// ==================================================
// IMAGE HELPERS
// ==================================================

const cleanMetadata = (value) => {
  if (!value) return "";

  return String(value)
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
};

const getCachedImage = (cache, key) => {
  const cached = cache.get(key);

  if (cached && Date.now() - cached.savedAt < IMAGE_CACHE_TTL) {
    return cached.image;
  }

  if (cached) {
    cache.delete(key);
  }

  return null;
};

const saveCachedImage = (cache, key, image) => {
  cache.set(key, {
    image,
    savedAt: Date.now(),
  });
};

// ==================================================
// PEXELS IMAGE SEARCH
// ==================================================

const searchPexels = async (query) => {
  if (!process.env.PEXELS_API_KEY) return null;

  try {
    const response = await fetch(
      "https://api.pexels.com/v1/search?per_page=1&query=" +
        encodeURIComponent(query),
      {
        headers: { Authorization: process.env.PEXELS_API_KEY },
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!response.ok) {
      console.warn("Pexels status:", response.status);
      return null;
    }

    const photo = (await response.json()).photos?.[0];
    if (!photo) return null;

    return {
      url: photo.src.large,
      thumbnail: photo.src.medium,
      title: photo.alt || query,
      creator: photo.photographer,
      license: "Pexels License",
      licenseVersion: "",
      licenseUrl: "https://www.pexels.com/license/",
      sourceUrl: photo.url,
      provider: "Pexels",
    };
  } catch (error) {
    console.warn("Pexels error:", error.message);
    return null;
  }
};

// ==================================================
// OPENVERSE IMAGE SEARCH
// ==================================================

const searchOpenverseOnly = async (query) => {
  const cacheKey = query.toLowerCase();
  const cached = getCachedImage(openverseCache, cacheKey);

  if (cached) return cached;

  const url = new URL("https://api.openverse.org/v1/images/");

  url.searchParams.set("q", query);
  url.searchParams.set("page_size", "10");
  url.searchParams.set("license", "cc0,pdm");

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 12000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      console.warn(`Openverse returned ${response.status}: ${query}`);
      return null;
    }

    const data = await response.json();

    const results = Array.isArray(data.results) ? data.results : [];

    const item = results.find((result) => {
      return typeof result.url === "string" && /^https:\/\//i.test(result.url);
    });

    if (!item) {
      console.warn("Openverse found no usable image:", query);
      return null;
    }

    const image = {
      url: item.url,
      thumbnail: item.thumbnail || item.url,
      title: item.title || query,
      creator: item.creator || "",
      license: item.license || "",
      licenseVersion: item.license_version || "",
      licenseUrl: item.license_url || "",
      sourceUrl: item.foreign_landing_url || "",
      provider: "Openverse",
    };

    saveCachedImage(openverseCache, cacheKey, image);

    return image;
  } catch (error) {
    console.warn("Openverse search error:", error.message);
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

// ==================================================
// WIKIMEDIA COMMONS IMAGE SEARCH
// ==================================================

const searchWikimediaCommons = async (query) => {
  const cacheKey = query.toLowerCase();
  const cached = getCachedImage(commonsCache, cacheKey);

  if (cached) return cached;

  const url = new URL("https://commons.wikimedia.org/w/api.php");

  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", query);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", "10");
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|extmetadata|mime");
  url.searchParams.set("iiurlwidth", "1000");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 15000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "AIProductBuilder/1.0 (website image search)",
      },
    });

    if (!response.ok) {
      console.warn("Wikimedia returned status:", response.status);
      return null;
    }

    const data = await response.json();

    const pages = Object.values(data.query?.pages || {});

    const page = pages.find((item) => {
      const info = item.imageinfo?.[0];

      return (
        info &&
        typeof info.url === "string" &&
        /^https:\/\//i.test(info.url) &&
        /^image\/(jpeg|png|webp|gif)$/i.test(info.mime || "")
      );
    });

    if (!page) {
      console.warn("Wikimedia found no usable image:", query);
      return null;
    }

    const info = page.imageinfo[0];
    const metadata = info.extmetadata || {};

    const image = {
      url: info.thumburl || info.url,
      thumbnail: info.thumburl || info.url,
      title:
        cleanMetadata(metadata.ObjectName?.value) ||
        page.title.replace(/^File:/, ""),
      creator: cleanMetadata(
        metadata.Artist?.value || metadata.Credit?.value || info.user || "",
      ),
      license: cleanMetadata(metadata.LicenseShortName?.value || ""),
      licenseVersion: "",
      licenseUrl: cleanMetadata(metadata.LicenseUrl?.value || ""),
      sourceUrl:
        info.descriptionurl ||
        "https://commons.wikimedia.org/wiki/" +
          encodeURIComponent(page.title.replace(/ /g, "_")),
      provider: "Wikimedia Commons",
    };

    saveCachedImage(commonsCache, cacheKey, image);

    return image;
  } catch (error) {
    console.warn("Wikimedia search error:", error.message);
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

// ==================================================
// SMART SEARCH QUERY GENERATOR
// ==================================================

const buildImageSearchQueries = (query) => {
  const original = String(query || "")
    .trim()
    .slice(0, 160);

  const stopWords = new Set(
    (
      "a an the with on in at of for and or by from showing featuring " +
      "image photo picture view beautiful amazing large small big fresh " +
      "delicious tasty premium modern professional high quality front " +
      "side close up three quarter top down"
    ).split(" "),
  );

  const words = original
    .toLowerCase()
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .filter((word) => word && !stopWords.has(word));

  const candidates = [
    original,
    words.join(" "),
    words.slice(0, 2).join(" "),
    words.slice(-2).join(" "),
  ];

  return [...new Set(candidates.filter((item) => item.length >= 2))];
};

// ==================================================
// AUTOMATIC IMAGE PROVIDER FALLBACK
// ==================================================

const searchOpenverseImage = async (query) => {
  for (const searchQuery of buildImageSearchQueries(query)) {
    console.log("Trying image search:", searchQuery);

    const image =
      (await searchPexels(searchQuery)) ||
      (await searchOpenverseOnly(searchQuery)) ||
      (await searchWikimediaCommons(searchQuery));

    if (image) {
      console.log(`Image found (${image.provider}):`, searchQuery);
      return image;
    }
  }

  console.warn("No image found after all fallback searches:", query);
  return null;
};

// ==================================================
// IMAGE API
// ==================================================

app.get("/api/images", async (req, res) => {
  try {
    const query =
      typeof req.query.query === "string" ? req.query.query.trim() : "";

    if (!query) {
      return res.status(400).json({
        success: false,
        message: "Image search query is required.",
      });
    }

    if (query.length > 160) {
      return res.status(400).json({
        success: false,
        message: "Image search query is too long.",
      });
    }

    const image = await searchOpenverseImage(query);

    return res.json({
      success: true,
      image,
      provider: image?.provider || null,
    });
  } catch (error) {
    console.error("Image API error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to search for an image.",
    });
  }
});

// ==================================================
// HTML ATTRIBUTE HELPERS
// ==================================================

const escapeAttribute = (value) => {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
};

// ==================================================
// STATIC IMAGE LOADER
// ==================================================

const addRelevantImages = async (html) => {
  const imageTags = [...html.matchAll(/<img\b[^>]*>/gi)];
  const queries = [];

  for (const match of imageTags) {
    const queryMatch = match[0].match(
      /\bdata-image-query\s*=\s*(["'])(.*?)\1/i,
    );

    if (queryMatch && queryMatch[2].trim()) {
      queries.push(queryMatch[2].trim());
    }
  }

  const uniqueQueries = [
    ...new Map(queries.map((query) => [query.toLowerCase(), query])).values(),
  ].slice(0, MAX_IMAGE_QUERIES_PER_WEBSITE);

  const imageResults = new Map();

  for (const query of uniqueQueries) {
    const image = await searchOpenverseImage(query);
    imageResults.set(query.toLowerCase(), image);
  }

  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const queryMatch = tag.match(/\bdata-image-query\s*=\s*(["'])(.*?)\1/i);

    if (!queryMatch) return tag;

    const query = queryMatch[2].trim();
    const image = imageResults.get(query.toLowerCase());

    if (!image) return tag;

    let updated = tag;
    const imageUrl = escapeAttribute(image.url);

    if (/\bsrc\s*=\s*(["']).*?\1/i.test(updated)) {
      updated = updated.replace(
        /\bsrc\s*=\s*(["']).*?\1/i,
        `src="${imageUrl}"`,
      );
    } else {
      updated = updated.replace(/^<img\b/i, `<img src="${imageUrl}"`);
    }

    updated = updated.replace(/\sdata-image-query\s*=\s*(["']).*?\1/i, "");

    updated = updated.replace(
      />$/,
      ` data-image-source="${escapeAttribute(
        image.sourceUrl,
      )}" data-image-creator="${escapeAttribute(
        image.creator,
      )}" data-image-license="${escapeAttribute(
        image.license,
      )}" data-image-license-url="${escapeAttribute(
        image.licenseUrl,
      )}" data-image-provider="${escapeAttribute(image.provider)}">`,
    );

    if (!/\balt\s*=/i.test(updated)) {
      updated = updated.replace(
        /^<img\b/i,
        `<img alt="${escapeAttribute(image.title)}"`,
      );
    }

    return updated;
  });
};

// ==================================================
// DYNAMIC IMAGE LOADER
// ==================================================

const injectDynamicImageLoader = (html, backendBaseUrl) => {
  const script = `
<script>
(function () {
  "use strict";

  const API_BASE = ${JSON.stringify(backendBaseUrl)};
  const MAX_QUERIES = ${MAX_IMAGE_QUERIES_PER_WEBSITE};
  const MAX_RETRIES = ${MAX_IMAGE_RETRIES};

  const processedImages = new WeakSet();
  const imageCache = new Map();
  const searchedQueries = new Set();

  function loadImage(img) {
    if (!(img instanceof HTMLImageElement)) return;

    const query = img.getAttribute("data-image-query");

    if (!query || !query.trim()) return;
    if (processedImages.has(img)) return;

    const cleanQuery = query.trim().slice(0, 160);
    const cacheKey = cleanQuery.toLowerCase();

    if (!imageCache.has(cacheKey)) {
      if (
        !searchedQueries.has(cacheKey) &&
        searchedQueries.size >= MAX_QUERIES
      ) {
        console.warn("Image query limit reached:", cleanQuery);
        return;
      }

      searchedQueries.add(cacheKey);

      const request = (async function () {
        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
          try {
            const response = await fetch(
              API_BASE +
              "/api/images?query=" +
              encodeURIComponent(cleanQuery),
              { method: "GET", mode: "cors" }
            );

            if (!response.ok) {
              throw new Error("Image request failed: " + response.status);
            }

            const data = await response.json();

            if (data && data.success && data.image && data.image.url) {
              return data.image;
            }
          } catch (error) {
            console.warn(
              "Image loading attempt failed:",
              attempt + 1,
              error.message
            );
          }

          if (attempt < MAX_RETRIES) {
            await new Promise(function (resolve) {
              setTimeout(resolve, 1000 * (attempt + 1));
            });
          }
        }

        return null;
      })();

      imageCache.set(cacheKey, request);
    }

    processedImages.add(img);

    imageCache.get(cacheKey).then(function (image) {
      if (!image || !image.url) {
        console.warn("No image available for:", cleanQuery);
        return;
      }

      img.src = image.url;

      if (!img.getAttribute("alt")) {
        img.alt = image.title || cleanQuery;
      }

      const details = {
        "data-image-creator": image.creator,
        "data-image-license": image.license,
        "data-image-license-url": image.licenseUrl,
        "data-image-source": image.sourceUrl,
        "data-image-provider": image.provider
      };

      Object.keys(details).forEach(function (name) {
        if (details[name]) img.setAttribute(name, details[name]);
      });

      img.removeAttribute("data-image-query");
    });
  }

  function scanImages(root) {
    if (!root) return;

    if (
      root instanceof HTMLImageElement &&
      root.hasAttribute("data-image-query")
    ) {
      loadImage(root);
    }

    if (root.querySelectorAll) {
      root.querySelectorAll("img[data-image-query]").forEach(loadImage);
    }
  }

  function startImageLoader() {
    scanImages(document);

    const observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        if (mutation.type === "childList") {
          mutation.addedNodes.forEach(function (node) {
            if (node.nodeType === 1) {
              scanImages(node);
            }
          });
        }

        if (
          mutation.type === "attributes" &&
          mutation.target instanceof HTMLImageElement
        ) {
          loadImage(mutation.target);
        }
      });
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-image-query"]
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startImageLoader, {
      once: true
    });
  } else {
    startImageLoader();
  }
})();
</script>
`;

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, script + "\n</body>");
  }

  return html + script;
};

// ==================================================
// AI WEBSITE GENERATION PROMPT
// ==================================================

const systemPrompt = `
You are a senior frontend developer, UI/UX designer and JavaScript engineer.

Create a complete, polished, responsive and functional website based on the user's description.

OUTPUT:
1. Return a complete HTML5 document starting with <!DOCTYPE html>.
2. Put CSS inside a style tag.
3. Put JavaScript inside a script tag.
4. Use semantic HTML.
5. Make the website responsive on desktop, tablet and mobile.
6. Use vanilla JavaScript.
7. Do not use Markdown code fences or explanations.
8. Every visible button, link and interactive control must work.
9. Do not leave TODO comments or unfinished sections.
10. Use realistic content and data.

SANDBOX COMPATIBILITY:

The website runs inside:
sandbox="allow-scripts allow-forms allow-modals"

NEVER use:
- localStorage
- sessionStorage
- document.cookie
- window.parent
- window.top
- window.open()
- target="_blank"

Use normal JavaScript variables, arrays and objects for application state.

JAVASCRIPT RELIABILITY:

- Initialize scripts safely.
- Check elements before attaching event listeners.
- Use addEventListener.
- Use type="button" for normal buttons.
- Use type="submit" for forms.
- Prevent default form submission when needed.
- Keep independent features from breaking one another.
- Add image fallback behavior.
- Make navigation, forms, search, filters and modals functional.
- Do not use inline onclick attributes.

IMAGE REQUIREMENTS — CRITICAL:

Every meaningful content image MUST use an img element with a descriptive data-image-query attribute.

This includes:
- Hero images
- Product images
- Food images
- Category images
- Gallery images
- Blog article images
- Service images
- Portfolio project images
- Destination images
- Other relevant content photography

Use a specific query describing the exact image subject.

Examples:
- data-image-query="fresh margherita pizza with basil on wooden table"
- data-image-query="grilled barbecue chicken pizza with melted cheese"
- data-image-query="red sports car front three quarter view"
- data-image-query="modern fashion clothing on studio model"
- data-image-query="Saturn planet rings in deep space"
- data-image-query="modern frontend developer workspace"

Do not use generic queries such as "image" or "photo".

DYNAMIC JAVASCRIPT IMAGES:

If images are created using JavaScript, every generated img element MUST include data-image-query.

Example:

const products = [
  {
    name: "Margherita Pizza",
    imageQuery: "fresh margherita pizza with basil"
  },
  {
    name: "BBQ Chicken Pizza",
    imageQuery: "barbecue chicken pizza with melted cheese"
  }
];

card.innerHTML = \`
  <img
    src="https://placehold.co/400x300"
    alt="\${products[i].name}"
    data-image-query="\${products[i].imageQuery}"
  >
\`;

Never omit data-image-query from dynamically created content images.

Do not use data-image-query on logos, icons, avatars or decorative symbols.

Use img elements instead of CSS background images for meaningful content photography.

Do not use external image URLs directly when a data-image-query can be used.

WEBSITE TYPE REQUIREMENTS:

RESTAURANT / FOOD DELIVERY:
- Add food categories.
- Add realistic food products with names, descriptions and prices.
- Add relevant product images.
- Add working category filters and search.
- Add Add to Cart buttons.
- Implement cart quantity changes and item removal.
- Calculate subtotal and total.
- Show cart count.
- Add checkout form with name, phone and address.
- Validate checkout form.
- Show order confirmation.
- Clear cart after successful order.

E-COMMERCE:
- Add realistic product cards and relevant images.
- Add categories, search and sorting.
- Implement cart functionality.
- Add product details modal.
- Add checkout form and validation.
- Show order confirmation.

PORTFOLIO:
- Add Hero, About, Skills, Projects and Contact.
- Use relevant project images where appropriate.
- Navigation must scroll to correct sections.
- Add working project actions.
- Add contact form validation.
- Add mobile navigation.

SAAS / DASHBOARD:
- Add professional dashboard layout.
- Add functional sidebar navigation.
- Add working tabs, dropdowns, search and filters.
- Add forms with validation.
- Use realistic sample data.

OTHER WEBSITE TYPES:
Identify the website's purpose and create relevant sections and functionality.
Do not add irrelevant e-commerce features.

DESIGN:
- Use consistent colors, typography and spacing.
- Use polished professional UI.
- Use responsive CSS.
- Use meaningful images.
- Add hover and focus states.
- Ensure sufficient color contrast.
- Add lightweight animations.

FINAL REVIEW:
Before returning the website:
- Check HTML, CSS and JavaScript.
- Check buttons, links, navigation, forms and interactions.
- Check that restricted browser storage APIs are not used.
- Check that every meaningful content image has a data-image-query.
- Check that dynamically generated image templates also include data-image-query.
- Do not omit images from product cards or other repeated content.

Return ONLY the complete HTML document.
`;

// ==================================================
// GENERATE WEBSITE
// ==================================================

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
        message: "AI service is not configured.",
      });
    }

    const generateCompletion = async (messages) => {
      return groq.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages,
        temperature: 0.2,
        max_completion_tokens: 8192,
      });
    };

    const extractHTML = (completion) => {
      let html = completion.choices[0]?.message?.content?.trim();

      if (!html) return null;

      html = html
        .replace(/^```(?:html)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim();

      return html;
    };

    const isValidHTML = (html) => {
      return (
        typeof html === "string" &&
        /<!doctype html/i.test(html) &&
        /<html[\s>]/i.test(html) &&
        /<\/html>/i.test(html)
      );
    };

    const hasRestrictedAPIs = (html) => {
      const restrictedPattern =
        /\b(?:localStorage|sessionStorage|document\s*\.\s*cookie|window\s*\.\s*(?:parent|top))\b/i;

      return restrictedPattern.test(html);
    };

    console.log("Generating website...");

    let completion = await generateCompletion([
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt.trim() },
    ]);

    let generatedCode = extractHTML(completion);

    if (!isValidHTML(generatedCode)) {
      return res.status(502).json({
        success: false,
        message: "AI returned incomplete HTML. Please generate again.",
      });
    }

    let repairAttempted = false;

    if (hasRestrictedAPIs(generatedCode)) {
      console.log("Restricted API detected. Repairing website...");

      repairAttempted = true;

      const repairCompletion = await generateCompletion([
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `
Original website request:

${prompt.trim()}

Regenerate the COMPLETE website.

Do not use localStorage, sessionStorage, document.cookie,
window.parent or window.top.

Maintain application state using normal JavaScript variables.

Keep all requested features, images and design.

Return ONLY the complete HTML document.
`,
        },
      ]);

      generatedCode = extractHTML(repairCompletion);

      if (!isValidHTML(generatedCode) || hasRestrictedAPIs(generatedCode)) {
        console.error("Automatic repair failed.");

        return res.status(502).json({
          success: false,
          message:
            "AI could not generate compatible website code. Please try again.",
        });
      }

      console.log("Website repaired successfully.");
    }

    // Resolve static images (script templates ko chhod kar).
    const parts = generatedCode.split(/(<script\b[\s\S]*?<\/script>)/gi);

    for (let i = 0; i < parts.length; i += 2) {
      parts[i] = await addRelevantImages(parts[i]);
    }

    generatedCode = parts.join("");

    const protocol =
      req.get("x-forwarded-proto")?.split(",")[0] || req.protocol;

    const backendBaseUrl = `${protocol}://${req.get("host")}`;

    const navFix = `<script>
document.addEventListener("click", function (e) {
  var a = e.target.closest("a[href]");
  if (!a) return;
  var href = a.getAttribute("href");
  if (href.indexOf("mailto:") === 0 || href.indexOf("tel:") === 0) return;

  e.preventDefault();
  var id = href.split("#")[1];
  var section = id && document.getElementById(id);

  if (section) section.scrollIntoView({ behavior: "smooth" });
  else window.scrollTo({ top: 0, behavior: "smooth" });
});
</script>`;

    generatedCode = generatedCode.replace(
      /<\/body>/i,
      () => navFix + "\n</body>",
    );

    // Inject dynamic image loader.
    generatedCode = injectDynamicImageLoader(generatedCode, backendBaseUrl);

    console.log("Website generated successfully.");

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
        message: "AI service authentication failed.",
      });
    }

    return res.status(502).json({
      success: false,
      message: "Unable to generate website. Please try again.",
    });
  }
});

// ==================================================
// SAVE NEW PROJECT
// ==================================================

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

// ==================================================
// GET ALL PROJECTS
// ==================================================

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

// ==================================================
// GET SINGLE PROJECT
// ==================================================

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

// ==================================================
// UPDATE PROJECT
// ==================================================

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
      },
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

// ==================================================
// DELETE PROJECT
// ==================================================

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

// ==================================================
// INVALID ROUTES
// ==================================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found.",
  });
});

// ==================================================
// GLOBAL ERROR HANDLER
// ==================================================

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

  return res.status(500).json({
    success: false,
    message: "Internal server error. Please try again.",
  });
});

// ==================================================
// START SERVER FIRST
// ==================================================

const startServer = () => {
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });

  server.on("error", (error) => {
    console.error("HTTP server error:", error.message);
    process.exit(1);
  });

  // MongoDB connection runs in the background.
  connectDatabase();
};

// ==================================================
// MONGODB CONNECTION WITH AUTOMATIC RETRY
// ==================================================

const connectDatabase = async () => {
  while (mongoose.connection.readyState !== 1) {
    try {
      if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI is missing.");
      }

      await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
      });

      console.log("MongoDB connected successfully!");
    } catch (error) {
      console.error("MongoDB connection failed:", error.message);
      console.log("Retrying MongoDB connection in 5 seconds...");

      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
};

// ==================================================
// RUN SERVER
// ==================================================

startServer();
