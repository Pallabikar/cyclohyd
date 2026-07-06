# CycloHyd - Bicycle Rental Marketplace

CycloHyd is a premium bicycle rental marketplace monorepo designed to connect bicycle rental vendors with users.

## Project Structure

This project is set up as a monorepo containing both the frontend and backend architectures:

- **`/frontend`**: [Next.js 14](https://nextjs.org/) App Router frontend configured with Tailwind CSS, TypeScript, and ESLint + Prettier.
- **`/backend`**: [Express](https://expressjs.com/) Node.js API server configured with Mongoose (MongoDB ODM), TypeScript, and ESLint + Prettier.

---

## Getting Started

### Prerequisites

Ensure you have the following installed on your machine:
- **Node.js** (v18.x or higher recommended)
- **npm** (v9.x or higher)
- **MongoDB** (local installation or MongoDB Atlas cluster connection URI)

---

### Installation & Environment Setup

#### 1. Install Dependencies
Install dependencies for both frontend and backend directories:

```bash
# Install frontend dependencies
cd frontend
npm install

# Install backend dependencies
cd ../backend
npm install
```

#### 2. Configure Environment Variables
Both directories contain a `.env.example` file. Copy these files to `.env` and fill in your secrets.

```bash
# In /frontend
cp .env.example .env

# In /backend
cp .env.example .env
```

The environmental variables placeholders configured are:
- `PORT`: Server port (default `3000` for frontend, `5000` for backend)
- `MONGODB_URI`: Connection string to your MongoDB instance
- `JWT_SECRET` & `JWT_REFRESH_SECRET`: Secrets for user authentication tokens
- `GOOGLE_MAPS_API_KEY`: API key for maps integrations
- `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET`: Razorpay keys for payments processing
- `CLOUDINARY_URL`: API URL for image upload/hosting

---

### Running the Project

To run both services simultaneously during development:

#### Terminal 1 (Backend Server)
```bash
cd backend
npm run dev
```
The server will boot up with automatic reloading on file changes at `http://localhost:5000`.

#### Terminal 2 (Frontend Client)
```bash
cd frontend
npm run dev
```
The client app will boot up at `http://localhost:3000`.

---

## Linting & Formatting

Both directories are configured with ESLint and Prettier to enforce consistent code style and quality.

### Frontend
- **Lint**: `npm run lint`
- **Format**: `npx prettier --write .` (or standard IDE extension configurations)

### Backend
- **Lint**: `npm run lint`
- **Format**: `npm run format` (runs Prettier auto-format)
- **Build**: `npm run build` (compiles TypeScript to `dist/`)
