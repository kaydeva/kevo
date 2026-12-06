// ── GlowOrb ──────────────────────────────────────────────────────────────
// Lightweight ambient glow orb using soft radial gradients (no heavy CSS blur).
import { motion } from "framer-motion";

export const GlowOrb = ({
  color = "rgba(0, 240, 255, 0.15)",
  size = 400,
  x = "50%",
  y = "50%",
  duration = 8,
  className = "",
}) => (
  <motion.div
    animate={{
      scale: [1, 1.12, 0.96, 1.06, 1],
      opacity: [0.55, 0.85, 0.45, 0.75, 0.55],
    }}
    transition={{
      duration,
      repeat: Infinity,
      ease: "easeInOut",
    }}
    className={`absolute rounded-full pointer-events-none ${className}`}
    style={{
      width: size,
      height: size,
      left: x,
      top: y,
      transform: "translate(-50%, -50%)",
      willChange: "transform, opacity",
      background: `radial-gradient(circle, ${color} 0%, transparent 68%)`,
    }}
  />
);
