interface ProoflyLogoProps {
  size?: "sm" | "md" | "lg";
  variant?: "full" | "icon";
  className?: string;
}

export default function ProoflyLogo({
  size = "md",
  variant = "full",
  className = "",
}: ProoflyLogoProps) {
  const heightMap = {
    sm: "h-6",
    md: "h-8",
    lg: "h-10",
  };

  if (variant === "full") {
    return (
      <img
        src="/assets/proofly/proofly-logo-blue.png"
        alt="Proofly"
        className={`${heightMap[size]} w-auto object-contain select-none ${className}`}
      />
    );
  }

  // Icon only badge
  const sizeMap = {
    sm: { icon: 28, radius: "rounded-lg" },
    md: { icon: 36, radius: "rounded-xl" },
    lg: { icon: 44, radius: "rounded-2xl" },
  };
  const { icon, radius } = sizeMap[size];

  return (
    <div
      style={{ width: icon, height: icon }}
      className={`relative flex items-center justify-center ${radius} shadow-sm overflow-hidden flex-shrink-0 select-none ${className}`}
      title="Proofly"
    >
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(135deg, #087BFF 0%, #0055F4 100%)",
        }}
      />
      <div
        className="absolute -top-1 -right-1 w-2/3 h-2/3 rounded-full opacity-70 blur-[3px]"
        style={{ background: "#00B8FF" }}
      />
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 w-3/5 h-3/5 text-white"
      >
        <path
          d="M5 4.5H13C16.0376 4.5 18.5 6.96243 18.5 10C18.5 13.0376 16.0376 15.5 13 15.5H8.5V19.5"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="13" cy="10" r="2" fill="#EAF4FF" />
      </svg>
    </div>
  );
}
