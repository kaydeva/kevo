import { useMemo } from "react";
import { HeroSection } from "../components/HeroSection";
import { JourneySection } from "../components/JourneySection";
import { HowItWorks } from "../components/HowItWorks";
import { WhyOmnis } from "../components/WhyOmnis";
import { EnterpriseCTA } from "../components/EnterpriseCTA";
import { PageTransition } from "../components/PageTransition";

const TOTAL_FRAMES = 133;
const ALL_FRAME_URLS = Array.from(
  { length: TOTAL_FRAMES },
  (_, i) => `/frames/frame-${String(i + 1).padStart(3, "0")}.webp`
);

export const HomePage = () => {
  // On mobile / constrained connections, load every 2nd frame (~67 frames, ~2.9MB)
  // to keep memory usage and network weight lightweight while keeping scroll smooth.
  const frameUrls = useMemo(() => {
    if (typeof window === "undefined") return ALL_FRAME_URLS;
    const isSmallScreen = window.innerWidth < 768;
    const saveData = Boolean(navigator.connection?.saveData);
    if (isSmallScreen || saveData) {
      return ALL_FRAME_URLS.filter((_, idx) => idx % 2 === 0 || idx === ALL_FRAME_URLS.length - 1);
    }
    return ALL_FRAME_URLS;
  }, []);

  return (
    <PageTransition>
      <HeroSection frameUrls={frameUrls} />
      <JourneySection />
      <HowItWorks />
      <WhyOmnis />
      <EnterpriseCTA />
    </PageTransition>
  );
};

export default HomePage;
