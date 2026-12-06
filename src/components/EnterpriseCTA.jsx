// ── EnterpriseCTA ─────────────────────────────────────────────────────────
// Enterprise call-to-action section wired to backend API via submitEnterpriseRequest.
import { useState } from "react";
import { motion } from "framer-motion";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { GlowOrb } from "./GlowOrb";
import { submitEnterpriseRequest } from "../services/api";

const easing = [0.16, 1, 0.3, 1];

export const EnterpriseCTA = () => {
  const [focused, setFocused] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const email = form.elements.email.value;
    setSubmitting(true);
    setError(null);

    try {
      await submitEnterpriseRequest(email);
      setSubmitted(true);
      form.reset();
      setTimeout(() => setSubmitted(false), 3500);
    } catch (err) {
      setError(err.message || "Failed to submit request");
      setTimeout(() => setError(null), 4000);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-24 md:py-32 px-6 md:px-12 lg:px-24 bg-omnis-dark relative z-20 flex justify-center overflow-hidden">
      <GlowOrb color="rgba(14, 165, 233, 0.08)" size={680} x="50%" y="50%" duration={8} />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.4, ease: easing }}
        className="w-full max-w-5xl bg-omnis-charcoal rounded-3xl p-6 sm:p-10 md:p-20 text-center border border-white/[0.06] relative overflow-hidden group"
      >
        <div className="absolute inset-0 bg-gradient-to-b from-cyan-400/[0.03] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            whileInView={{ scale: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.35, ease: easing }}
          >
            <ShieldCheck className="w-12 h-12 text-cyan-400 mb-6" />
          </motion.div>

          <h2 className="text-4xl md:text-6xl font-heading font-bold text-white mb-6">
            Secure Your Fleet
          </h2>
          <p className="text-xl text-white/40 max-w-2xl mb-12 leading-relaxed">
            Join elite organizations deploying autonomous agents securely within their private
            cloud. Pilot programs opening Q3.
          </p>

          <form
            className="w-full max-w-md relative flex items-center"
            onSubmit={handleSubmit}
          >
            <div
              className={`absolute -inset-1 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 blur-md transition-opacity duration-300 ${
                focused ? "opacity-20" : "opacity-0"
              }`}
            />
            <input
              type="email"
              name="email"
              placeholder="Enter enterprise email"
              className="w-full bg-omnis-dark border border-white/[0.08] rounded-full py-3 sm:py-4 pl-5 sm:pl-6 pr-[136px] sm:pr-40 text-sm sm:text-base text-white placeholder-white/20 outline-none focus:border-cyan-400/40 relative z-10 transition-colors duration-200"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              required
            />
            <button
              type="submit"
              disabled={submitting}
              className="absolute right-1.5 sm:right-2 top-1.5 sm:top-2 bottom-1.5 sm:bottom-2 bg-white text-omnis-dark font-semibold rounded-full px-4 sm:px-6 flex items-center justify-center gap-2 hover:bg-cyan-50 transition-colors z-20 group/btn text-sm sm:text-base disabled:opacity-60"
            >
              {submitted ? (
                <span className="text-green-600">Sent ✓</span>
              ) : submitting ? (
                <span>Sending…</span>
              ) : (
                <>
                  Request Access
                  <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>

          {error && (
            <div className="mt-4 text-red-400 text-sm font-medium">{error}</div>
          )}

          <div className="mt-8 text-sm text-white/25 flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
            </span>
            SOC2 Type II Certified
          </div>
        </div>
      </motion.div>
    </section>
  );
};
