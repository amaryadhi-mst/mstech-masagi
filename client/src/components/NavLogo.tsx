// Shared navbar logo component using the official MSTech Masagi logo
const LOGO_URL = "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/MSTech_Masagi_Logo_tanpakotak_794a8ad9.png";

interface NavLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  className?: string;
}

export default function NavLogo({ size = "md", showText = true, className = "" }: NavLogoProps) {
  const heights = { sm: "h-8", md: "h-10", lg: "h-14" };
  const textSizes = { sm: "text-base", md: "text-xl", lg: "text-2xl" };
  const subSizes = { sm: "text-[10px]", md: "text-xs", lg: "text-sm" };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <img
        src={LOGO_URL}
        alt="MSTech Masagi"
        className={`${heights[size]} w-auto object-contain`}
      />
      {showText && (
        <div>
          <span className={`font-bold ${textSizes[size]} text-indigo-700 leading-tight block`}>
            Jari Aljabar
          </span>
          <span className={`${subSizes[size]} text-gray-500 block -mt-0.5`}>
            MSTech Masagi
          </span>
        </div>
      )}
    </div>
  );
}
