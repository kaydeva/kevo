// ── HeroSection ───────────────────────────────────────────────────────────
// Scroll-driven hero with progressive WebP frame preloading, dirty-flag canvas
// rendering, nearest-frame fallback, and GPU-only parallax layers.
import { useEffect, useRef, useCallback, useState } from "react";
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
  useMotionValue,
} from "framer-motion";
import { ParticleField } from "./ParticleField";
import { GlowOrb } from "./GlowOrb";

const premiumEasing = [0.16, 1, 0.3, 1];
const MAX_CONCURRENT_LOADS = 6;

export const HeroSection = ({ frameUrls }) => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const imagesRef = useRef([]);
  const lastDrawnIdxRef = useRef(-1);
  const dirtyRef = useRef(true);
  const isVisibleRef = useRef(true);
  const [firstFrameReady, setFirstFrameReady] = useState(false);

  // Cursor tracking for ambient light (desktop only)
  const cursorX = useMotionValue(0.5);
  const cursorY = useMotionValue(0.5);
  const smoothCursorX = useSpring(cursorX, { stiffness: 50, damping: 22 });
  const smoothCursorY = useSpring(cursorY, { stiffness: 50, damping: 22 });
  const cursorLeft = useTransform(smoothCursorX, (v) => `${v * 100}%`);
  const cursorTop = useTransform(smoothCursorY, (v) => `${v * 100}%`);

  const handleMouseMove = useCallback(
    (e) => {
      if (window.innerWidth < 768) return;
      cursorX.set(e.clientX / window.innerWidth);
      cursorY.set(e.clientY / window.innerHeight);
    },
    [cursorX, cursorY]
  );

  // Build priority load order: frame 0 first, then coarse keyframes, then fill in
  useEffect(() => {
    if (!frameUrls?.length) return;

    let isCancelled = false;
    imagesRef.current = new Array(frameUrls.length);
    lastDrawnIdxRef.current = -1;
    dirtyRef.current = true;

    const total = frameUrls.length;
    const queued = new Set();
    const order = [];

    const enqueue = (idx) => {
      if (idx >= 0 && idx < total && !queued.has(idx)) {
        queued.add(idx);
        order.push(idx);
      }
    };

    enqueue(0);
    for (const step of [16, 8, 4, 2, 1]) {
      for (let i = 0; i < total; i += step) enqueue(i);
    }
    enqueue(total - 1);

    let pointer = 1; // index 0 loaded immediately below

    const loadIndex = (idx, onDone) => {
      const img = new Image();
      img.decoding = "async";
      if (idx === 0) img.fetchPriority = "high";
      img.onload = () => {
        if (isCancelled) return;
        imagesRef.current[idx] = img;
        dirtyRef.current = true;
        if (idx === 0) setFirstFrameReady(true);
        onDone?.();
      };
      img.onerror = () => {
        if (!isCancelled) onDone?.();
      };
      img.src = frameUrls[idx];
    };

    const pumpQueue = () => {
      if (isCancelled) return;
      if (pointer >= order.length) return;
      const nextIdx = order[pointer++];
      loadIndex(nextIdx, pumpQueue);
    };

    // Load frame 0 immediately, then start concurrency-limited workers
    loadIndex(0, () => {
      const workers = Math.min(MAX_CONCURRENT_LOADS, order.length - 1);
      for (let w = 0; w < workers; w++) {
        pumpQueue();
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [frameUrls]);

  // Pause hero canvas work when scrolled past hero section
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = entries[0]?.isIntersecting ?? true;
        if (isVisibleRef.current) dirtyRef.current = true;
      },
      { rootMargin: "150px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keep canvas backing store sized sensibly for the current device
  useEffect(() => {
    const updateCanvasSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const maxWidth = window.innerWidth < 768 ? 960 : 1600;
      const targetW = Math.min(Math.round(canvas.clientWidth * dpr) || 1200, maxWidth);
      const targetH = Math.min(Math.round(canvas.clientHeight * dpr) || 757, Math.round((maxWidth * 9) / 16) + 120);
      if (targetW > 0 && targetH > 0 && (canvas.width !== targetW || canvas.height !== targetH)) {
        canvas.width = targetW;
        canvas.height = targetH;
        dirtyRef.current = true;
      }
    };

    updateCanvasSize();
    window.addEventListener("resize", updateCanvasSize);
    return () => window.removeEventListener("resize", updateCanvasSize);
  }, []);

  // Scroll tracking
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const totalFrames = frameUrls?.length || 0;
  const rawFrame = useTransform(
    scrollYProgress,
    [0, 1],
    [0, Math.max(0, totalFrames - 1)]
  );
  const smoothFrame = useSpring(rawFrame, {
    stiffness: 110,
    damping: 22,
    mass: 0.35,
  });

  // Find exact frame or closest loaded frame so canvas never blanks out
  const findBestFrame = (targetIdx) => {
    const imgs = imagesRef.current;
    const exact = imgs[targetIdx];
    if (exact && exact.complete && exact.naturalWidth > 0) return { img: exact, idx: targetIdx };
    for (let offset = 1; offset < imgs.length; offset++) {
      const prev = imgs[targetIdx - offset];
      if (prev && prev.complete && prev.naturalWidth > 0) return { img: prev, idx: targetIdx - offset };
      const next = imgs[targetIdx + offset];
      if (next && next.complete && next.naturalWidth > 0) return { img: next, idx: targetIdx + offset };
    }
    return null;
  };

  // Dirty-flag canvas render loop
  useEffect(() => {
    let raf;
    const render = () => {
      if (isVisibleRef.current) {
        const canvas = canvasRef.current;
        if (canvas && totalFrames > 0) {
          const targetIdx = Math.min(totalFrames - 1, Math.max(0, Math.round(smoothFrame.get())));
          if (dirtyRef.current || targetIdx !== lastDrawnIdxRef.current) {
            const match = findBestFrame(targetIdx);
            if (match) {
              const ctx = canvas.getContext("2d");
              if (ctx) {
                const { img, idx } = match;
                const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
                const x = canvas.width / 2 - (img.width / 2) * scale;
                const y = canvas.height / 2 - (img.height / 2) * scale;
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, x, y, img.width * scale, img.height * scale);
                lastDrawnIdxRef.current = idx;
                dirtyRef.current = false;
              }
            }
          }
        }
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [smoothFrame, totalFrames]);

  // ── Pure GPU transforms (opacity + transform only, no expensive CSS blur) ──
  const titleOpacity = useTransform(scrollYProgress, [0.06, 0.24, 0.58, 0.76], [0, 1, 1, 0]);
  const titleY = useTransform(scrollYProgress, [0.06, 0.24, 0.58, 0.76], [36, 0, 0, -40]);

  const subtitleOpacity = useTransform(scrollYProgress, [0.12, 0.3, 0.58, 0.74], [0, 1, 1, 0]);
  const subtitleY = useTransform(scrollYProgress, [0.12, 0.3], [24, 0]);

  const scrollHintOpacity = useTransform(scrollYProgress, [0, 0.06, 0.16], [1, 1, 0]);

  const exitScale = useTransform(scrollYProgress, [0.65, 1], [1, 1.06]);
  const exitOpacity = useTransform(scrollYProgress, [0.68, 0.96], [1, 0]);

  const dustY = useTransform(scrollYProgress, [0, 1], [0, -100]);
  const orbY = useTransform(scrollYProgress, [0, 1], [0, -60]);
  const scanLineY = useTransform(scrollYProgress, [0, 1], ["-10%", "110%"]);

  return (
    <section
      ref={containerRef}
      className="relative h-[240vh] md:h-[280vh] bg-[#050505]"
      onMouseMove={handleMouseMove}
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* ── Particle field layer ────────────────────────────────────── */}
        <motion.div style={{ y: dustY }} className="absolute inset-0 z-[1]">
          <ParticleField
            count={36}
            color="rgba(56, 189, 248, 0.3)"
            speed={0.15}
            maxSize={1.8}
          />
        </motion.div>

        {/* ── Ambient glow orbs ───────────────────────────────────────── */}
        <motion.div style={{ y: orbY }} className="absolute inset-0 z-[2] pointer-events-none">
          <GlowOrb color="rgba(0, 240, 255, 0.08)" size={520} x="25%" y="35%" duration={7} />
          <GlowOrb color="rgba(99, 102, 241, 0.06)" size={440} x="75%" y="65%" duration={9} />
        </motion.div>

        {/* ── Cursor-following ambient light (desktop) ────────────────── */}
        <motion.div
          className="hidden md:block absolute w-[420px] h-[420px] rounded-full pointer-events-none z-[3]"
          style={{
            left: cursorLeft,
            top: cursorTop,
            translateX: "-50%",
            translateY: "-50%",
            background:
              "radial-gradient(circle, rgba(0,240,255,0.08) 0%, rgba(0,240,255,0.02) 40%, transparent 70%)",
          }}
        />

        {/* ── Canvas (main visual) ────────────────────────────────────── */}
        <motion.div
          initial={{ opacity: 0.85, scale: 1.02 }}
          animate={{ opacity: firstFrameReady ? 1 : 0.85, scale: 1 }}
          transition={{ duration: 0.45, ease: premiumEasing }}
          style={{
            opacity: exitOpacity,
            scale: exitScale,
            willChange: "transform, opacity",
          }}
          className="absolute inset-0 z-[5] flex items-center justify-center"
        >
          <canvas
            ref={canvasRef}
            className="w-full h-full object-cover object-center"
          />
        </motion.div>

        {/* ── Scan line effect ────────────────────────────────────────── */}
        <motion.div
          style={{ top: scanLineY }}
          className="absolute left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent z-[6] pointer-events-none"
        />

        {/* ── Vignette overlay ────────────────────────────────────────── */}
        <div
          className="absolute inset-0 z-[8] pointer-events-none"
          style={{
            background:
              "radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.6) 100%)",
          }}
        />

        {/* ── Top Badge (visible immediately) ─────────────────────────── */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: premiumEasing }}
          style={{ opacity: useTransform(scrollYProgress, [0.58, 0.76], [1, 0]) }}
          className="absolute top-24 left-0 right-0 z-20 flex justify-center pointer-events-none px-4"
        >
          <div className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full border border-white/[0.08] bg-black/30 backdrop-blur-md text-white/70 text-xs font-medium tracking-[0.2em] uppercase">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            </span>
            Your Assistant - Kevo -
          </div>
        </motion.div>

        {/* ── Title & Subtitle (revealed on scroll) ───────────────────── */}
        <motion.div
          style={{
            opacity: titleOpacity,
            y: titleY,
            willChange: "transform, opacity",
          }}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center pointer-events-none px-6 md:px-12 lg:px-24"
        >
          <h1 className="text-5xl sm:text-6xl md:text-8xl lg:text-9xl font-heading font-medium tracking-tighter text-white leading-[1.05]">
            Intelligence,
            <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-cyan-200 to-cyan-400 drop-shadow-[0_0_30px_rgba(0,240,255,0.15)]">
              Materialized.
            </span>
          </h1>

          <motion.p
            style={{ opacity: subtitleOpacity, y: subtitleY }}
            className="mt-6 text-lg md:text-xl text-white/50 max-w-2xl font-light leading-relaxed"
          >
            AI-powered career intelligence that understands who you are
            <br className="hidden md:block" /> and builds your future path.
          </motion.p>
        </motion.div>

        {/* ── Scroll hint (visible at top of page) ────────────────────── */}
        <motion.div
          style={{ opacity: scrollHintOpacity }}
          className="absolute bottom-10 left-0 right-0 z-20 flex flex-col items-center gap-2 pointer-events-none"
        >
          <span className="text-[10px] tracking-[0.3em] uppercase text-white/40">
            Scroll to explore
          </span>
          <motion.div
            animate={{ y: [0, 7, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            className="w-5 h-8 rounded-full border border-white/20 flex items-start justify-center pt-1.5"
          >
            <div className="w-1 h-2 rounded-full bg-cyan-400/70" />
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};
