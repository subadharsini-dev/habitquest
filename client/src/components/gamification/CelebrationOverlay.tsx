import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Trophy, X } from "lucide-react";
import { ConfettiIllustration } from "../illustrations/HabitIllustrations";
import { Button } from "../ui/Primitives";

export interface CelebrationData {
  title: string;
  subtitle: string;
  xp?: number;
  coins?: number;
  badges?: Array<{ code: string; title: string }>;
}

export function CelebrationOverlay({
  data,
  onClose,
}: {
  data: CelebrationData | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {data && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <motion.div
            initial={{ scale: 0.9, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 16 }}
            className="hq-card max-w-md w-full p-6 text-center relative overflow-hidden"
          >
            <button
              onClick={onClose}
              aria-label="Close celebration"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[var(--hq-muted)] hover:bg-[var(--hq-secondary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex justify-center mb-3">
              <ConfettiIllustration className="w-20 h-20" />
            </div>
            <h3 className="text-xl font-extrabold text-[var(--hq-text)]">{data.title}</h3>
            <p className="text-sm text-[var(--hq-muted)] mt-1.5">{data.subtitle}</p>

            {(data.xp || data.coins) && (
              <div className="flex items-center justify-center gap-3 mt-4">
                {data.xp ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--hq-secondary)] text-[var(--hq-primary)] text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5" /> +{data.xp} XP
                  </span>
                ) : null}
                {data.coins ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F2A65A]/20 text-[#C47425] dark:text-[#F6BA7E] text-xs font-bold">
                    +{data.coins} Coins
                  </span>
                ) : null}
              </div>
            )}

            {data.badges && data.badges.length > 0 && (
              <div className="mt-4 space-y-2">
                {data.badges.map((b) => (
                  <div
                    key={b.code}
                    className="flex items-center justify-center gap-2 rounded-xl bg-[#65B98A]/15 px-3 py-2 text-xs font-bold text-[#3B9463] dark:text-[#7CD3A2]"
                  >
                    <Trophy className="w-4 h-4" /> Badge Unlocked: {b.title}
                  </div>
                ))}
              </div>
            )}

            <Button className="mt-5 w-full" onClick={onClose}>
              Awesome, keep going!
            </Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
