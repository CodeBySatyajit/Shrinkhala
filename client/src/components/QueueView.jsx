import React from 'react';
import { ArrowLeftRight, ArrowLeft, ArrowRight, AlertCircle } from 'lucide-react';
import { Node3D, PointerArrow3D, themes, CAMERA_PRESETS } from './Node3D';

export const QueueView = ({
  items,
  activeHighlightId,
  onUpdateNodeData,
  camera = CAMERA_PRESETS.iso
}) => (
  <div className="w-full flex flex-col items-center justify-center p-6 min-h-[430px]">
    {/* Title pill */}
    <div className="flex items-center gap-2 mb-6 text-xs font-semibold uppercase tracking-wider text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-3.5 py-1.5 rounded-full shadow-sm">
      <ArrowLeftRight className="w-4 h-4 text-emerald-400" />
      <span>FIFO — 3D Horizontal Queue</span>
      <span className="text-slate-400 ml-1">({items.length} blocks)</span>
    </div>

    {items.length === 0 ? (
      <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700/60 rounded-2xl w-full max-w-lg h-56 p-6 text-center text-slate-500 bg-slate-900/30">
        <AlertCircle className="w-10 h-10 mb-2 text-slate-600 animate-pulse" />
        <p className="font-semibold text-slate-400 text-sm">Queue is Empty</p>
        <p className="text-xs text-slate-500 mt-1">
          Send a <code className="text-emerald-400">{'{"type":"enqueue","id":"B1"}'}</code> event.
        </p>
      </div>
    ) : (
      <div className="w-full flex flex-col items-center max-w-6xl">
        {/* FRONT / REAR Header Markers */}
        <div className="w-full flex items-center justify-between px-4 sm:px-8 mb-3 text-xs font-mono font-bold tracking-wider">
          <div className="flex items-center gap-2 text-rose-300 bg-rose-500/15 border border-rose-500/35 px-3 py-1.5 rounded-xl shadow-sm">
            <ArrowLeft className="w-4 h-4" />
            <span>FRONT (Dequeue)</span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-slate-400 text-[11px] uppercase tracking-widest">
            FIFO Channel ───►
          </div>

          <div className="flex items-center gap-2 text-emerald-300 bg-emerald-500/15 border border-emerald-500/35 px-3 py-1.5 rounded-xl shadow-sm">
            <span>REAR (Enqueue)</span>
            <ArrowRight className="w-4 h-4" />
          </div>
        </div>

        {/* 3D Queue Conveyor Channel */}
        <div className="relative w-full overflow-x-auto px-6 py-4 rounded-2xl border border-slate-800 bg-slate-950/50 shadow-inner">
          {/* Top & Bottom Glowing Channel Rails */}
          <div
            className="pointer-events-none absolute left-4 right-4 top-2 h-0.5 rounded-full"
            style={{ background: 'linear-gradient(90deg, rgba(244,63,94,0.5), rgba(148,163,184,0.2), rgba(16,185,129,0.5))' }}
          />
          <div
            className="pointer-events-none absolute left-4 right-4 bottom-2 h-0.5 rounded-full"
            style={{ background: 'linear-gradient(90deg, rgba(244,63,94,0.5), rgba(148,163,184,0.2), rgba(16,185,129,0.5))' }}
          />

          <div className="flex items-center justify-start sm:justify-center min-h-[168px] py-2">
            {items.map((item, idx) => {
              const isFront = idx === 0;
              const isRear  = idx === items.length - 1;
              const theme   = isFront ? themes.queueFront : isRear ? themes.queueRear : themes.queueMid;
              const badge   = isFront ? 'FRONT [0]' : isRear ? `REAR [${idx}]` : `[${idx}]`;
              const side    = isFront ? 'FRONT' : isRear ? 'REAR' : `IDX ${idx}`;

              return (
                <React.Fragment key={item.uid || item.id}>
                  <Node3D
                    tagId={item.id}
                    data={item.data}
                    onSave={onUpdateNodeData}
                    variant="queue"
                    theme={theme}
                    badge={badge}
                    sideBadge={side}
                    camera={camera}
                    isEntering={item.isEntering}
                    isExiting={item.isExiting}
                    isHighlighted={activeHighlightId === item.id}
                    zIndex={items.length - idx}
                  />
                  {idx < items.length - 1 && <PointerArrow3D variant="queue" />}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Guide Footer */}
        <div className="w-full flex justify-between px-6 mt-2.5 text-[10px] font-mono text-slate-500 uppercase tracking-wider">
          <span>◄ DEQUEUE EXIT</span>
          <span>ENQUEUE ENTRY ►</span>
        </div>
      </div>
    )}
  </div>
);
