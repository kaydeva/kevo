# Kevo — AI-Powered Career Intelligence Platform

Kevo is an AI career-analysis platform built with **React + Vite + TailwindCSS + Framer Motion** on the frontend and **Node.js + Express + Google Gemini** on the backend. It analyzes users' real questionnaire responses with structured AI reasoning to produce personalized psychological profiles, tailored career matches, and interactive per-role learning roadmaps.

## Live Deployments
- **Frontend (Vercel):** https://kevo-ai.vercel.app
- **Backend API (Railway):** https://kevo-api-production.up.railway.app

## Features
- **Real AI Personality Analysis (`POST /api/analyze-personality`)** — Evaluates user entries using Gemini (`gemini-3.5-flash-lite` with structured JSON schemas) to derive personality archetype, work style, strengths, growth areas, and trait scores.
- **Personalized Career Matching (`POST /api/match-jobs`)** — Matches users against roles across any domain fitting their answers, including match percentages, salary ranges, growth outlook, required skills, and fit explanations.
- **Interactive Learning Roadmaps (`POST /api/generate-roadmap`)** — Builds phased weekly roadmaps tailored to the selected career and the user's learning style.
- **Lightweight Media & Smooth Animations** — Optimized WebP hero frame sequence (~5.7 MB total, mobile subsampled), `+faststart` MP4 robot video (~1.74 MB) with mouse-scrubbing on desktop and autoplay on mobile, and GPU-composited Framer Motion transitions.
- **Enterprise Pilot Requests (`POST /api/enterprise-request`)** — Validated, rate-limited enterprise contact endpoint powered by Nodemailer.

## Tech Stack
- **Frontend:** React 19, Vite, TailwindCSS, Framer Motion, React Router, Lucide Icons (hosted on Vercel)
- **Backend:** Node.js, Express, Google Gemini API, Helmet, CORS, Rate Limiting, Express Validator, Nodemailer (hosted on Railway)

## Local Development

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your `KEVO_API_KEY` (Gemini API key) and SMTP credentials.
   For separated frontend/backend deployments, set `VITE_API_URL` in `.env.production` (or Vercel project settings) to your Railway backend URL.

3. **Run backend and frontend locally:**
   ```bash
   npm start       # Express API on port 3000
   npm run dev     # Vite dev server on port 5173 (proxies /api to localhost:3000)
   ```
