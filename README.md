# New Amar Cable & Internet Services — AMS

Operations Management System (AMS) monorepo with separated frontend, backend, architecture/context documentation, and design references.

## Project Structure
- `frontend/` — React 19 + Vite 8 + Tailwind CSS 4 client application (proxies `/api` to backend port `4000`)
- `backend/` — Node.js + Express + TypeScript + MongoDB modular-monolith REST API & async job worker
- `docs/` — AI context documentation (`CONTEXT.md`, `MEMORY.md`, `API_CONTRACT.md`, `DATABASE.md`, `REQUIREMENTS.md`, `SECURITY.md`, etc.)
- `design/` — UI HTML design references

## Quick Start

### 1. Backend (`/backend`)
```bash
cd backend
cp .env.example .env
npm install
npm run seed
npm run dev
```

### 2. Frontend (`/frontend`)
```bash
cd frontend
npm install
npm run dev
```
