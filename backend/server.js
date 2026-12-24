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

const MAX_COMPLETION_TOKENS = Number(process.env.GROQ_MAX_TOKENS) || 8192;

const IMAGE_CACHE_TTL = 24 * 60 * 60 * 1000;
const FAILED_IMAGE_CACHE_TTL = 10 * 60 * 1000;

const OPENVERSE_COOLDOWN = 15 * 60 * 1000;
const WIKIMEDIA_COOLDOWN = 15 * 60 * 1000;

const IMAGE_QUEUE_INTERVAL = 2500;

const imageCache = new Map();
const imageSearchInFlight = new Map();
const queuedImageSearches = new Map();

let openverseCooldownUntil = 0;
let wikimediaCooldownUntil = 0;

let imageQueue = Promise.resolve();
let lastImageRequestAt = 0;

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
// IMAGE CACHE
// ==================================================

const getCachedImage = (key) => {
  const cached = imageCache.get(key);

  if (!cached) {
    return { found: false, image: null };
  }

  const ttl = cached.image ? IMAGE_CACHE_TTL : FAILED_IMAGE_CACHE_TTL;

  if (Date.now() - cached.savedAt < ttl) {
    return { found: true, image: cached.image };
  }

  imageCache.delete(key);

  return { found: false, image: null };
};

const saveCachedImage = (key, image) => {
  imageCache.set(key, { image, savedAt: Date.now() });

  if (imageCache.size > 2000) {
    const oldestKey = imageCache.keys().next().value;

    if (oldestKey) {
      imageCache.delete(oldestKey);
    }
  }
};

// ==================================================
// METADATA CLEANER
// ==================================================

const cleanMetadata = (value) => {
  if (!value) return "";

  return String(value)
    .replace(/<[^>]*>/g, "")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
};

// ==================================================
// PEXELS IMAGE SEARCH
// ==================================================

const searchPexels = async (query) => {
  if (!process.env.PEXELS_API_KEY) {
    return null;
  }

  try {
    const url = new URL("https://api.pexels.com/v1/search");

    url.searchParams.set("query", query);
    url.searchParams.set("per_page", "5");

    const response = await fetch(url, {
      headers: { Authorization: process.env.PEXELS_API_KEY },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.warn("Pexels status:", response.status);
      return null;
    }

    const data = await response.json();
    const photo = data.photos?.[0];

    if (!photo?.src?.large) {
      return null;
    }

    return {
      url: photo.src.large,
      thumbnail: photo.src.medium || photo.src.large,
      title: photo.alt || query,
      creator: photo.photographer || "",
      license: "Pexels License",
      licenseVersion: "",
      licenseUrl: "https://www.pexels.com/license/",
      sourceUrl: photo.url || "",
      provider: "Pexels",
    };
  } catch (error) {
    console.warn("Pexels error:", error.message);
    return null;
  }
};
const searchUnsplash = async (query) => {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) return null;

  try {
    const url = new URL("https://api.unsplash.com/search/photos");
    url.searchParams.set("query", query);
    url.searchParams.set("per_page", "1");

    const response = await fetch(url, {
      headers: { Authorization: `Client-ID ${key}` },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.warn("Unsplash status:", response.status);
      return null;
    }

    const photo = (await response.json()).results?.[0];
    if (!photo) return null;

    return {
      url: photo.urls.regular,
      thumbnail: photo.urls.small,
      title: photo.alt_description || query,
      creator: photo.user?.name || "",
      license: "Unsplash License",
      licenseVersion: "",
      licenseUrl: "https://unsplash.com/license",
      sourceUrl: photo.links?.html || "",
      provider: "Unsplash",
    };
  } catch (error) {
    console.warn("Unsplash error:", error.message);
    return null;
  }
};
// ==================================================
// WIKIMEDIA COMMONS IMAGE SEARCH
// ==================================================

const handleWikimediaError = (status, label) => {
  if (status === 429) {
    wikimediaCooldownUntil = Date.now() + WIKIMEDIA_COOLDOWN;
    console.warn("Wikimedia rate limit reached. Cooling down for 15 minutes.");
  } else {
    console.warn(label, status);
  }
};

const searchWikimediaCommons = async (query) => {
  if (Date.now() < wikimediaCooldownUntil) {
    return null;
  }

  try {
    const searchUrl = new URL("https://commons.wikimedia.org/w/api.php");

    searchUrl.searchParams.set("action", "query");
    searchUrl.searchParams.set("list", "search");
    searchUrl.searchParams.set("srsearch", `filetype:bitmap ${query}`);
    searchUrl.searchParams.set("srnamespace", "6");
    searchUrl.searchParams.set("srlimit", "10");
    searchUrl.searchParams.set("format", "json");
    searchUrl.searchParams.set("origin", "*");

    const headers = {
      Accept: "application/json",
      "User-Agent": "AIProductBuilder/1.0 (website image search)",
    };

    const searchResponse = await fetch(searchUrl, {
      headers,
      signal: AbortSignal.timeout(12000),
    });

    if (!searchResponse.ok) {
      handleWikimediaError(searchResponse.status, "Wikimedia search status:");
      return null;
    }

    const searchData = await searchResponse.json();
    const results = searchData.query?.search || [];

    if (!results.length) {
      console.warn("Wikimedia found no files:", query);
      return null;
    }

    const titles = results
      .slice(0, 8)
      .map((item) => item.title)
      .join("|");

    const imageUrl = new URL("https://commons.wikimedia.org/w/api.php");

    imageUrl.searchParams.set("action", "query");
    imageUrl.searchParams.set("titles", titles);
    imageUrl.searchParams.set("prop", "imageinfo");
    imageUrl.searchParams.set("iiprop", "url|extmetadata|mime|user");
    imageUrl.searchParams.set("iiurlwidth", "1000");
    imageUrl.searchParams.set("format", "json");
    imageUrl.searchParams.set("origin", "*");

    const imageResponse = await fetch(imageUrl, {
      headers,
      signal: AbortSignal.timeout(12000),
    });

    if (!imageResponse.ok) {
      handleWikimediaError(
        imageResponse.status,
        "Wikimedia image information status:",
      );
      return null;
    }

    const imageData = await imageResponse.json();
    const pages = Object.values(imageData.query?.pages || {});

    const page = pages.find((item) => {
      const info = item.imageinfo?.[0];

      return (
        info &&
        typeof (info.thumburl || info.url) === "string" &&
        /^https:\/\//i.test(info.thumburl || info.url) &&
        /^image\/(jpeg|png|webp|gif)$/i.test(info.mime || "")
      );
    });

    if (!page) {
      console.warn("Wikimedia found no usable image:", query);
      return null;
    }

    const info = page.imageinfo[0];
    const metadata = info.extmetadata || {};

    console.log("Wikimedia image found:", query);

    return {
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
  } catch (error) {
    console.warn("Wikimedia search error:", error.message);
    return null;
  }
};

// ==================================================
// OPENVERSE IMAGE SEARCH
// ==================================================

const searchOpenverseOnly = async (query) => {
  if (Date.now() < openverseCooldownUntil) {
    return null;
  }

  const url = new URL("https://api.openverse.org/v1/images/");

  url.searchParams.set("q", query);
  url.searchParams.set("page_size", "10");
  url.searchParams.set("license", "cc0,pdm,by,by-sa");

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });

    if (response.status === 429) {
      openverseCooldownUntil = Date.now() + OPENVERSE_COOLDOWN;
      console.warn(
        "Openverse rate limit reached. Cooling down for 15 minutes.",
      );
      return null;
    }

    if (!response.ok) {
      console.warn(`Openverse returned ${response.status}: ${query}`);
      return null;
    }

    const data = await response.json();
    const results = Array.isArray(data.results) ? data.results : [];

    const item = results.find(
      (result) =>
        typeof result.url === "string" && /^https:\/\//i.test(result.url),
    );

    if (!item) {
      console.warn("Openverse found no usable image:", query);
      return null;
    }

    return {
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
  } catch (error) {
    console.warn("Openverse search error:", error.message);
    return null;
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
      "a an the with on in at of for and or by from " +
      "showing featuring image photo picture view beautiful " +
      "amazing large small big fresh delicious tasty premium " +
      "modern professional high quality front side close up " +
      "three quarter top down"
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
    words.slice(0, 3).join(" "),
    words.slice(0, 2).join(" "),
    words.slice(0, 1).join(" "),
  ];

  return [
    ...new Set(
      candidates.map((item) => item.trim()).filter((item) => item.length >= 2),
    ),
  ].slice(0, 4);
};

// ==================================================
// MAIN IMAGE SEARCH WITH CACHE AND FALLBACK
// ==================================================

const searchImage = async (query) => {
  const cacheKey = query.toLowerCase();

  const searchPromise = (async () => {
    try {
      for (const searchQuery of buildImageSearchQueries(query)) {
        console.log("Trying image search:", searchQuery);

        const image =
          (await searchUnsplash(searchQuery)) ||
          (await searchWikimediaCommons(searchQuery)) ||
          (await searchOpenverseOnly(searchQuery));

        if (image) {
          console.log(`Image found (${image.provider}):`, searchQuery);
          saveCachedImage(cacheKey, image);
          return image;
        }
      }

      console.warn("No image found after all fallback searches:", query);
      saveCachedImage(cacheKey, null);
      return null;
    } catch (error) {
      console.error("Image search error:", error.message);
      saveCachedImage(cacheKey, null);
      return null;
    } finally {
      imageSearchInFlight.delete(cacheKey);
    }
  })();

  imageSearchInFlight.set(cacheKey, searchPromise);

  return searchPromise;
};

// ==================================================
// IMAGE REQUEST QUEUE
// ==================================================

const enqueueImageSearch = (query) => {
  const cleanQuery = String(query || "")
    .trim()
    .slice(0, 160);

  if (!cleanQuery) {
    return Promise.resolve(null);
  }

  const cacheKey = cleanQuery.toLowerCase();
  const cached = getCachedImage(cacheKey);

  if (cached.found) {
    console.log("Image cache hit:", cleanQuery);
    return Promise.resolve(cached.image);
  }

  if (imageSearchInFlight.has(cacheKey)) {
    return imageSearchInFlight.get(cacheKey);
  }

  if (queuedImageSearches.has(cacheKey)) {
    return queuedImageSearches.get(cacheKey);
  }

  const task = imageQueue.then(async () => {
    const elapsed = Date.now() - lastImageRequestAt;

    if (elapsed < IMAGE_QUEUE_INTERVAL) {
      await new Promise((resolve) => {
        setTimeout(resolve, IMAGE_QUEUE_INTERVAL - elapsed);
      });
    }

    lastImageRequestAt = Date.now();

    console.log("Processing queued image:", cleanQuery);

    return searchImage(cleanQuery);
  });

  queuedImageSearches.set(cacheKey, task);

  imageQueue = task
    .catch((error) => {
      console.error("Image queue error:", error.message);
    })
    .finally(() => {
      queuedImageSearches.delete(cacheKey);
    });

  return task;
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

    const image = await enqueueImageSearch(query);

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
// DYNAMIC IMAGE LOADER
// ==================================================

// Inserts code before the LAST </body>, so a "</body>" inside a JS string is safe.
const insertBeforeBodyEnd = (html, code) => {
  const matches = [...html.matchAll(/<\/body>/gi)];

  if (!matches.length) {
    return html + code;
  }

  const index = matches[matches.length - 1].index;

  return html.slice(0, index) + code + "\n" + html.slice(index);
};

const injectDynamicImageLoader = (html, backendBaseUrl) => {
  const script = `
<script>
(function () {
  "use strict";

  const API_BASE = ${JSON.stringify(backendBaseUrl)};
  const MAX_QUERIES = ${MAX_IMAGE_QUERIES_PER_WEBSITE};

  const processedImages = new WeakMap();
  const imageCache = new Map();

  let requestChain = Promise.resolve();

  async function requestImage(query) {
    try {
      const response = await fetch(
        API_BASE + "/api/images?query=" + encodeURIComponent(query),
        { method: "GET", mode: "cors" }
      );

      if (!response.ok) {
        throw new Error("Image request failed: " + response.status);
      }

      const data = await response.json();

      return data && data.success && data.image && data.image.url
        ? data.image
        : null;
    } catch (error) {
      console.warn("Image loading failed:", query, error.message);
      return null;
    }
  }

  function loadImage(img) {
    if (!(img instanceof HTMLImageElement)) return;

    const query = (img.getAttribute("data-image-query") || "")
      .trim()
      .slice(0, 160);

    if (!query) return;

    const cacheKey = query.toLowerCase();

    if (processedImages.get(img) === cacheKey) return;

    if (!imageCache.has(cacheKey)) {
      if (imageCache.size >= MAX_QUERIES) {
        console.warn("Image query limit reached:", query);
        return;
      }

      const request = requestChain.then(function () {
        return requestImage(query);
      });

      requestChain = request;
      imageCache.set(cacheKey, request);
    }

    processedImages.set(img, cacheKey);

    imageCache.get(cacheKey).then(function (image) {
      // The element may have been given a new query while we were waiting.
      if (processedImages.get(img) !== cacheKey) return;

      if (!image) {
        console.warn("No image available for:", query);
        return;
      }

      img.src = image.url;

      if (!img.getAttribute("alt")) {
        img.alt = image.title || query;
      }

      const details = {
        "data-image-creator": image.creator,
        "data-image-license": image.license,
        "data-image-license-url": image.licenseUrl,
        "data-image-source": image.sourceUrl,
        "data-image-provider": image.provider
      };

      Object.keys(details).forEach(function (name) {
        if (details[name]) {
          img.setAttribute(name, details[name]);
        }
      });

      processedImages.delete(img);
      img.removeAttribute("data-image-query");
    });
  }

  function scanImages(root) {
    if (root instanceof HTMLImageElement) {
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
        } else {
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

  return insertBeforeBodyEnd(html, script);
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
11. Keep the code compact so the document is never cut off.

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
- For anchor links, never call querySelector("#").
- Use document.getElementById() for section navigation.
- Ignore href="#" links safely.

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

Do not create your own image API loader or fetch requests to localhost.
The platform automatically handles image loading using data-image-query.
Do not add API_BASE, localhost:5000 or a separate image-loader script.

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

const generateCompletion = (messages) =>
  groq.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages,
    temperature: 0.2,
    max_completion_tokens: MAX_COMPLETION_TOKENS,
    reasoning_effort: "low",
  });

const extractHTML = (completion) => {
  const content = completion.choices[0]?.message?.content || "";

  // Ignore any text or code fences around the document.
  const match = content.match(/<!doctype html[\s\S]*<\/html>/i);

  return match ? match[0] : null;
};

const hasRestrictedAPIs = (html) =>
  /\b(?:localStorage|sessionStorage|document\s*\.\s*cookie|window\s*\.\s*(?:parent|top|open))\b|target\s*=\s*["']?_blank/i.test(
    html,
  );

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

    console.log("Generating website...");

    const messages = [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt.trim() },
    ];

    let completion = await generateCompletion(messages);
    let generatedCode = extractHTML(completion);
    let repairAttempted = false;

    // Retry once if the HTML is incomplete or uses restricted APIs.
    if (!generatedCode || hasRestrictedAPIs(generatedCode)) {
      console.log(
        "Retrying. Finish reason:",
        completion.choices[0]?.finish_reason,
      );

      repairAttempted = true;

      completion = await generateCompletion([
        ...messages,
        {
          role: "user",
          content:
            "Generate the COMPLETE website again. Keep the code short enough to finish. " +
            "Do not use localStorage, sessionStorage, document.cookie, window.parent, " +
            'window.top, window.open or target="_blank". Return ONLY the HTML document.',
        },
      ]);

      generatedCode = extractHTML(completion);

      if (!generatedCode || hasRestrictedAPIs(generatedCode)) {
        console.error(
          "Retry failed. Finish reason:",
          completion.choices[0]?.finish_reason,
        );

        return res.status(502).json({
          success: false,
          message:
            "AI could not generate complete, compatible code. Try a shorter request.",
        });
      }
    }

    const protocol =
      req.get("x-forwarded-proto")?.split(",")[0] || req.protocol;

    const backendBaseUrl = `${protocol}://${req.get("host")}`;

    generatedCode = generatedCode.replace(
      /https?:\/\/(?:localhost|127\.0\.0\.1):5000/gi,
      () => backendBaseUrl,
    );

    const navFix = `<script>
document.addEventListener("click", function (e) {
  var a = e.target.closest("a[href]");
  if (!a) return;

  var href = a.getAttribute("href");
  if (!href || href.charAt(0) !== "#") return;

  e.preventDefault();

  var section = document.getElementById(href.slice(1));
  if (section) section.scrollIntoView({ behavior: "smooth" });
});
</script>`;

    generatedCode = insertBeforeBodyEnd(generatedCode, navFix);

    // Images load in the browser, so this response is not delayed by image search.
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

    if (error.status === 413) {
      return res.status(413).json({
        success: false,
        message: "AI request is too large for the current Groq plan.",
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
      typeof prompt !== "string" ||
      !prompt.trim() ||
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

    return res.json({ success: true, project });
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
      typeof title !== "string" ||
      !title.trim() ||
      typeof prompt !== "string" ||
      !prompt.trim() ||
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
      { title: title.trim(), prompt: prompt.trim(), html },
      { new: true, runValidators: true },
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
// MONGODB CONNECTION WITH AUTOMATIC RETRY
// ==================================================

const connectDatabase = async () => {
  if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI is missing. Project saving is disabled.");
    return;
  }

  while (mongoose.connection.readyState !== 1) {
    try {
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
// START SERVER
// ==================================================

const startServer = () => {
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });

  server.on("error", (error) => {
    console.error("HTTP server error:", error.message);
    process.exit(1);
  });

  connectDatabase();
};

startServer();
