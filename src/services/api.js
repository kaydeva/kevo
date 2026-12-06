// ── Kevo API Client ───────────────────────────────────────────────────────
// Connects the frontend to the Kevo Express + Gemini AI backend.
// In production (Vercel), set VITE_API_URL to your Railway backend URL.
// Locally, Vite proxies /api and /enterprise-request to http://localhost:3000.

export const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

async function postJson(endpoint, payload) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Server returned invalid response (${response.status}).`);
  }

  if (!response.ok || data?.success === false) {
    const message =
      data?.error ||
      data?.errors?.[0]?.msg ||
      `Request failed with status ${response.status}.`;
    throw new Error(message);
  }

  return data;
}

// ── AI Personality Analysis ───────────────────────────────────────────────
export async function analyzePersonality(answers, questions) {
  const data = await postJson("/api/analyze-personality", { answers, questions });
  return data.personality;
}

// ── AI Job Matching ───────────────────────────────────────────────────────
export async function matchJobs(personality, answers, questions) {
  const data = await postJson("/api/match-jobs", {
    personality,
    answers,
    questions,
  });
  return { jobs: data.jobs || [] };
}

// ── AI Roadmap Generation ─────────────────────────────────────────────────
export async function generateRoadmap(personality, selectedJob, answers, questions) {
  const data = await postJson("/api/generate-roadmap", {
    personality,
    selectedJob,
    answers,
    questions,
  });
  return {
    targetRole: data.targetRole,
    timeline: data.timeline,
    phases: data.phases || [],
  };
}

// ── Enterprise Pilot Request ──────────────────────────────────────────────
export async function submitEnterpriseRequest(email) {
  return postJson("/api/enterprise-request", { email });
}
