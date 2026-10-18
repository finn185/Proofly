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
        src="/logo.png"
        alt="Proofly"
        className={`${heightMap[size]} w-auto object-contain select-none ${className}`}
      />
    );
  }

  // Icon only badge using /logo-icon.png
  const sizeMap = {
    sm: { icon: 28, radius: "rounded-lg" },
    md: { icon: 36, radius: "rounded-xl" },
    lg: { icon: 44, radius: "rounded-2xl" },
  };
  const { icon, radius } = sizeMap[size];

  return (
    <img
      src="/logo-icon.png"
      alt="Proofly"
      style={{ width: icon, height: icon }}
      className={`object-contain select-none shadow-sm ${radius} flex-shrink-0 ${className}`}
      title="Proofly"
    />
  );
}
