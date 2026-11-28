import React from 'react';
import { Network, AlertCircle, ArrowRight } from 'lucide-react';
import { Node3D, NullNode3D, PointerArrow3D, themes, CAMERA_PRESETS } from './Node3D';

export const LinkedListView = ({
  items,
  activeHighlightId,
  onUpdateNodeData,
  camera = CAMERA_PRESETS.iso
}) => (
  <div className="w-full flex flex-col items-center justify-center p-6 min-h-[430px]">
    {/* Title pill */}
    <div className="flex items-center gap-2 mb-6 text-xs font-semibold uppercase tracking-wider text-purple-400 bg-purple-950/60 border border-purple-800/60 px-3.5 py-1.5 rounded-full shadow-sm">
      <Network className="w-4 h-4 text-purple-400" />
      <span>Singly Linked List — 3D [ DATA | NEXT ] Nodes</span>
      <span className="text-slate-400 ml-1">({items.length} nodes)</span>
    </div>

    {items.length === 0 ? (
      <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700/60 rounded-2xl w-full max-w-lg h-56 p-6 text-center text-slate-500 bg-slate-900/30">
        <AlertCircle className="w-10 h-10 mb-2 text-slate-600 animate-pulse" />
        <p className="font-semibold text-slate-400 text-sm">Linked List is Empty</p>
        <div className="flex items-center gap-2 font-mono text-sm mt-3 px-3 py-1 rounded bg-slate-800 border border-slate-700">
          <span className="text-purple-400">HEAD ➜</span>
          <span className="text-rose-400 font-bold">NULL</span>
        </div>
        <p className="text-xs text-slate-500 mt-2">
          Send an <code className="text-purple-400">{'{"type":"insert","id":"N1","after":null}'}</code> event.
        </p>
      </div>
    ) : (
      <div className="w-full overflow-x-auto px-4 py-4 flex items-center justify-start sm:justify-center min-h-[210px]">
        <div className="flex items-center">
          {/* HEAD Pointer Badge */}
          <div className="flex-shrink-0 flex items-center gap-1.5 mr-1">
            <div className="flex flex-col items-center">
              <div
                className="px-3 py-1.5 rounded-lg font-mono text-[11px] font-extrabold tracking-widest text-purple-200 border border-purple-400/50 shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, rgba(124,58,237,0.55), rgba(76,29,149,0.75))',
                  boxShadow: '0 0 16px rgba(168,85,247,0.35)'
                }}
              >
                HEAD
              </div>
              <span className="text-[9px] text-purple-400/80 font-mono mt-1 uppercase tracking-wider">
                ptr
              </span>
            </div>
            <ArrowRight className="w-5 h-5 text-purple-400 stroke-[2.5]" />
          </div>

          {/* 3D [ DATA | NEXT ] Nodes */}
          {items.map((node, index) => {
            const isHead = index === 0;
            const isTail = index === items.length - 1;
            const theme  = isHead ? themes.listHead : isTail ? themes.listTail : themes.listMid;
            const badge  = isHead ? 'HEAD' : isTail ? 'TAIL' : `[${index}]`;
            const side   = isHead ? 'HEAD' : isTail ? 'TAIL' : `NODE ${index}`;
            const nextNode = items[index + 1];
            const nextLabel = nextNode ? (nextNode.data || nextNode.id) : 'NULL';

            return (
              <React.Fragment key={node.uid || node.id}>
                <Node3D
                  tagId={node.id}
                  data={node.data}
                  onSave={onUpdateNodeData}
                  variant="linked-node"
                  theme={theme}
                  badge={badge}
                  sideBadge={side}
                  nextLabel={nextLabel}
                  camera={camera}
                  isEntering={node.isEntering}
                  isExiting={node.isExiting}
                  isHighlighted={activeHighlightId === node.id}
                  zIndex={items.length - index}
                />
                <PointerArrow3D variant="list" />
              </React.Fragment>
            );
          })}

          {/* 3D NULL Terminator Block */}
          <NullNode3D camera={camera} />
        </div>
      </div>
    )}
  </div>
);
