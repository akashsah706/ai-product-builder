# AI Product Builder & Preview Studio

An AI-powered website builder that transforms natural language prompts into website designs and HTML code. Generate, preview, edit, save, and manage website projects in one workspace.

## Features

- **AI Website Generation:** Generate websites using natural language prompts.
- **Live Preview:** Preview generated websites instantly.
- **Responsive Preview:** Switch between Desktop, Tablet, and Mobile views.
- **Code Editor:** View and edit generated HTML code.
- **Project Management:** Save, update, search, preview, and delete website projects.
- **Project History:** Access previously generated websites.
- **Dashboard:** View project statistics and recent projects.
- **Dark & Light Mode:** Switch between workspace themes.
- **Settings:** Manage workspace preferences and notifications.
- **Database Integration:** Store and manage projects using MongoDB Atlas.
- **Automatic Image Integration:** Search for relevant images based on website content.
- **Image Search Fallback:** Try alternative search terms and image sources when an image is unavailable.

## Tech Stack

### Frontend

- React
- TypeScript
- Tailwind CSS
- React Router
- Lucide React
- Vite

### Backend

- Node.js
- Express.js
- MongoDB
- Mongoose
- Groq AI API

### Image Sources

- Openverse
- Wikimedia Commons

## Image Integration

The application includes an automatic image search system that helps generated websites display images relevant to their content.

- Searches for images using descriptions generated for website content.
- Uses Openverse as an image source.
- Uses Wikimedia Commons as an alternative image source.
- Supports automatic image loading in generated websites.
- Uses image caching to reduce repeated searches.
- Attempts alternative search terms when an exact search does not return an image.
- Includes retry attempts for image requests.

**Note:** Image availability and relevance depend on the search results and availability of external image sources. Some searches may not return a suitable image.

## Project Structure

```text
ai-product-builder/
├── backend/
│   ├── models/
│   │   └── Project.js
│   ├── .gitignore
│   ├── package.json
│   └── server.js
│
├── public/
├── src/
│   ├── components/
│   ├── context/
│   ├── pages/
│   ├── assets/
│   ├── App.tsx
│   └── index.css
│
├── .gitignore
├── package.json
└── README.md
```

## Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/akashsah706/ai-product-builder.git
cd ai-product-builder
```

### 2. Install Frontend Dependencies

```bash
npm install
```

### 3. Install Backend Dependencies

```bash
cd backend
npm install
```

### 4. Configure Environment Variables

Create a `.env` file inside the `backend` folder.

```env
PORT=5000
GROQ_API_KEY=your_groq_api_key
MONGODB_URI=your_mongodb_connection_string
```

Never share or commit your API keys or database credentials.

### 5. Start the Backend

From the backend folder:

```bash
npm run dev
```

Backend runs at:

`http://localhost:5000`

### 6. Start the Frontend

Open another terminal in the project root:

```bash
npm run dev
```

Frontend runs at the local URL displayed by Vite, usually:

`http://localhost:5173`

## Backend API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check backend status |
| POST | `/api/generate` | Generate a website using AI |
| GET | `/api/images?query=...` | Search for relevant images |
| GET | `/api/projects` | Get all saved projects |
| POST | `/api/projects` | Save a new project |
| GET | `/api/projects/:id` | Get a specific project |
| PUT | `/api/projects/:id` | Update a project |
| DELETE | `/api/projects/:id` | Delete a project |

## Future Improvements

- User authentication and authorization
- More website templates
- Advanced visual editing
- Improved image search and relevance
- Additional export options
- Production deployment

## Author

**Akash Sah**

GitHub: [@akashsah706](https://github.com/akashsah706)

## License

No license has been added yet.