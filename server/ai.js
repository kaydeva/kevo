// ── Kevo Gemini AI Service ─────────────────────────────────────────────────
// Calls Google Gemini API using the configured KEVO_API_KEY / GEMINI_API_KEY
// to analyze user entries and generate personalized career intelligence.

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-flash-latest"];
const REQUEST_TIMEOUT_MS = 25000;

export const DEFAULT_QUESTIONS = [
  "How do you usually solve problems?",
  "What motivates you the most?",
  "How do you behave under pressure?",
  "How do you prefer to work with others?",
  "What type of tasks energize you?",
  "How do you learn new skills?",
];

function getApiKey() {
  const key = (process.env.KEVO_API_KEY || process.env.GEMINI_API_KEY || "").trim();
  if (!key) {
    throw new Error("Missing KEVO_API_KEY or GEMINI_API_KEY in server environment.");
  }
  return key;
}

function formatEntries(answers, questions = DEFAULT_QUESTIONS) {
  if (!Array.isArray(answers) || answers.length === 0) {
    throw new Error("User entries must be a non-empty array.");
  }

  return answers
    .map((entry, idx) => {
      if (entry && typeof entry === "object") {
        const q = String(entry.question || questions[idx] || `Question ${idx + 1}`).trim();
        const a = String(entry.answer || "").trim();
        return `Q${idx + 1}: ${q}\nUser Answer: ${a || "(No answer provided)"}`;
      }
      const q = questions[idx] || `Question ${idx + 1}`;
      const a = String(entry || "").trim();
      return `Q${idx + 1}: ${q}\nUser Answer: ${a || "(No answer provided)"}`;
    })
    .join("\n\n");
}

function clampScore(value, fallback = 70) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(10, Math.min(100, Math.round(num)));
}

function extractJsonText(apiResponse) {
  const parts = apiResponse?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    const finishReason = apiResponse?.candidates?.[0]?.finishReason;
    throw new Error(`Empty response from Gemini API${finishReason ? ` (${finishReason})` : ""}.`);
  }

  const rawText = parts.map((p) => p.text || "").join("").trim();
  if (!rawText) {
    throw new Error("Gemini API returned empty text content.");
  }

  // Strip optional markdown code fences if a model emits them
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  return JSON.parse(cleaned);
}

async function callGeminiStructured({ systemInstruction, prompt, responseSchema, temperature = 0.45 }) {
  const apiKey = getApiKey();
  const modelsToTry = [DEFAULT_MODEL, ...FALLBACK_MODELS.filter((m) => m !== DEFAULT_MODEL)];
  let lastError = null;

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature,
            responseMimeType: "application/json",
            responseSchema,
          },
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        const err = new Error(`Gemini API error (${response.status} on ${model}): ${errBody.slice(0, 300)}`);
        // Retry with fallback model on rate limit, unavailable model, or server error
        if (response.status === 404 || response.status === 429 || response.status >= 500) {
          lastError = err;
          continue;
        }
        throw err;
      }

      const data = await response.json();
      return extractJsonText(data);
    } catch (err) {
      lastError = err;
      if (err.name === "AbortError") {
        lastError = new Error(`Gemini API request timed out on ${model}.`);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error("All Gemini models failed to respond.");
}

// ── 1. Personality Analysis ───────────────────────────────────────────────
export async function analyzePersonalityWithAI(answers, questions = DEFAULT_QUESTIONS) {
  const formattedEntries = formatEntries(answers, questions);

  const schema = {
    type: "OBJECT",
    properties: {
      type: { type: "STRING" },
      summary: { type: "STRING" },
      workStyle: { type: "STRING" },
      strengths: {
        type: "ARRAY",
        items: { type: "STRING" },
      },
      weaknesses: {
        type: "ARRAY",
        items: { type: "STRING" },
      },
      traits: {
        type: "OBJECT",
        properties: {
          analytical: { type: "INTEGER" },
          creative: { type: "INTEGER" },
          leadership: { type: "INTEGER" },
          communication: { type: "INTEGER" },
          technical: { type: "INTEGER" },
          adaptability: { type: "INTEGER" },
        },
        required: [
          "analytical",
          "creative",
          "leadership",
          "communication",
          "technical",
          "adaptability",
        ],
      },
    },
    required: ["type", "summary", "workStyle", "strengths", "weaknesses", "traits"],
  };

  const result = await callGeminiStructured({
    systemInstruction:
      "You are Kevo, an expert career psychologist and cognitive analyst. Carefully read every user response and deduce a nuanced, genuinely personalized psychological and professional profile. Do not produce generic canned text—anchor your insights in the specific words, habits, motivations, and preferences the user wrote. Trait scores must realistically reflect differences in their answers (e.g., someone emphasizing creative art & empathy over coding should score high in creative/communication and lower in technical, rather than all high scores).",
    prompt: `Analyze the following user questionnaire entries and produce a structured personality profile:\n\n${formattedEntries}`,
    responseSchema: schema,
    temperature: 0.4,
  });

  return {
    type: String(result.type || "Adaptive Thinker").trim(),
    summary: String(result.summary || "").trim(),
    workStyle: String(result.workStyle || "").trim(),
    strengths: Array.isArray(result.strengths)
      ? result.strengths.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
      : [],
    weaknesses: Array.isArray(result.weaknesses)
      ? result.weaknesses.map((w) => String(w).trim()).filter(Boolean).slice(0, 4)
      : [],
    traits: {
      analytical: clampScore(result.traits?.analytical, 65),
      creative: clampScore(result.traits?.creative, 65),
      leadership: clampScore(result.traits?.leadership, 60),
      communication: clampScore(result.traits?.communication, 65),
      technical: clampScore(result.traits?.technical, 60),
      adaptability: clampScore(result.traits?.adaptability, 70),
    },
  };
}

// ── 2. Career Matching ────────────────────────────────────────────────────
export async function matchJobsWithAI(personality, answers = null, questions = DEFAULT_QUESTIONS) {
  const entriesSection = Array.isArray(answers) && answers.length > 0
    ? `\n\nOriginal User Entries:\n${formatEntries(answers, questions)}`
    : "";

  const schema = {
    type: "OBJECT",
    properties: {
      jobs: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING" },
            match: { type: "INTEGER" },
            salary: { type: "STRING" },
            description: { type: "STRING" },
            skills: {
              type: "ARRAY",
              items: { type: "STRING" },
            },
            growth: { type: "STRING" },
            reason: { type: "STRING" },
          },
          required: ["title", "match", "salary", "description", "skills", "growth", "reason"],
        },
      },
    },
    required: ["jobs"],
  };

  const result = await callGeminiStructured({
    systemInstruction:
      "You are Kevo's Career Matching Engine. Recommend 5 specific, realistic career paths tailored directly to the user's personality profile and original answers across ANY relevant industry (design, healthcare, education, business, engineering, media, research, operations, etc.—never default to generic software/AI roles unless the user's entries actually fit them). Rank strictly from best match (highest score, e.g., 88–97) down to 5th match (e.g., 70–82). Salary ranges should be realistic USD annual ranges (e.g., '$85k – $125k'). Growth should be one of: 'Very High', 'High', 'Steady', or 'Emerging'.",
    prompt: `Personality Profile:\n${JSON.stringify(personality, null, 2)}${entriesSection}\n\nGenerate 5 personalized career matches ranked by fit.`,
    responseSchema: schema,
    temperature: 0.45,
  });

  const jobs = (Array.isArray(result.jobs) ? result.jobs : [])
    .slice(0, 5)
    .map((job, idx) => ({
      title: String(job.title || `Career Path ${idx + 1}`).trim(),
      match: clampScore(job.match, 90 - idx * 5),
      salary: String(job.salary || "Competitive").trim(),
      description: String(job.description || "").trim(),
      skills: Array.isArray(job.skills)
        ? job.skills.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
        : [],
      growth: String(job.growth || "High").trim(),
      reason: String(job.reason || "").trim(),
    }))
    .sort((a, b) => b.match - a.match);

  return { jobs };
}

// ── 3. Learning Roadmap ───────────────────────────────────────────────────
export async function generateRoadmapWithAI(
  personality,
  selectedJob = null,
  answers = null,
  questions = DEFAULT_QUESTIONS
) {
  const entriesSection = Array.isArray(answers) && answers.length > 0
    ? `\n\nOriginal User Entries:\n${formatEntries(answers, questions)}`
    : "";

  const targetSection = selectedJob
    ? `\n\nTarget Career Role:\n${JSON.stringify(selectedJob, null, 2)}`
    : "";

  const schema = {
    type: "OBJECT",
    properties: {
      targetRole: { type: "STRING" },
      timeline: { type: "STRING" },
      phases: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            week: { type: "STRING" },
            title: { type: "STRING" },
            tasks: {
              type: "ARRAY",
              items: { type: "STRING" },
            },
          },
          required: ["week", "title", "tasks"],
        },
      },
    },
    required: ["targetRole", "timeline", "phases"],
  };

  const result = await callGeminiStructured({
    systemInstruction:
      "You are Kevo's Learning Strategist. Design a concrete, actionable 4-to-5 phase career roadmap for the user's target role, explicitly adapting the learning tasks to how the user prefers to learn and work (from their entries and personality profile). Each phase must list 3 to 4 practical, specific action items (not vague advice). Keep week ranges clean like '1–2', '3–6', '7–12', etc.",
    prompt: `Personality Profile:\n${JSON.stringify(personality, null, 2)}${targetSection}${entriesSection}\n\nBuild a personalized learning and transition roadmap.`,
    responseSchema: schema,
    temperature: 0.45,
  });

  return {
    targetRole: String(result.targetRole || selectedJob?.title || "Target Career").trim(),
    timeline: String(result.timeline || "6 months").trim(),
    phases: (Array.isArray(result.phases) ? result.phases : []).slice(0, 6).map((p, idx) => ({
      week: String(p.week || `${idx * 3 + 1}–${idx * 3 + 3}`).trim(),
      title: String(p.title || `Phase ${idx + 1}`).trim(),
      tasks: Array.isArray(p.tasks)
        ? p.tasks.map((t) => String(t).trim()).filter(Boolean).slice(0, 5)
        : [],
    })),
  };
}
