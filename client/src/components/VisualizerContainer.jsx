import React, { useState } from 'react';
import { StackView } from './StackView';
import { QueueView } from './QueueView';
import { LinkedListView } from './LinkedListView';
import { CAMERA_PRESETS } from './Node3D';
import { Activity, Clock, Layers, ArrowLeftRight, Network, Box } from 'lucide-react';

export const VisualizerContainer = ({
  structure,
  onSetStructure,
  items,
  activeHighlightId,
  lastAction,
  onUpdateNodeData
}) => {
  const [cameraKey, setCameraKey] = useState('iso');
  const activeCamera = CAMERA_PRESETS[cameraKey] || CAMERA_PRESETS.iso;

  return (
    <div className="flex flex-col bg-slate-900/80 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl backdrop-blur-sm">
      {/* Top Status Bar: Live State & Action Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-6 py-3 bg-slate-950/70 border-b border-slate-800 gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Activity className="w-4 h-4 text-sky-400 animate-pulse" />
            <span className="hidden sm:inline">Active Mode:</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => onSetStructure && onSetStructure('stack')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                structure === 'stack'
                  ? 'bg-sky-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Stack
            </button>

            <button
              type="button"
              onClick={() => onSetStructure && onSetStructure('queue')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                structure === 'queue'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Queue
            </button>

            <button
              type="button"
              onClick={() => onSetStructure && onSetStructure('list')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                structure === 'list'
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              Linked List
            </button>
          </div>
        </div>

        {/* Last Action Notification Badge */}
        <div className="flex items-center gap-2 text-xs font-mono">
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          <span className="text-slate-500 text-[11px]">{lastAction.timestamp}:</span>
          <span
            className={`font-semibold ${
              lastAction.isError ? 'text-rose-400' : 'text-slate-200'
            }`}
          >
            {lastAction.description}
          </span>
        </div>
      </div>

      {/* Render Area with subtle studio spotlight + grid */}
      <div
        className="relative w-full flex-1 flex items-center justify-center bg-grid-pattern overflow-hidden"
        style={{
          backgroundColor: '#060a13',
          backgroundImage:
            'radial-gradient(ellipse 70% 60% at 50% 45%, rgba(56, 189, 248, 0.08), transparent 70%), linear-gradient(to right, rgba(255, 255, 255, 0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.03) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 32px 32px, 32px 32px'
        }}
      >
        {/* 3D Camera Angle Selector */}
        <div className="absolute top-3 right-3 z-30 flex items-center gap-1 bg-slate-950/85 border border-slate-800/90 backdrop-blur-md p-1 rounded-xl shadow-lg">
          <span className="hidden sm:flex items-center gap-1 pl-2 pr-1 text-[10px] font-mono uppercase tracking-wider text-slate-400">
            <Box className="w-3 h-3 text-sky-400" />
            3D View:
          </span>
          {Object.entries(CAMERA_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCameraKey(key)}
              className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold transition ${
                cameraKey === key
                  ? 'bg-sky-500/25 text-sky-300 border border-sky-400/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {structure === 'stack' && (
          <StackView
            items={items}
            activeHighlightId={activeHighlightId}
            onUpdateNodeData={onUpdateNodeData}
            camera={activeCamera}
          />
        )}
        {structure === 'queue' && (
          <QueueView
            items={items}
            activeHighlightId={activeHighlightId}
            onUpdateNodeData={onUpdateNodeData}
            camera={activeCamera}
          />
        )}
        {structure === 'list' && (
          <LinkedListView
            items={items}
            activeHighlightId={activeHighlightId}
            onUpdateNodeData={onUpdateNodeData}
            camera={activeCamera}
          />
        )}
      </div>

      {/* Bottom Summary Bar */}
      <div className="px-6 py-2.5 bg-slate-950/90 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-[11px] text-slate-400 font-mono gap-2">
        <div className="flex items-center gap-3">
          <div>
            <span>Total Nodes: </span>
            <strong className="text-white">{items.length}</strong>
          </div>
          <span className="hidden md:inline text-slate-600">|</span>
          <span className="hidden md:inline text-sky-400/90">
            Tip: Click value on front of any 3D block to edit &amp; save to RFID tag
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-4">
          <span>3D Engine: Watertight CSS Cuboid</span>
          <span>•</span>
          <span>Source: ESP32 WebSocket Relay</span>
        </div>
      </div>
    </div>
  );
};
