import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import xss from 'xss-clean';
import { rateLimit } from 'express-rate-limit';
import pkg from 'express-validator';
const { body, validationResult } = pkg;
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  analyzePersonalityWithAI,
  matchJobsWithAI,
  generateRoadmapWithAI,
} from './server/ai.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Trust reverse proxy (Railway / Vercel / Nginx) so rate limiting uses real client IP
app.set('trust proxy', 1);

// ==========================================
// 🛡️ SECURITY & UTILITY MIDDLEWARE
// ==========================================

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser requests (curl, healthchecks) or wildcard when FRONTEND_URL is unset
    if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes('*')) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(origin) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
      return callback(null, true);
    }
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};
app.use(cors(corsOptions));

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Rate Limiting
const emailLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: { success: false, error: 'Too many requests, please try again after a minute.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { success: false, error: 'Too many AI analysis requests. Please wait a minute and try again.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// ==========================================
// 📧 NODEMAILER CONFIGURATION
// ==========================================
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '465', 10),
  secure: process.env.SMTP_SECURE !== 'false',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

transporter.verify((error) => {
  if (error) {
    console.warn('⚠️ SMTP Configuration Warning: Ensure valid credentials are set in env.');
  } else {
    console.log('✅ SMTP Server is ready to send messages');
  }
});

if (!(process.env.KEVO_API_KEY || process.env.GEMINI_API_KEY)) {
  console.warn('⚠️ AI Key Warning: KEVO_API_KEY / GEMINI_API_KEY is not set.');
} else {
  console.log('✅ Kevo AI engine configured');
}

// ==========================================
// 🚀 API ENDPOINTS
// ==========================================

app.get(['/health', '/api/health'], (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    service: 'kevo-backend',
    aiConfigured: Boolean(process.env.KEVO_API_KEY || process.env.GEMINI_API_KEY),
  });
});

// ── 1. Enterprise Email Request ───────────────────────────────────────────
const validateEnterpriseRequest = [
  body('email')
    .trim()
    .isEmail().withMessage('Please provide a valid email address.')
    .normalizeEmail()
    .escape(),
];

const handleEnterpriseRequest = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  const { email } = req.body;

  try {
    const mailOptions = {
      from: `"Kevo Enterprise" <${process.env.SMTP_USER}>`,
      to: process.env.TO_EMAIL || 'kaydeva.godigital@gmail.com',
      subject: `New Enterprise Pilot Request: ${email}`,
      text: `A new organization has requested access to the Enterprise Pilot program.\n\nEmail: ${email}\nDate: ${new Date().toISOString()}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; line-height: 1.6;">
          <h2 style="color: #0ea5e9;">New Enterprise Pilot Request</h2>
          <p>A new organization has requested access to the Kevo Enterprise Pilot program.</p>
          <p><strong>Email:</strong> <a href="mailto:${email}">${email}</a></p>
          <p><strong>Requested At:</strong> ${new Date().toISOString()}</p>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    return res.status(200).json({ success: true, message: 'Request received successfully.' });
  } catch (error) {
    console.error('Email dispatch failed:', error.message);
    return res.status(500).json({
      success: false,
      error: 'An internal server error occurred while processing your request.',
    });
  }
};

app.post('/enterprise-request', xss(), emailLimiter, validateEnterpriseRequest, handleEnterpriseRequest);
app.post('/api/enterprise-request', xss(), emailLimiter, validateEnterpriseRequest, handleEnterpriseRequest);

// ── 2. AI Personality Analysis ────────────────────────────────────────────
const validateAnswers = [
  body('answers')
    .isArray({ min: 1, max: 12 })
    .withMessage('Answers must be a non-empty array.'),
  body('answers.*')
    .custom((val) => {
      if (typeof val === 'string') return val.trim().length > 0 && val.length <= 2000;
      if (val && typeof val === 'object' && typeof val.answer === 'string') {
        return val.answer.trim().length > 0 && val.answer.length <= 2000;
      }
      return false;
    })
    .withMessage('Each answer must be non-empty text (max 2000 chars).'),
];

app.post('/api/analyze-personality', aiLimiter, validateAnswers, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: errors.array()[0]?.msg || 'Invalid questionnaire entries.',
      errors: errors.array(),
    });
  }

  try {
    const { answers, questions } = req.body;
    const personality = await analyzePersonalityWithAI(answers, questions);
    return res.status(200).json({ success: true, personality });
  } catch (error) {
    console.error('AI Personality Analysis failed:', error.message);
    return res.status(502).json({
      success: false,
      error: 'AI analysis failed. Please try again.',
    });
  }
});

// ── 3. AI Career Matching ─────────────────────────────────────────────────
app.post(
  '/api/match-jobs',
  aiLimiter,
  [
    body('personality').isObject().withMessage('Personality profile is required.'),
    body('answers').optional().isArray({ max: 12 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: errors.array()[0]?.msg || 'Invalid request payload.',
      });
    }

    try {
      const { personality, answers, questions } = req.body;
      const result = await matchJobsWithAI(personality, answers, questions);
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('AI Job Matching failed:', error.message);
      return res.status(502).json({
        success: false,
        error: 'Career matching failed. Please try again.',
      });
    }
  }
);

// ── 4. AI Learning Roadmap Generation ─────────────────────────────────────
app.post(
  '/api/generate-roadmap',
  aiLimiter,
  [
    body('personality').isObject().withMessage('Personality profile is required.'),
    body('selectedJob').optional({ nullable: true }).isObject(),
    body('answers').optional({ nullable: true }).isArray({ max: 12 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: errors.array()[0]?.msg || 'Invalid request payload.',
      });
    }

    try {
      const { personality, selectedJob, answers, questions } = req.body;
      const roadmap = await generateRoadmapWithAI(personality, selectedJob, answers, questions);
      return res.status(200).json({ success: true, ...roadmap });
    } catch (error) {
      console.error('AI Roadmap Generation failed:', error.message);
      return res.status(502).json({
        success: false,
        error: 'Roadmap generation failed. Please try again.',
      });
    }
  }
);

// ==========================================
// 🖥️ STATIC FILE SERVING (Optional local/monolithic dist)
// ==========================================
const distPath = path.join(__dirname, 'dist');
const distIndex = path.join(distPath, 'index.html');

if (fs.existsSync(distIndex)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(distIndex);
  });
} else {
  app.get('/', (req, res) => {
    res.json({ success: true, service: 'kevo-backend', status: 'running' });
  });
}

// Global Error Handler
app.use((err, req, res, _next) => {
  console.error('Unhandled Server Error:', err.message);
  res.status(500).json({ success: false, error: 'Critical server error.' });
});

app.listen(PORT, () => {
  console.log(`✅ Kevo Backend Server running on port ${PORT}`);
});
