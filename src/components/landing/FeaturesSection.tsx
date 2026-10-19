import { Globe, MousePointer2, Bug, Layers, Users, Type } from "lucide-react";

const features = [
  {
    id: "live-review",
    title: "Live website review",
    description: "Review any website with your team or clients, no setup required.",
    icon: Globe,
    iconStyle: "bg-[#E4EFFF] text-[#0866F5]",
  },
  {
    id: "feedback-pins",
    title: "Visual feedback pins",
    description: "Click anywhere to add comments and suggestions with precision.",
    icon: MousePointer2,
    iconStyle: "bg-[#FCE7FC] text-[#DF29DF]",
  },
  {
    id: "bug-reporting",
    title: "Bug reporting with context",
    description: "Capture technical details like console logs, data, device and more.",
    icon: Bug,
    iconStyle: "bg-[#E4EFFF] text-[#0866F5]",
  },
  {
    id: "version-compare",
    title: "Version comparison",
    description: "Compare versions side by side and track changes visually.",
    icon: Layers,
    iconStyle: "bg-[#ECE7FF] text-[#7047FF]",
  },
  {
    id: "team-collab",
    title: "Team collaboration",
    description: "Assign, mention, resolve and keep feedback organized.",
    icon: Users,
    iconStyle: "bg-[#DFF8F8] text-[#10B6C1]",
  },
  {
    id: "live-copy-editing",
    title: "Live copy editing",
    description: "Propose text and copy changes directly on the page before code is written.",
    icon: Type,
    iconStyle: "bg-[#FFF4E5] text-[#D97706]",
  },
];

export default function FeaturesSection() {
  return (
    <section
      id="features"
      className="landing-section landing-features"
    >
      <div className="landing-container">
        <div className="section-heading section-heading-centered">
          <p className="section-eyebrow">Features</p><h2 className="section-title">Everything you need for a clear website review.</h2>
          <p className="section-description">Collect precise feedback, collaborate on changes, and keep the whole review organized.</p>
        </div>

        <div className="features-grid mx-auto grid max-w-[1040px] grid-cols-1 gap-x-4 gap-y-3 font-[Inter,sans-serif] sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;

            return (
              <article
                key={feature.id}
                className="flex items-start gap-5 rounded-xl border border-[#E9EDF5] bg-white/90 p-4 shadow-[0_2px_8px_rgba(25,42,80,0.05)]"
              >
                <div
                  className={`flex size-14 shrink-0 items-center justify-center rounded-full ${feature.iconStyle}`}
                >
                  <Icon size={28} strokeWidth={2.3} aria-hidden="true" />
                </div>
                <div className="min-w-0 py-0.5">
                  <h3 className="text-sm font-bold leading-5 tracking-[-0.02em] text-[#17213B]">
                    {feature.title}
                  </h3>
                  <p className="mt-1 text-[13px] leading-5 text-[#68738A]">
                    {feature.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
