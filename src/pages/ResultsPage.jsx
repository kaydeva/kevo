// ── ResultsPage ───────────────────────────────────────────────────────────
// AI-generated personality results, tailored job matches, and interactive
// per-career learning roadmap.
import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { matchJobs, generateRoadmap } from "../services/api";
import { ParticleField } from "../components/ParticleField";
import { GlowOrb } from "../components/GlowOrb";
import { PageTransition } from "../components/PageTransition";

const easing = [0.16, 1, 0.3, 1];

// ── Animated Trait Bar ────────────────────────────────────────────────────
const TraitBar = ({ label, value, delay = 0 }) => (
  <div className="space-y-1.5">
    <div className="flex justify-between text-sm">
      <span className="text-white/70">{label}</span>
      <span className="text-cyan-400 font-medium">{value}%</span>
    </div>
    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 0.55, delay, ease: easing }}
        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 shadow-[0_0_12px_rgba(0,240,255,0.4)]"
      />
    </div>
  </div>
);

// ── Job Card ──────────────────────────────────────────────────────────────
const JobCard = ({ job, index, isSelected, onSelect }) => (
  <motion.button
    type="button"
    onClick={() => onSelect(job)}
    initial={{ opacity: 0, y: 16 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay: index * 0.05, duration: 0.35, ease: easing }}
    className={`text-left group relative rounded-2xl p-6 transition-all duration-200 border ${
      isSelected
        ? "bg-cyan-400/[0.06] border-cyan-400/50 shadow-[0_0_24px_rgba(0,240,255,0.12)]"
        : "bg-white/[0.02] border-white/[0.06] hover:border-cyan-400/30 hover:bg-white/[0.04]"
    }`}
  >
    <div className="absolute -top-3 right-4 px-3 py-1 rounded-full text-xs font-semibold bg-gradient-to-r from-cyan-400 to-blue-500 text-black shadow-[0_0_15px_rgba(0,240,255,0.3)]">
      {job.match}% Match
    </div>

    <div className="flex items-center justify-between gap-2 mb-2 pr-16">
      <h3 className="text-lg font-heading font-semibold text-white group-hover:text-cyan-400 transition-colors">
        {job.title}
      </h3>
    </div>

    <p className="text-sm text-white/55 mb-3 leading-relaxed">{job.description}</p>
    {job.reason && (
      <p className="text-xs text-cyan-300/75 mb-4 leading-relaxed">
        Why it fits: {job.reason}
      </p>
    )}

    <div className="flex flex-wrap items-center gap-2 mb-4">
      <span className="text-xs px-2.5 py-1 rounded-lg bg-green-500/10 text-green-400 border border-green-500/20">
        {job.salary}
      </span>
      <span className="text-xs px-2.5 py-1 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
        {job.growth} Growth
      </span>
      {isSelected && (
        <span className="text-[11px] px-2.5 py-1 rounded-lg bg-cyan-400/15 text-cyan-300 border border-cyan-400/30 font-medium">
          Active Roadmap
        </span>
      )}
    </div>

    <div className="flex flex-wrap gap-1.5">
      {(job.skills || []).map((skill) => (
        <span
          key={skill}
          className="text-[11px] px-2 py-0.5 rounded-md bg-white/[0.04] text-white/45 border border-white/[0.06]"
        >
          {skill}
        </span>
      ))}
    </div>
  </motion.button>
);

// ── Roadmap Phase ─────────────────────────────────────────────────────────
const RoadmapPhase = ({ phase, index, total }) => (
  <motion.div
    initial={{ opacity: 0, x: -16 }}
    animate={{ opacity: 1, x: 0 }}
    transition={{ delay: index * 0.06, duration: 0.32, ease: easing }}
    className="relative pl-8 pb-8"
  >
    {index < total - 1 && (
      <div className="absolute left-[11px] top-6 bottom-0 w-px bg-gradient-to-b from-cyan-400/40 to-transparent" />
    )}

    <div className="absolute left-0 top-1 w-[22px] h-[22px] rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 shadow-[0_0_12px_rgba(0,240,255,0.4)] flex items-center justify-center">
      <span className="text-[9px] font-bold text-black">{index + 1}</span>
    </div>

    <div className="bg-white/[0.02] border border-white/[0.06] rounded-xl p-5 hover:border-cyan-400/20 transition-colors duration-200">
      <div className="flex items-center gap-3 mb-3">
        <span className="text-xs px-2.5 py-1 rounded-lg bg-cyan-400/10 text-cyan-400 border border-cyan-400/20 font-medium">
          Week {phase.week}
        </span>
        <h4 className="text-base font-heading font-semibold text-white">
          {phase.title}
        </h4>
      </div>
      <ul className="space-y-2">
        {(phase.tasks || []).map((task, i) => (
          <li key={i} className="flex items-start gap-2.5 text-sm text-white/55">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-cyan-400/50 flex-shrink-0" />
            {task}
          </li>
        ))}
      </ul>
    </div>
  </motion.div>
);

// ── Main Page ─────────────────────────────────────────────────────────────
const ResultsPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const personality = location.state?.personality;
  const answers = location.state?.answers;
  const questions = location.state?.questions;

  const [jobs, setJobs] = useState(null);
  const [selectedJob, setSelectedJob] = useState(null);
  const [roadmap, setRoadmap] = useState(null);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingRoadmap, setLoadingRoadmap] = useState(true);
  const [jobsError, setJobsError] = useState(null);
  const [roadmapError, setRoadmapError] = useState(null);

  const loadRoadmapForJob = useCallback(
    async (job) => {
      if (!personality) return;
      setSelectedJob(job);
      setLoadingRoadmap(true);
      setRoadmapError(null);
      try {
        const data = await generateRoadmap(personality, job, answers, questions);
        setRoadmap(data);
      } catch (err) {
        setRoadmapError(err.message || "Could not generate roadmap.");
      } finally {
        setLoadingRoadmap(false);
      }
    },
    [personality, answers, questions]
  );

  const fetchAll = useCallback(async () => {
    if (!personality) return;
    try {
      const jobsData = await matchJobs(personality, answers, questions);
      setJobs(jobsData);
      setLoadingJobs(false);

      const topJob = jobsData?.jobs?.[0] || null;
      await loadRoadmapForJob(topJob);
    } catch (err) {
      setJobsError(err.message || "Could not generate career matches.");
      setLoadingJobs(false);
      setLoadingRoadmap(false);
    }
  }, [personality, answers, questions, loadRoadmapForJob]);

  const handleRetryAll = () => {
    setLoadingJobs(true);
    setLoadingRoadmap(true);
    setJobsError(null);
    setRoadmapError(null);
    fetchAll();
  };

  useEffect(() => {
    let cancelled = false;
    if (!personality) return;
    (async () => {
      try {
        const jobsData = await matchJobs(personality, answers, questions);
        if (cancelled) return;
        setJobs(jobsData);
        setLoadingJobs(false);

        const topJob = jobsData?.jobs?.[0] || null;
        setSelectedJob(topJob);
        const roadData = await generateRoadmap(personality, topJob, answers, questions);
        if (cancelled) return;
        setRoadmap(roadData);
        setLoadingRoadmap(false);
      } catch (err) {
        if (cancelled) return;
        setJobsError(err.message || "Could not generate career matches.");
        setLoadingJobs(false);
        setLoadingRoadmap(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [personality, answers, questions]);

  if (!personality) {
    return (
      <PageTransition>
        <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center justify-center px-6">
          <h1 className="text-3xl font-heading mb-4">No results yet</h1>
          <p className="text-white/50 mb-8">Complete the personality quiz first.</p>
          <button
            onClick={() => navigate("/journey")}
            className="px-6 py-3 rounded-xl font-semibold text-black bg-gradient-to-r from-cyan-400 to-blue-500 hover:shadow-[0_0_30px_rgba(0,240,255,0.4)] transition-shadow"
          >
            Start the quiz →
          </button>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="min-h-screen bg-[#050505] text-white relative overflow-hidden">
        <ParticleField count={26} color="rgba(56, 189, 248, 0.25)" speed={0.1} />
        <GlowOrb color="rgba(0, 240, 255, 0.06)" size={620} x="70%" y="20%" />
        <GlowOrb color="rgba(139, 92, 246, 0.05)" size={460} x="20%" y="80%" duration={12} />

        <div className="relative z-10 px-4 sm:px-6 md:px-12 lg:px-24 py-16 sm:py-24 max-w-6xl mx-auto">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: easing }}
            className="text-center mb-16"
          >
            <p className="text-xs uppercase tracking-[0.3em] text-cyan-400/70 mb-4 font-medium">
              Your AI-Generated Journey
            </p>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-heading font-medium text-white mb-6 leading-tight">
              Here&apos;s what the AI{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-blue-400">
                discovered
              </span>
            </h1>
            <p className="text-lg text-white/45 max-w-2xl mx-auto">
              {personality.summary ||
                "Personality analysis, ideal career matches, and a personalized learning roadmap — generated directly from your responses."}
            </p>
          </motion.div>

          {/* ── Personality Panel ─────────────────────────────────────────── */}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: easing }}
            className="mb-16"
          >
            <div className="bg-white/[0.02] border border-white/[0.06] rounded-2xl p-6 sm:p-8 md:p-10 backdrop-blur-xl">
              <div className="flex items-center gap-3 mb-8">
                <span className="text-2xl">🧠</span>
                <h2 className="text-2xl font-heading font-semibold text-white">
                  Personality Analysis
                </h2>
              </div>

              <div className="grid md:grid-cols-2 gap-10">
                <div className="space-y-6">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-white/30 mb-2">
                      Personality Type
                    </p>
                    <h3 className="text-2xl font-heading font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-blue-400">
                      {personality.type}
                    </h3>
                  </div>

                  <div>
                    <p className="text-xs uppercase tracking-wider text-white/30 mb-2">
                      Work Style
                    </p>
                    <p className="text-sm text-white/65 leading-relaxed">
                      {personality.workStyle}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-green-400/60 mb-2">
                        Strengths
                      </p>
                      <ul className="space-y-1.5">
                        {(Array.isArray(personality.strengths)
                          ? personality.strengths
                          : [personality.strengths]
                        ).map((s, i) => (
                          <li key={i} className="text-sm text-white/55 flex items-start gap-2">
                            <span className="text-green-400 mt-0.5">+</span> {s}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs uppercase tracking-wider text-orange-400/60 mb-2">
                        Growth Areas
                      </p>
                      <ul className="space-y-1.5">
                        {(Array.isArray(personality.weaknesses)
                          ? personality.weaknesses
                          : [personality.weaknesses]
                        ).map((w, i) => (
                          <li key={i} className="text-sm text-white/55 flex items-start gap-2">
                            <span className="text-orange-400 mt-0.5">−</span> {w}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {personality.traits && (
                  <div className="space-y-4">
                    <p className="text-xs uppercase tracking-wider text-white/30 mb-3">
                      Trait Scores
                    </p>
                    {Object.entries(personality.traits).map(([key, val], i) => (
                      <TraitBar
                        key={key}
                        label={key.charAt(0).toUpperCase() + key.slice(1)}
                        value={val}
                        delay={i * 0.04}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.section>

          {/* ── Job Matches ───────────────────────────────────────────────── */}
          <section className="mb-16">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-8">
              <div className="flex items-center gap-3">
                <span className="text-2xl">💼</span>
                <h2 className="text-2xl font-heading font-semibold text-white">
                  Career Matches
                </h2>
              </div>
              {!loadingJobs && jobs?.jobs?.length > 0 && (
                <p className="text-xs text-white/40">
                  Click any role to customize your roadmap below
                </p>
              )}
            </div>

            {jobsError ? (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-sm text-red-300">{jobsError}</p>
                <button
                  onClick={handleRetryAll}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-white text-black hover:bg-cyan-50 transition-colors"
                >
                  Retry AI Match
                </button>
              </div>
            ) : loadingJobs ? (
              <div className="grid md:grid-cols-2 gap-6">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="bg-white/[0.02] border border-white/[0.04] rounded-2xl p-6 animate-pulse"
                  >
                    <div className="h-5 w-40 bg-white/[0.06] rounded mb-3" />
                    <div className="h-3 w-full bg-white/[0.04] rounded mb-2" />
                    <div className="h-3 w-3/4 bg-white/[0.04] rounded" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-6">
                {jobs?.jobs?.map((job, i) => (
                  <JobCard
                    key={job.title + i}
                    job={job}
                    index={i}
                    isSelected={selectedJob?.title === job.title}
                    onSelect={loadRoadmapForJob}
                  />
                ))}
              </div>
            )}
          </section>

          {/* ── Learning Roadmap ──────────────────────────────────────────── */}
          <section className="mb-16">
            <div className="flex items-center gap-3 mb-2">
              <span className="text-2xl">📚</span>
              <h2 className="text-2xl font-heading font-semibold text-white">
                Learning Roadmap
                {roadmap?.targetRole || selectedJob?.title ? (
                  <span className="text-cyan-400 font-normal text-lg ml-2">
                    · {roadmap?.targetRole || selectedJob?.title}
                  </span>
                ) : null}
              </h2>
            </div>
            {roadmap?.timeline && !loadingRoadmap && (
              <p className="text-sm text-cyan-400/70 mb-8 ml-11">
                Estimated timeline: {roadmap.timeline}
              </p>
            )}

            {roadmapError ? (
              <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-sm text-red-300">{roadmapError}</p>
                <button
                  onClick={() => loadRoadmapForJob(selectedJob)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-white text-black hover:bg-cyan-50 transition-colors"
                >
                  Retry Roadmap
                </button>
              </div>
            ) : loadingRoadmap ? (
              <div className="space-y-4 pl-8 mt-6">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="bg-white/[0.02] border border-white/[0.04] rounded-xl p-5 animate-pulse"
                  >
                    <div className="h-4 w-32 bg-white/[0.06] rounded mb-3" />
                    <div className="h-3 w-full bg-white/[0.04] rounded mb-2" />
                    <div className="h-3 w-2/3 bg-white/[0.04] rounded" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-6">
                {roadmap?.phases?.map((phase, i) => (
                  <RoadmapPhase
                    key={phase.title + i}
                    phase={phase}
                    index={i}
                    total={roadmap.phases.length}
                  />
                ))}
              </div>
            )}
          </section>

          {/* ── Actions ───────────────────────────────────────────────────── */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4 sm:gap-6 mt-12">
            <button
              onClick={() => navigate("/journey")}
              className="px-8 py-3 rounded-xl text-sm font-semibold text-black bg-gradient-to-r from-cyan-400 to-blue-500 hover:shadow-[0_0_30px_rgba(0,240,255,0.4)] transition-shadow duration-200 w-full sm:w-auto"
            >
              Retake Quiz
            </button>
            <button
              onClick={() => navigate("/")}
              className="px-8 py-3 rounded-xl text-sm font-medium text-white/55 border border-white/[0.08] hover:bg-white/[0.04] transition-colors duration-200 w-full sm:w-auto"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    </PageTransition>
  );
};

export default ResultsPage;
