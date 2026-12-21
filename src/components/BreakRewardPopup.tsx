import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Headphones, Music, Sparkles, X, ArrowRight, Clock } from 'lucide-react';

interface BreakRewardPopupProps {
  isOpen: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}

const MASCOT_IMAGE = '/assets/aistudio/1001018692-Picsart-AiImageEnhancer_e0b5f8b7.jpg';

export const BreakRewardPopup: React.FC<BreakRewardPopupProps> = ({
  isOpen,
  onAccept,
  onDismiss,
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 14 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 14 }}
            transition={{ type: 'spring', duration: 0.45, bounce: 0.25 }}
            className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden relative"
          >
            {/* Top decorative gradient bar */}
            <div className="h-2 bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-500" />

            <button
              type="button"
              onClick={onDismiss}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
              aria-label="Dismiss break popup"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-6 sm:p-7 text-center">
              {/* Mascot & Music Badge */}
              <div className="relative inline-block mx-auto mb-4">
                <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-emerald-500 shadow-md mx-auto bg-emerald-50">
                  <img
                    src={MASCOT_IMAGE}
                    alt="Ollie the scholar owl"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="absolute -bottom-2 -right-2 bg-slate-900 text-emerald-400 p-2 rounded-xl shadow border border-slate-700 flex items-center justify-center">
                  <Headphones className="w-4 h-4 animate-pulse" />
                </div>
                <div className="absolute -top-2 -left-2 bg-emerald-600 text-white p-1.5 rounded-lg shadow flex items-center justify-center">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
              </div>

              {/* Milestone Tag */}
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-mono font-semibold mb-3">
                <Music className="w-3.5 h-3.5" />
                <span>+500 XP STUDY MILESTONE REACHED</span>
              </div>

              {/* Main Headline exact to user prompt */}
              <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                Want a Break? Listen to songs.
              </h2>

              <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                You just conquered serious elevation! Reset your mental fatigue and lock in memory with our real-time generative study audio on <span className="font-semibold text-slate-900">Lyra Realtime</span>.
              </p>

              {/* Feature Chips */}
              <div className="mt-5 grid grid-cols-2 gap-2 text-left">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-xs font-medium text-slate-700">Lofi &amp; Ambient Tracks</span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="text-xs font-medium text-slate-700">Smart Break Timer</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-6 flex flex-col sm:flex-row items-center gap-2.5">
                <button
                  type="button"
                  onClick={onAccept}
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors shadow-sm cursor-pointer"
                >
                  <span>OK, Listen Now</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="w-full sm:w-auto px-4 py-3 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Not Now
                </button>
              </div>

              <p className="text-[11px] text-slate-400 mt-3">
                Select &ldquo;Not Now&rdquo; to redeem this break anytime from your Library Home card.
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
