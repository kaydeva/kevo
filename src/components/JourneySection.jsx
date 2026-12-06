// ── JourneySection ────────────────────────────────────────────────────────
// Interactive video section with smooth faststart playback, desktop mouse-scrub,
// cursor glow, and snappy navigation.
import { useRef, useEffect, useCallback, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform, useScroll } from "framer-motion";
import { useNavigate } from "react-router-dom";

const premiumEasing = [0.16, 1, 0.3, 1];
const SCRUB_SENSITIVITY = 2.2;
const MOBILE_BREAKPOINT = 1024;

export const JourneySection = () => {
  const navigate = useNavigate();
  const sectionRef = useRef(null);
  const videoRef = useRef(null);
  const prevMouseX = useRef(null);
  const isSeeking = useRef(false);
  const seekTimeoutRef = useRef(null);
  const pendingTime = useRef(null);
  const isUserScrubbing = useRef(false);
  const scrubIdleTimer = useRef(null);
  const [inView, setInView] = useState(false);
  const [isDesktop, setIsDesktop] = useState(
    typeof window !== "undefined" ? window.innerWidth >= MOBILE_BREAKPOINT : true
  );

  // ── Scroll-linked entry transition (GPU transforms only, no blur) ───────
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 0.92", "start 0.15"],
  });

  const sectionOpacity = useTransform(scrollYProgress, [0, 0.35], [0.25, 1]);
  const sectionScale = useTransform(scrollYProgress, [0, 0.4], [1.03, 1]);
  const textOpacity = useTransform(scrollYProgress, [0.12, 0.55], [0, 1]);
  const textY = useTransform(scrollYProgress, [0.12, 0.55], [24, 0]);

  // ── Video seeking helper ────────────────────────────────────────────────
  const applyNextFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || pendingTime.current === null) return;
    const target = pendingTime.current;
    pendingTime.current = null;
    video.currentTime = target;
    clearTimeout(seekTimeoutRef.current);
    seekTimeoutRef.current = setTimeout(() => {
      isSeeking.current = false;
    }, 180);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onSeeked = () => {
      clearTimeout(seekTimeoutRef.current);
      isSeeking.current = false;
      if (pendingTime.current !== null) {
        isSeeking.current = true;
        applyNextFrame();
      }
    };

    video.addEventListener("seeked", onSeeked);
    return () => {
      video.removeEventListener("seeked", onSeeked);
      clearTimeout(seekTimeoutRef.current);
    };
  }, [applyNextFrame]);

  // ── Track viewport visibility to start/pause video cleanly ──────────────
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { rootMargin: "250px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= MOBILE_BREAKPOINT);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Autoplay gently whenever section is visible (resumes automatically if desktop user stops scrubbing)
  const ensurePlaying = useCallback(() => {
    const video = videoRef.current;
    if (!video || !inView) return;
    if (isDesktop && isUserScrubbing.current) return;
    video.loop = true;
    video.muted = true;
    video.playbackRate = isDesktop ? 0.85 : 1;
    video.play().catch(() => {});
  }, [inView, isDesktop]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (inView) {
      ensurePlaying();
    } else {
      video.pause();
    }
  }, [inView, ensurePlaying]);

  // ── Desktop mouse-scrub mechanic ────────────────────────────────────────
  useEffect(() => {
    let frameId = null;
    let targetTime = null;

    const handleMouseMove = (e) => {
      if (!isDesktop || !inView) return;
      const video = videoRef.current;
      if (!video || !video.duration || Number.isNaN(video.duration)) return;

      const rect = sectionRef.current?.getBoundingClientRect();
      if (!rect || e.clientY < rect.top || e.clientY > rect.bottom) return;

      const currentX = e.clientX;
      if (prevMouseX.current === null) {
        prevMouseX.current = currentX;
        return;
      }

      const delta = currentX - prevMouseX.current;
      prevMouseX.current = currentX;
      if (Math.abs(delta) < 1) return;

      isUserScrubbing.current = true;
      if (!video.paused) video.pause();
      clearTimeout(scrubIdleTimer.current);
      scrubIdleTimer.current = setTimeout(() => {
        isUserScrubbing.current = false;
        targetTime = null;
        ensurePlaying();
      }, 1400);

      const scrubOffset = (delta / window.innerWidth) * SCRUB_SENSITIVITY * video.duration;
      if (targetTime === null) {
        targetTime = video.currentTime;
      }
      targetTime = Math.min(Math.max(targetTime + scrubOffset, 0), video.duration);

      if (!frameId) {
        frameId = requestAnimationFrame(() => {
          frameId = null;
          if (video && targetTime !== null) {
            if (isSeeking.current) {
              pendingTime.current = targetTime;
            } else {
              isSeeking.current = true;
              pendingTime.current = targetTime;
              applyNextFrame();
            }
          }
        });
      }
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (frameId) cancelAnimationFrame(frameId);
      clearTimeout(scrubIdleTimer.current);
      prevMouseX.current = null;
    };
  }, [isDesktop, inView, applyNextFrame, ensurePlaying]);

  // ── Cursor glow (desktop) ───────────────────────────────────────────────
  const mouseX = useMotionValue(typeof window !== "undefined" ? window.innerWidth / 2 : 500);
  const mouseY = useMotionValue(typeof window !== "undefined" ? window.innerHeight / 2 : 400);
  const smoothMouseX = useSpring(mouseX, { stiffness: 100, damping: 20 });
  const smoothMouseY = useSpring(mouseY, { stiffness: 100, damping: 20 });

  const handleSectionMouseMove = useCallback(
    (e) => {
      if (!isDesktop) return;
      const rect = sectionRef.current?.getBoundingClientRect();
      if (!rect) return;
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    },
    [isDesktop, mouseX, mouseY]
  );

  return (
    <motion.section
      ref={sectionRef}
      onMouseMove={handleSectionMouseMove}
      style={{ opacity: sectionOpacity, scale: sectionScale, willChange: "transform, opacity" }}
      className="relative min-h-screen overflow-hidden flex items-center justify-center bg-[#050505]"
    >
      {/* ── Video background ────────────────────────────────────────────── */}
      <div className="absolute inset-0 z-0">
        <video
          ref={videoRef}
          src="/roboty.mp4"
          poster="/thinking-bot.webp"
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          onCanPlay={ensurePlaying}
          className="w-full h-full object-cover"
          style={{ pointerEvents: "none" }}
        />
        <div className="absolute inset-0 bg-black/45" />
        <div
          className="absolute inset-0"
          style={{
            background: "radial-gradient(ellipse at center, transparent 30%, rgba(0,0,0,0.72) 100%)",
          }}
        />
        <div className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-black to-transparent" />
      </div>

      {/* ── Cursor glow (desktop only) ──────────────────────────────────── */}
      {isDesktop && (
        <motion.div
          className="absolute w-[500px] h-[500px] rounded-full pointer-events-none z-10"
          style={{
            x: smoothMouseX,
            y: smoothMouseY,
            translateX: "-50%",
            translateY: "-50%",
            background:
              "radial-gradient(circle, rgba(0,240,255,0.10) 0%, rgba(14,165,233,0.04) 40%, transparent 70%)",
          }}
        />
      )}

      {/* ── Scrub hint (desktop) ────────────────────────────────────────── */}
      {isDesktop && (
        <p className="absolute top-8 right-8 z-30 text-white/35 text-xs tracking-widest uppercase font-light select-none">
          Move cursor to explore ←→
        </p>
      )}

      {/* ── Content ─────────────────────────────────────────────────────── */}
      <motion.div
        style={{ opacity: textOpacity, y: textY }}
        className="relative z-20 flex flex-col items-center text-center gap-8 px-6"
      >
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-cyan-500/20 bg-black/40 backdrop-blur-md text-cyan-400/90 text-xs font-medium tracking-widest uppercase">
          <span className="relative flex h-1.5 w-1.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          </span>
          Neural Interface Active
        </div>

        <h2 className="text-5xl md:text-7xl font-heading font-medium tracking-tighter text-white leading-[1.08] drop-shadow-[0_2px_40px_rgba(0,0,0,0.8)]">
          Ready to begin
          <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-400">
            your journey?
          </span>
        </h2>

        <p className="text-lg text-white/60 max-w-md font-light leading-relaxed">
          Step into the next generation of AI-powered career intelligence. Your personalised path awaits.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 mt-2">
          <motion.button
            whileHover={{ scale: 1.04, boxShadow: "0 0 40px rgba(0,240,255,0.45)" }}
            whileTap={{ scale: 0.96 }}
            transition={{ duration: 0.2, ease: premiumEasing }}
            onClick={() => navigate("/journey")}
            className="px-9 py-4 rounded-full font-semibold text-black bg-gradient-to-r from-cyan-300 to-sky-400 shadow-[0_0_30px_rgba(0,240,255,0.28)] transition-shadow duration-200 flex items-center justify-center gap-3 text-base"
          >
            <span>Start my journey</span>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
            </svg>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            transition={{ duration: 0.2, ease: premiumEasing }}
            onClick={() => navigate("/how-it-works")}
            className="px-9 py-4 rounded-full font-medium text-white/90 border border-white/15 bg-white/[0.06] backdrop-blur-md hover:bg-white/[0.10] hover:border-cyan-500/40 hover:text-white transition-colors duration-200 flex items-center justify-center gap-3 text-base"
          >
            <svg className="w-4 h-4 text-cyan-400/80" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            See how it works
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            transition={{ duration: 0.2, ease: premiumEasing }}
            onClick={() => navigate("/ai-features")}
            className="px-9 py-4 rounded-full font-medium text-white/90 border border-cyan-400/20 bg-cyan-400/10 backdrop-blur-md hover:bg-cyan-400/20 hover:border-cyan-400/40 hover:text-white transition-colors duration-200 flex items-center justify-center gap-3 text-base"
          >
            <svg className="w-4 h-4 text-cyan-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            AI Features
          </motion.button>
        </div>
      </motion.div>
    </motion.section>
  );
};
