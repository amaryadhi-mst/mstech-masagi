// Shared navbar logo component using the official MSTech Masagi logo
const LOGO_URL = "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/MSTech_Masagi_Logo_tanpakotak_794a8ad9.png";

interface NavLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  className?: string;
}

export default function NavLogo({ size = "md", showText = true, className = "" }: NavLogoProps) {
  const heights = { sm: "h-8", md: "h-10", lg: "h-14" };
  const textSizes = { sm: "text-sm", md: "text-base", lg: "text-xl" };
  const subSizes = { sm: "text-[9px]", md: "text-[10px]", lg: "text-xs" };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <img
        src={LOGO_URL}
        alt="MSTech Masagi"
        className={`${heights[size]} w-auto object-contain`}
      />
      {showText && (
        <div className="flex flex-col leading-tight">
          <span className={`font-bold ${textSizes[size]} text-indigo-700`}>
            MSTech Masagi
          </span>
          <span className={`${subSizes[size]} text-gray-500`}>
            PT. Menara Sains dan Teknologi
          </span>
        </div>
      )}
    </div>
  );
}
