// ── ParticleField ─────────────────────────────────────────────────────────
// Viewport-aware, DPR-capped canvas particles for lightweight ambient motion.
import { useRef, useEffect, useCallback } from "react";

export const ParticleField = ({
  count = 50,
  color = "rgba(56, 189, 248, 0.4)",
  speed = 0.3,
  maxSize = 2.5,
  className = "",
}) => {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);
  const animFrameRef = useRef(null);
  const isVisibleRef = useRef(true);

  const getEffectiveCount = useCallback(() => {
    if (typeof window === "undefined") return count;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return Math.min(count, 12);
    }
    return window.innerWidth < 768 ? Math.max(12, Math.floor(count * 0.45)) : count;
  }, [count]);

  const init = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.floor(canvas.offsetWidth * dpr));
    canvas.height = Math.max(1, Math.floor(canvas.offsetHeight * dpr));

    const effectiveCount = getEffectiveCount();
    particlesRef.current = Array.from({ length: effectiveCount }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: (Math.random() * maxSize + 0.5) * dpr,
      dx: (Math.random() - 0.5) * speed * dpr,
      dy: (Math.random() - 0.5) * speed * dpr,
      opacity: Math.random() * 0.55 + 0.2,
    }));
  }, [getEffectiveCount, speed, maxSize]);

  useEffect(() => {
    init();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const baseColorMatch = color.match(/rgba?\(([^,]+),\s*([^,]+),\s*([^,)]+)/);
    const baseColor = baseColorMatch
      ? `rgb(${baseColorMatch[1]}, ${baseColorMatch[2]}, ${baseColorMatch[3]})`
      : color;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    const drawFrame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const particles = particlesRef.current;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reduceMotion) {
          p.x += p.dx;
          p.y += p.dy;
          if (p.x < 0) p.x = canvas.width;
          if (p.x > canvas.width) p.x = 0;
          if (p.y < 0) p.y = canvas.height;
          if (p.y > canvas.height) p.y = 0;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = baseColor;
        ctx.globalAlpha = p.opacity;
        ctx.fill();
      }

      ctx.lineWidth = 0.5;
      ctx.strokeStyle = baseColor;
      const len = particles.length;
      for (let i = 0; i < len; i++) {
        const a = particles[i];
        for (let j = i + 1; j < len; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 12000) {
            const dist = Math.sqrt(distSq);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.globalAlpha = 0.08 * (1 - dist / 110);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1.0;
    };

    const loop = () => {
      if (isVisibleRef.current) {
        drawFrame();
      }
      if (!reduceMotion) {
        animFrameRef.current = requestAnimationFrame(loop);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = entries[0]?.isIntersecting ?? true;
      },
      { rootMargin: "100px" }
    );
    observer.observe(canvas);

    drawFrame();
    if (!reduceMotion) {
      animFrameRef.current = requestAnimationFrame(loop);
    }

    const handleResize = () => {
      init();
      drawFrame();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener("resize", handleResize);
      observer.disconnect();
    };
  }, [color, init]);

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 w-full h-full pointer-events-none ${className}`}
    />
  );
};
