import { useEffect, useState } from "react";

interface FingerHandProps {
  number: number; // 0-10
  hand?: "left" | "right";
  size?: "xs" | "sm" | "md" | "lg";
  showLabel?: boolean;
  animated?: boolean;
  className?: string;
}

// Finger patterns for numbers 0-10 (right hand: thumb=0, index=1, middle=2, ring=3, pinky=4)
// true = finger up
const FINGER_PATTERNS: Record<number, boolean[]> = {
  0:  [false, false, false, false, false],
  1:  [false, true,  false, false, false],
  2:  [false, true,  true,  false, false],
  3:  [false, true,  true,  true,  false],
  4:  [false, true,  true,  true,  true ],
  5:  [true,  true,  true,  true,  true ],
  6:  [true,  true,  false, false, false],
  7:  [true,  true,  true,  false, false],
  8:  [true,  true,  true,  true,  false],
  9:  [true,  true,  true,  true,  true ],
  10: [false, false, false, false, false], // fist / both hands
};

const SIZES = {
  xs: { finger: "w-3 h-7", palm: "w-16 h-7", gap: "gap-0.5", text: "text-xs" },
  sm: { finger: "w-4 h-9", palm: "w-20 h-8", gap: "gap-1", text: "text-sm" },
  md: { finger: "w-6 h-12", palm: "w-28 h-10", gap: "gap-1.5", text: "text-base" },
  lg: { finger: "w-8 h-16", palm: "w-36 h-12", gap: "gap-2", text: "text-lg" },
};

export default function FingerHand({ number, hand = "right", size = "md", showLabel = true, animated = false, className = "" }: FingerHandProps) {
  const [visible, setVisible] = useState(!animated);
  const sz = SIZES[size];
  const pattern = FINGER_PATTERNS[Math.min(10, Math.max(0, number))] || FINGER_PATTERNS[0];
  // For left hand, reverse the pattern
  const fingers = hand === "left" ? [...pattern].reverse() : pattern;

  useEffect(() => {
    if (animated) {
      setVisible(false);
      const t = setTimeout(() => setVisible(true), 100);
      return () => clearTimeout(t);
    }
  }, [number, animated]);

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div className={`flex flex-col items-center ${visible ? "opacity-100" : "opacity-0"} transition-opacity duration-300`}>
        {/* Fingers */}
        <div className={`flex ${sz.gap} mb-1`}>
          {fingers.map((up, i) => (
            <div
              key={i}
              className={`finger ${sz.finger} ${up ? "up" : "down"} ${animated && up ? "animate-bounce-in" : ""}`}
              style={{ animationDelay: animated ? `${i * 60}ms` : "0ms" }}
            />
          ))}
        </div>
        {/* Palm */}
        <div className={`${sz.palm} rounded-b-2xl rounded-t-sm`} style={{
          background: "linear-gradient(135deg, #fde68a, #fbbf24)",
          boxShadow: "0 4px 12px rgba(251, 191, 36, 0.3)"
        }} />
      </div>
      {showLabel && (
        <div className={`font-game ${sz.text} text-indigo-700 mt-2 font-bold`}>{number}</div>
      )}
    </div>
  );
}

// ─── DUAL HAND for multiplication ──────────────────────────────────
interface DualHandProps {
  leftNumber: number;  // 6-10
  rightNumber: number; // 6-10
  size?: "sm" | "md" | "lg";
  showCalculation?: boolean;
}

export function DualHand({ leftNumber, rightNumber, size = "md", showCalculation = false }: DualHandProps) {
  // MSTech Masagi method: for 6-9 × 6-9
  // Left hand: raise (leftNumber - 5) fingers
  // Right hand: raise (rightNumber - 5) fingers
  const leftUp = Math.max(0, leftNumber - 5);
  const rightUp = Math.max(0, rightNumber - 5);
  const leftDown = 5 - leftUp;
  const rightDown = 5 - rightUp;

  // Calculation: (leftUp + rightUp) × 10 + (leftDown × rightDown)
  const tens = (leftUp + rightUp) * 10;
  const ones = leftDown * rightDown;
  const result = tens + ones;

  const sz = SIZES[size];

  const renderHand = (upCount: number, isLeft: boolean) => {
    const fingers = Array.from({ length: 5 }, (_, i) => {
      if (isLeft) return i < upCount; // left: up fingers from left
      else return i >= (5 - upCount); // right: up fingers from right
    });

    return (
      <div className="flex flex-col items-center">
        <div className={`flex ${sz.gap} mb-1`}>
          {fingers.map((up, i) => (
            <div key={i} className={`finger ${sz.finger} ${up ? "up" : "down"}`} />
          ))}
        </div>
        <div className={`${sz.palm} rounded-b-2xl rounded-t-sm`} style={{
          background: "linear-gradient(135deg, #fde68a, #fbbf24)",
          boxShadow: "0 4px 12px rgba(251, 191, 36, 0.3)"
        }} />
      </div>
    );
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-end gap-6">
        <div className="flex flex-col items-center gap-1">
          {renderHand(leftUp, true)}
          <span className="text-xs font-body text-gray-500">{leftNumber} (kiri)</span>
        </div>
        <div className="font-game text-2xl text-indigo-600 pb-4">×</div>
        <div className="flex flex-col items-center gap-1">
          {renderHand(rightUp, false)}
          <span className="text-xs font-body text-gray-500">{rightNumber} (kanan)</span>
        </div>
      </div>
      {showCalculation && (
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
