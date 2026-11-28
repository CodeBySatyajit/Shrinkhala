import React, { useEffect, useState, useRef } from 'react';
import { AlertTriangle, X, Cpu, Info, CheckCircle, Volume2 } from 'lucide-react';

export const InvalidMoveModal = ({ popup, onClose }) => {
  const [timeLeft, setTimeLeft] = useState(4000);
  const [isPaused, setIsPaused] = useState(false);
  const totalDuration = 4000;
  const timerRef = useRef(null);

  // Play audio alert tone on appearance
  useEffect(() => {
    if (!popup) return;

    setTimeLeft(totalDuration);

    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        // Two-tone warning chirp (880Hz -> 587Hz)
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(587.33, ctx.currentTime + 0.12);

        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch (e) {
      // Audio playback might be restricted by browser policy; fail gracefully
    }
  }, [popup?.id]);

  // Auto-dismiss countdown timer
  useEffect(() => {
    if (!popup || isPaused) return;

    const interval = 50; // update every 50ms
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= interval) {
          clearInterval(timerRef.current);
          onClose();
          return 0;
        }
        return prev - interval;
      });
    }, interval);

    return () => clearInterval(timerRef.current);
  }, [popup, isPaused, onClose]);

  if (!popup) return null;

  const rawTitle = popup.title || 'INVALID MOVE';
  const rawMsg = popup.message || 'Action not permitted';

  // Format exactly for 16-character 2-line LCD
  const line0 = (popup.line0 || rawTitle).toUpperCase().padEnd(16).substring(0, 16);
  const line1 = (popup.line1 || rawMsg).padEnd(16).substring(0, 16);

  // Friendly human explanation based on the message
  const getExplanation = (msg) => {
    const lower = msg.toLowerCase();
    if (lower.includes('take slot')) {
      return {
        rule: 'Sequential Removal (LIFO / FIFO)',
        solution: 'Only remove the block at the indicated slot (TOP of Stack or FRONT of Queue). Do not remove blocks from the middle of the track.'
      };
    }
    if (lower.includes('use slot')) {
      return {
        rule: 'Sequential Placement',
        solution: 'Place the new block into the next consecutive empty slot. Leaving blank gaps between blocks is not permitted in Stack or Queue.'
      };
    }
    if (lower.includes('wrong block')) {
      return {
        rule: 'Block Identity Mismatch',
        solution: 'A different RFID block was placed where an original block was missing. Put back the original block that belongs to this slot.'
      };
    }
    if (lower.includes('wrong slot')) {
      return {
        rule: 'Duplicate Placement',
        solution: 'This block is already placed in another active slot on the track. Use a different block or remove it first.'
      };
    }
    if (lower.includes('track full')) {
      return {
        rule: 'Maximum Capacity (5 Slots)',
        solution: 'The hardware track is completely full (5/5 slots occupied). You must POP or DEQUEUE an element before adding more.'
      };
    }
    if (lower.includes('fix error')) {
      return {
        rule: 'Pending Error Lock',
        solution: 'Clear the pending error on the hardware track (remove the stray block or restore the missing block) before making new moves.'
      };
    }
    if (lower.includes('empty') || lower.includes('underflow')) {
      return {
        rule: 'Data Structure Underflow',
        solution: 'Cannot perform POP or DEQUEUE because the structure currently contains 0 elements.'
      };
    }
    if (lower.includes('not found')) {
      return {
        rule: 'Node Not Found',
        solution: 'The specified node value does not exist in the Linked List chain.'
      };
    }
    return {
      rule: 'Hardware Move Constraint',
      solution: 'Follow the instruction displayed on the ESP32 hardware LCD screen to correct the physical track state.'
    };
  };

  const explanation = getExplanation(rawMsg);
  const progressPercent = Math.max(0, Math.min(100, (timeLeft / totalDuration) * 100));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative w-full max-w-lg bg-slate-900 border-2 border-rose-500/60 rounded-3xl shadow-2xl shadow-rose-500/20 overflow-hidden flex flex-col transform transition-all duration-200"
      >
        {/* Top Alert Header Banner */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-rose-950/80 via-slate-950/90 to-rose-950/80 border-b border-rose-500/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 animate-pulse">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-white tracking-wide">
                  INVALID MOVE
                </h2>
                <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                  LCD Warning
                </span>
              </div>
              <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                <Cpu className="w-3.5 h-3.5 text-sky-400" />
                <span>Source: {popup.source || 'ESP32 Hardware'}</span>
                <span>•</span>
                <span className="font-mono text-slate-500">{popup.timestamp}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition"
            title="Dismiss alert"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 flex flex-col gap-5">
          {/* Authentic 16x2 Character LCD Screen Simulation */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              <span>ESP32 Hardware 16x2 LCD Output</span>
              <span className="text-emerald-400 font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                I2C: 0x27 (Online)
              </span>
            </div>

            {/* LCD Bezel Frame */}
            <div className="relative rounded-2xl bg-[#0f172a] border-4 border-[#1e293b] p-4 shadow-inner">
              {/* Corner Screw Rivets */}
              <div className="absolute top-2 left-2 w-2 h-2 rounded-full bg-slate-600/60 border border-slate-500/40"></div>
              <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-slate-600/60 border border-slate-500/40"></div>
              <div className="absolute bottom-2 left-2 w-2 h-2 rounded-full bg-slate-600/60 border border-slate-500/40"></div>
              <div className="absolute bottom-2 right-2 w-2 h-2 rounded-full bg-slate-600/60 border border-slate-500/40"></div>

              {/* Glowing Green LCD Screen */}
              <div className="rounded-xl bg-[#062413] border-2 border-[#0e4425] p-4 font-mono shadow-[inset_0_0_20px_rgba(34,197,94,0.2)] relative overflow-hidden select-none">
                {/* Subtle glass glare / scanlines */}
                <div className="absolute inset-0 bg-gradient-to-b from-white/[0.04] to-transparent pointer-events-none"></div>

                {/* Row 0 */}
                <div className="flex items-center justify-between tracking-[0.25em] text-emerald-400 font-bold text-base sm:text-lg drop-shadow-[0_0_8px_rgba(74,222,128,0.7)] font-mono whitespace-pre">
                  {line0}
                </div>

                {/* Row 1 */}
                <div className="flex items-center justify-between tracking-[0.25em] text-emerald-300 font-bold text-base sm:text-lg drop-shadow-[0_0_8px_rgba(74,222,128,0.7)] font-mono mt-2 whitespace-pre">
                  {line1}
                </div>
              </div>
            </div>
          </div>

          {/* Explanation & How to Resolve Card */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 flex flex-col gap-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-400 uppercase tracking-wider">
              <Info className="w-4 h-4 text-rose-400" />
              <span>Rule: {explanation.rule}</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed font-sans">
              <strong className="text-white">How to fix on track: </strong>
              {explanation.solution}
            </p>
          </div>
        </div>

        {/* Modal Footer with Timer Progress */}
        <div className="px-6 py-3.5 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between gap-4">
          <div className="flex-1 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>{isPaused ? 'Auto-dismiss paused' : 'Auto-closing...'}</span>
              <span>{(timeLeft / 1000).toFixed(1)}s</span>
            </div>
            {/* Countdown bar */}
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-all duration-75 ease-linear rounded-full"
                style={{ width: `${progressPercent}%` }}
              ></div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition border border-slate-700 cursor-pointer"
          >
            Got it (Dismiss)
          </button>
        </div>
      </div>
    </div>
  );
};
