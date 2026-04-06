import { useEffect, useState } from "react";

// CDN URLs for cartoon finger images - RIGHT hand (satuan, 0-10)
const FINGER_IMAGES: Record<number, string> = {
  0:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka10jarialjabarkartun_b06e135b.png", // kepalan = 0 fingers
  1:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka1jarialjabarkartun_ee499597.png",
  2:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka2jarialjabarkartun_140d0d70.png",
  3:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka3jarialjabarkartun_bcdacd9e.png",
  4:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka4jarialjabarkartun_6ce927ae.png",
  5:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka5jarialjabarkartun_9a86b2d5.png",
  6:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka6jarialjabarkartun_8b5e1d0c.png",
  7:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka7jarialjabarkartun_55c2379a.png",
  8:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka8jarialjabarkartun_0e7a4dea.png",
  9:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka9jarialjabarkartun_2d18ca66.png",
  10: "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka10jarialjabarkartun_b06e135b.png",
};

// CDN URLs for LEFT hand (puluhan) images — dedicated left-hand cartoon images
// Key = digit puluhan (1-9) or tens value (10-90) mapped to the correct left-hand image
// The uploaded images represent: 10=1 jari kiri, 20=2 jari kiri, ..., 100=kepalan kiri
const LEFT_FINGER_IMAGES: Record<number, string> = {
  0:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_100_d19e39ab.png", // kepalan = 0 puluhan
  1:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_10_ce7669cf.png",  // 1 jari kiri = 10
  2:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_20_fc394dd3.png",  // 2 jari kiri = 20
  3:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_30_8e0c0ad3.png",  // 3 jari kiri = 30
  4:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_40_df270d11.png",  // 4 jari kiri = 40
  5:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_50_42176b6c.png",  // 5 jari kiri = 50
  6:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_60_c0ca5c03.png",  // 6 jari kiri = 60
  7:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_70_e76f0f92.png",  // 7 jari kiri = 70
  8:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_80_eed7129c.png",  // 8 jari kiri = 80
  9:  "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_90_2cf8ab5c.png",  // 9 jari kiri = 90
  10: "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/puluhan_100_d19e39ab.png", // 10 jari kiri = 100
};

// Fist image (0 fingers = closed hand)
const FIST_IMAGE = "https://d2xsxph8kpxj0f.cloudfront.net/310419663031207655/joDZadEKJgnUZfFizasuiE/Lambangangka10jarialjabarkartun_b06e135b.png";

const SIZE_MAP = {
  xs: "w-12 h-12",
  sm: "w-16 h-16",
  md: "w-24 h-24",
  lg: "w-32 h-32",
};

const TEXT_SIZE = {
  xs: "text-xs",
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg",
};

interface FingerHandProps {
  number: number; // 0-10
  /** "right" = satuan (jari kanan, gambar tangan kanan)
   *  "left"  = puluhan (jari kiri, gambar tangan kiri khusus) */
  hand?: "left" | "right";
  size?: "xs" | "sm" | "md" | "lg";
  showLabel?: boolean;
  animated?: boolean;
  className?: string;
}

export default function FingerHand({
  number,
  hand = "right",
  size = "md",
  showLabel = true,
  animated = false,
  className = "",
}: FingerHandProps) {
  const [visible, setVisible] = useState(!animated);
  const n = Math.min(10, Math.max(0, number));

  // Use dedicated left-hand images for puluhan, right-hand images for satuan
  const imgSrc = hand === "left"
    ? (LEFT_FINGER_IMAGES[n] || LEFT_FINGER_IMAGES[0])
    : (n === 0 ? FIST_IMAGE : (FINGER_IMAGES[n] || FIST_IMAGE));

  useEffect(() => {
    if (animated) {
      setVisible(false);
      const t = setTimeout(() => setVisible(true), 100);
      return () => clearTimeout(t);
    }
  }, [number, animated]);

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div
        className={`${SIZE_MAP[size]} transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0"}`}
      >
        <img
          src={imgSrc}
          alt={`Jari ${hand === "left" ? "kiri" : "kanan"} angka ${n}`}
          className="w-full h-full object-contain drop-shadow-md"
          draggable={false}
        />
      </div>
      {showLabel && (
        <div className={`font-game ${TEXT_SIZE[size]} text-indigo-700 mt-1 font-bold`}>
          {n}
        </div>
      )}
    </div>
  );
}

// ─── DUAL HAND for two-digit numbers & multiplication ──────────────
interface DualHandProps {
  /** leftNumber: puluhan (0-9) — displayed on LEFT side, uses left-hand images */
  leftNumber: number;
  /** rightNumber: satuan (0-9) — displayed on RIGHT side, uses right-hand images */
  rightNumber: number;
  size?: "xs" | "sm" | "md" | "lg";
  showCalculation?: boolean;
  /** When true, shows the full two-digit number display (e.g. 23 = 2 puluhan + 3 satuan) */
  showTwoDigit?: boolean;
}

export function DualHand({
  leftNumber,
  rightNumber,
  size = "md",
  showCalculation = false,
  showTwoDigit = false,
}: DualHandProps) {
  // MSTech Masagi multiplication method: for 6-9 × 6-9
  const leftUp = Math.max(0, leftNumber - 5);
  const rightUp = Math.max(0, rightNumber - 5);
  const leftDown = 5 - leftUp;
  const rightDown = 5 - rightUp;
  const tens = (leftUp + rightUp) * 10;
  const ones = leftDown * rightDown;
  const result = tens + ones;

  // For two-digit display mode: leftNumber = puluhan digit, rightNumber = satuan digit
  const twoDigitValue = leftNumber * 10 + rightNumber;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-end gap-8">
        {/* LEFT hand = puluhan (dedicated left-hand image) */}
        <div className="flex flex-col items-center gap-1">
          <FingerHand
            number={leftNumber}
            hand="left"
            size={size}
            showLabel={false}
            animated
          />
          <span className="text-xs font-body text-purple-600 font-semibold">
            {showTwoDigit ? `${leftNumber} puluhan` : `${leftNumber} (kiri)`}
          </span>
        </div>

        {/* Operator */}
        <div className="font-game text-2xl text-indigo-600 pb-6">
          {showTwoDigit ? "+" : "×"}
        </div>

        {/* RIGHT hand = satuan (normal) */}
        <div className="flex flex-col items-center gap-1">
          <FingerHand
            number={rightNumber}
            hand="right"
            size={size}
            showLabel={false}
            animated
          />
          <span className="text-xs font-body text-indigo-600 font-semibold">
            {showTwoDigit ? `${rightNumber} satuan` : `${rightNumber} (kanan)`}
          </span>
        </div>
      </div>

      {showTwoDigit && (
        <div className="bg-indigo-50 rounded-2xl p-3 text-center w-full">
          <div className="font-game text-2xl text-indigo-800 font-bold">
            = {twoDigitValue}
          </div>
        </div>
      )}

      {showCalculation && !showTwoDigit && (
        <div className="bg-indigo-50 rounded-2xl p-3 text-center w-full">
          <div className="font-game text-sm text-indigo-700 mb-1">
            Jari naik: ({leftUp} + {rightUp}) × 10 = {tens}
          </div>
          <div className="font-game text-sm text-indigo-700 mb-1">
            Jari turun: {leftDown} × {rightDown} = {ones}
          </div>
          <div className="font-game text-xl text-indigo-800 font-bold">
            {leftNumber} × {rightNumber} = {tens} + {ones} = {result}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── SINGLE NUMBER DISPLAY (auto-split into puluhan + satuan) ──────
interface NumberDisplayProps {
  number: number; // 0-99
  size?: "xs" | "sm" | "md" | "lg";
  showLabel?: boolean;
}

export function NumberDisplay({ number, size = "md", showLabel = true }: NumberDisplayProps) {
  const n = Math.min(99, Math.max(0, number));
  const puluhan = Math.floor(n / 10);
  const satuan = n % 10;

  if (n <= 10) {
    // Single hand (right hand = satuan)
    return (
      <div className="flex flex-col items-center">
        <FingerHand number={n} hand="right" size={size} showLabel={showLabel} animated />
        {showLabel && n > 0 && (
          <div className="text-xs font-body text-gray-500 mt-1">Tangan kanan</div>
        )}
      </div>
    );
  }

  // Two-digit: left hand (puluhan, dedicated left images) + right hand (satuan)
  return (
    <DualHand
      leftNumber={puluhan}
      rightNumber={satuan}
      size={size}
      showTwoDigit={showLabel}
    />
  );
}
