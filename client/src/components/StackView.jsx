import React from 'react';
import { Layers, ArrowDown, AlertCircle } from 'lucide-react';
import { Node3D, themes, CAMERA_PRESETS } from './Node3D';

export const StackView = ({
  items,
  activeHighlightId,
  onUpdateNodeData,
  camera = CAMERA_PRESETS.iso
}) => {
  const displayItems = [...items]
    .map((it, originalIdx) => ({
      ...it,
      index: originalIdx,
      isTop: originalIdx === items.length - 1
    }))
    .reverse();

  return (
    <div className="w-full flex flex-col items-center justify-center p-6 min-h-[430px]">
      {/* Title pill */}
      <div className="flex items-center gap-2 mb-5 text-xs font-semibold uppercase tracking-wider text-sky-400 bg-sky-950/60 border border-sky-800/60 px-3.5 py-1.5 rounded-full shadow-sm">
        <Layers className="w-4 h-4 text-sky-400" />
        <span>LIFO — 3D Vertical Stack</span>
        <span className="text-slate-400 ml-1">({items.length} blocks)</span>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700/60 rounded-2xl w-full max-w-sm h-64 p-6 text-center text-slate-500 bg-slate-900/30">
          <AlertCircle className="w-10 h-10 mb-2 text-slate-600 animate-pulse" />
          <p className="font-semibold text-slate-400 text-sm">Stack is Empty</p>
          <p className="text-xs text-slate-500 mt-1">
            Send a <code className="text-sky-400">{'{"type":"push","id":"A1"}'}</code> event.
          </p>
        </div>
      ) : (
        <div className="w-full max-w-md flex flex-col items-center">
          {/* TOP Pointer Indicator */}
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300 uppercase tracking-widest bg-amber-500/15 border border-amber-400/40 px-3.5 py-1 rounded-full mb-2 shadow-lg shadow-amber-500/10">
            <ArrowDown className="w-3.5 h-3.5 animate-bounce" />
            <span>TOP OF STACK (Push / Pop)</span>
          </div>

          {/* 3D Stack Column Container */}
          <div className="relative flex flex-col items-center px-8 pt-2 pb-1">
            {/* Subtle glowing guide rails on left & right */}
            <div
              className="pointer-events-none absolute left-2 top-3 bottom-4 w-1 rounded-full"
              style={{
                background: 'linear-gradient(180deg, rgba(56,189,248,0.05), rgba(56,189,248,0.4), rgba(56,189,248,0.15))'
              }}
            />
            <div
              className="pointer-events-none absolute right-2 top-3 bottom-4 w-1 rounded-full"
              style={{
                background: 'linear-gradient(180deg, rgba(56,189,248,0.05), rgba(56,189,248,0.4), rgba(56,189,248,0.15))'
              }}
            />

            {/* Stacked 3D Boxes */}
            <div className="flex flex-col items-center">
              {displayItems.map((item, displayIdx) => (
                <Node3D
                  key={item.uid || item.id}
                  tagId={item.id}
                  data={item.data}
                  onSave={onUpdateNodeData}
                  variant="stack"
                  theme={item.isTop ? themes.stackTop : themes.stackNormal}
                  badge={item.isTop ? '▲ TOP' : `[${item.index}]`}
                  sideBadge={item.isTop ? 'TOP' : `IDX ${item.index}`}
                  camera={camera}
                  isEntering={item.isEntering}
                  isExiting={item.isExiting}
                  isHighlighted={activeHighlightId === item.id}
                  zIndex={displayItems.length - displayIdx}
                />
              ))}
            </div>
          </div>

          {/* 3D Pedestal Base Slab (matching camera angle) */}
          <div
            style={{
              perspective: '1100px',
              perspectiveOrigin: '50% 40%',
              width: 266,
              height: 52,
              paddingTop: 18,
              paddingBottom: 14,
              paddingLeft: 10,
              paddingRight: 24,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginTop: -4
            }}
          >
            <div
              style={{
                width: 224,
                height: 20,
                position: 'relative',
                transformStyle: 'preserve-3d',
                transform: `rotateX(${camera.rx}deg) rotateY(${camera.ry}deg)`,
                transition: 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              {/* Front */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  boxSizing: 'border-box',
                  transform: 'translateZ(36px)',
                  background: 'linear-gradient(180deg, #0c4a6e 0%, #082f49 100%)',
                  border: '1.5px solid rgba(56,189,248,0.5)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backfaceVisibility: 'hidden'
                }}
              >
                <span className="text-[8.5px] font-mono font-bold tracking-[0.25em] text-sky-200/90 uppercase">
                  STACK BASE
                </span>
              </div>
              {/* Top */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: (20 - 72) / 2,
                  width: 224,
                  height: 72,
                  boxSizing: 'border-box',
                  transform: 'rotateX(90deg) translateZ(10px)',
                  background: 'linear-gradient(135deg, rgba(30,58,138,0.9) 0%, rgba(15,23,42,0.95) 100%)',
                  border: '1.5px solid rgba(56,189,248,0.45)',
                  boxShadow: 'inset 0 1px 0 rgba(186,230,253,0.35)',
                  backfaceVisibility: 'hidden'
                }}
              />
              {/* Right */}
              <div
                style={{
                  position: 'absolute',
                  left: (224 - 72) / 2,
                  top: 0,
                  width: 72,
                  height: 20,
                  boxSizing: 'border-box',
                  transform: 'rotateY(90deg) translateZ(112px)',
                  background: '#082f49',
                  border: '1.5px solid rgba(2,132,199,0.5)',
                  backfaceVisibility: 'hidden'
                }}
              />
              {/* Left */}
              <div
                style={{
                  position: 'absolute',
                  left: (224 - 72) / 2,
                  top: 0,
                  width: 72,
                  height: 20,
                  boxSizing: 'border-box',
                  transform: 'rotateY(-90deg) translateZ(112px)',
                  background: '#082f49',
                  border: '1px solid rgba(2,132,199,0.4)',
                  backfaceVisibility: 'hidden'
                }}
              />
              {/* Bottom */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  top: (20 - 72) / 2,
                  width: 224,
                  height: 72,
                  boxSizing: 'border-box',
                  transform: 'rotateX(-90deg) translateZ(10px)',
                  background: '#020617',
                  backfaceVisibility: 'hidden'
                }}
              />
              {/* Back */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  boxSizing: 'border-box',
                  transform: 'rotateY(180deg) translateZ(36px)',
                  background: '#082f49',
                  backfaceVisibility: 'hidden'
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
