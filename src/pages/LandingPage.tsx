import { useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import Navbar from "@/components/landing/Navbar";
import HeroSection from "@/components/landing/HeroSection";
import HowItWorksSection from "@/components/landing/HowItWorksSection";
import FeaturesSection from "@/components/landing/FeaturesSection";
import ProblemSolutionSection from "@/components/landing/ProblemSolutionSection";
import PricingSection from "@/components/landing/PricingSection";
import FaqSection from "@/components/landing/FaqSection";
import CtaFooterSection from "@/components/landing/CtaFooterSection";
import DemoModal from "@/components/landing/DemoModal";
import "./LandingPage.css";

export default function LandingPage() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const frame = requestAnimationFrame(() =>
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView({ block: "start" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);

  return (
    <div className="landing-page min-h-screen text-[#111827] flex flex-col font-sans selection:bg-[#EAF4FF] selection:text-[#0866F5] overflow-x-hidden">
      {/* Sticky Top Navbar */}
      <Navbar onOpenDemo={() => setIsDemoModalOpen(true)} />

      {/* Main Landing Page Sections */}
      <main className="flex-1 w-full">
        {/* Section 1: Hero */}
        <HeroSection onOpenDemo={() => setIsDemoModalOpen(true)} />

        {/* Product capabilities, followed by the review workflow. */}
        <FeaturesSection />
        <HowItWorksSection />

        {/* Section 4: Problem -> Solution Comparison */}
        <ProblemSolutionSection />

        {/* Section 5: Configurable Pricing & Plan Tiers */}
        <PricingSection />

        {/* Section 6: Frequently Asked Questions Accordion */}
        <FaqSection />
      </main>

      {/* Section 7: Final CTA & Minimal Brand Footer */}
      <CtaFooterSection onOpenDemo={() => setIsDemoModalOpen(true)} />

      {/* Interactive Demo Walkthrough Modal */}
      <DemoModal
        isOpen={isDemoModalOpen}
        onClose={() => setIsDemoModalOpen(false)}
      />
    </div>
  );
}
