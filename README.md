# AI Product Builder & Preview Studio

An AI-powered website builder that transforms simple text prompts into responsive and functional websites. Generate websites, preview them instantly, edit the generated code, and save your projects for future use.

## 🚀 Features

### AI Website Generation
- Generate complete websites using AI prompts.
- Create responsive HTML, CSS, and JavaScript.
- Generate different types of websites, including portfolios, landing pages, restaurants, e-commerce websites, and dashboards.
- Generate realistic website content and functional interactions.

### Live Website Preview
- Preview generated websites instantly.
- Switch between Desktop, Tablet, and Mobile views.
- View generated HTML in a separate Code tab.
- Copy generated code.
- Download generated websites as HTML files.

### Automatic Image Integration
- Automatically find relevant images based on website content.
- Support images for products, food, hero sections, galleries, portfolios, and more.
- Use dynamic image loading through `data-image-query`.
- Automatically handle images generated inside JavaScript templates.
- Use fallback image sources when the primary source is unavailable.

### Project Management
- Save generated websites to MongoDB.
- View previously saved projects.
- Open and edit existing projects.
- Update project details.
- Delete unwanted projects.
- Search saved projects through the History page.

### Dashboard
- View total saved projects.
- Access the website builder and project history.
- Track project-related information.

### User Interface
- Modern and responsive dashboard.
- Dark and Light themes.
- Collapsible sidebar.
- Responsive layout for different screen sizes.
- Theme preference persists after refreshing the page.

## 🛠️ Tech Stack

### Frontend
- React 19
- TypeScript
- Vite
- Tailwind CSS 4
- React Router
- Lucide React

### Backend
- Node.js
- Express.js 5
- MongoDB
- Mongoose
- Groq SDK
- dotenv
- CORS

### AI
- Groq API
- Model: `openai/gpt-oss-120b`

### Image Sources
- Unsplash API — Primary image source
- Wikimedia Commons — Fallback image source
- Openverse — Fallback image source

### Deployment
- Vercel — Frontend hosting
- Render — Backend hosting
- MongoDB Atlas — Database hosting

## 🖼️ Image Integration

The application includes an automatic image search and loading system.

- Uses Unsplash API as the primary image source.
- Uses Wikimedia Commons and Openverse as fallback sources.
- Automatically searches for relevant images based on website content.
- Supports dynamically generated images using `data-image-query`.
- Uses in-memory image caching to reduce repeated API requests.
- Generates alternative search queries when an exact match is unavailable.
- Uses a request queue to manage image searches.
- Includes cooldown handling for API rate limits.
- Returns image attribution and source metadata when available.

**Note:** Image availability depends on external API availability, rate limits, and search results.

## 📁 Project Structure

```text
ai-product-builder/
│
├── backend/
│   ├── models/
│   │   └── Project.js
│   ├── .env
│   ├── .gitignore
│   ├── package.json
│   └── server.js
│
├── src/
│   ├── components/
│   ├── context/
│   ├── pages/
│   │   ├── Builder.tsx
│   │   ├── History.tsx
│   │   ├── Settings.tsx
│   │   └── ...
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
│
├── public/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
└── README.md
```

## ⚙️ Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/akashsah706/ai-product-builder.git
```

### 2. Navigate to the Project

```bash
cd ai-product-builder
```

### 3. Install Frontend Dependencies

```bash
npm install
```

### 4. Install Backend Dependencies

```bash
cd backend
npm install
```

### 5. Configure Environment Variables

Create a `.env` file inside the `backend` folder.

```env
PORT=5000
GROQ_API_KEY=your_groq_api_key
MONGODB_URI=your_mongodb_connection_string
UNSPLASH_ACCESS_KEY=your_unsplash_access_key
```

Replace the placeholder values with your actual API keys and MongoDB connection string.

**Important:** Never commit your `.env` file or expose your API keys publicly.

### 6. Start the Backend Server

From the `backend` directory:

```bash
npm run dev
```

Backend server:

```text
http://localhost:5000
```

### 7. Start the Frontend

Open another terminal in the project root:

```bash
npm run dev
```

Frontend application:

```text
http://localhost:5173
```

## 🔌 Backend API Endpoints

Base URL:

```text
http://localhost:5000
```

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check backend and service status |
| POST | `/api/generate` | Generate a website using AI |
| GET | `/api/projects` | Retrieve saved projects |
| POST | `/api/projects` | Save a new project |
| PUT | `/api/projects/:id` | Update an existing project |
| DELETE | `/api/projects/:id` | Delete a saved project |
| GET | `/api/images` | Search and retrieve relevant images |

## 🌐 Live Demo

**Frontend:**  
https://ai-product-builder-nine.vercel.app/

**Backend:**  
https://ai-product-builder-backend.onrender.com/

**GitHub Repository:**  
https://github.com/akashsah706/ai-product-builder

## 🔮 Future Improvements

- User authentication and personal workspaces.
- More advanced website customization.
- Additional AI models and generation options.
- Improved image search and optimization.
- Website export and deployment options.
- More detailed project analytics.
- Improved generated website editing experience.

## 👨‍💻 Author

**Akash Sah**

GitHub: https://github.com/akashsah706

## 📄 License

This project is currently developed as a personal project.