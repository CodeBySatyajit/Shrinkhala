import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Check, X, Pencil, Cpu } from 'lucide-react';

/*
 * ─────────────────────────────────────────────────────────────────────────────
 * Node3D — True 6-face CSS 3D Data-Structure Box
 *
 * Geometry rules kept strictly intact so browsers NEVER flatten preserve-3d:
 *   1. ZERO CSS `filter` on any `preserve-3d` element.
 *   2. ZERO `border-radius` on the 6 outer structural faces (watertight 12 edges).
 *   3. Rounded OLED/glass display screens live INSIDE the front face only.
 *   4. Studio 3-tone directional lighting: Top (brightest) > Front > Right/Left (darkest).
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const CAMERA_PRESETS = {
  iso:   { rx: -18, ry: -24, label: 'Isometric' },
  deep:  { rx: -22, ry: -34, label: 'Deep 3D' },
  front: { rx: -10, ry: -12, label: 'Front 3D' }
};

const DIMENSIONS = {
  stack:         { W: 204, H: 84,  D: 56 },
  queue:         { W: 154, H: 104, D: 56 },
  'linked-node': { W: 232, H: 104, D: 56 }
};

// ─── Inline Editable Data Display on the Front Face ─────────────────────────

const InlineEdit = ({ tagId, data, onSave, theme, onEditingChange, compact = false }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft]     = useState(data);
  const [saving, setSaving]   = useState(false);
  const inputRef              = useRef(null);

  useEffect(() => {
    if (!editing) setDraft(data);
  }, [data, editing]);

  useEffect(() => {
    onEditingChange?.(editing);
  }, [editing, onEditingChange]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commit = useCallback(async () => {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === data) {
      setDraft(data);
      setEditing(false);
      return;
    }
    setSaving(true);
    await onSave?.(tagId, trimmed);
    setSaving(false);
    setEditing(false);
  }, [draft, data, tagId, onSave]);

  const cancel = useCallback(() => {
    setDraft(data);
    setEditing(false);
  }, [data]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  };

  if (editing) {
    return (
      <div
        className="flex items-center justify-center gap-1 w-full px-1"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={commit}
          maxLength={16}
          placeholder="value..."
          style={{
            width: compact ? 78 : 88,
            textAlign: 'center',
            fontFamily: 'JetBrains Mono, monospace',
            fontWeight: 800,
            fontSize: 16,
            background: 'rgba(2, 6, 23, 0.92)',
            border: `2px solid ${theme.accent}`,
            borderRadius: 6,
            color: '#ffffff',
            padding: '2px 5px',
            outline: 'none',
            boxShadow: `0 0 14px ${theme.glow}`
          }}
        />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            commit();
          }}
          title="Save (Enter)"
          className="p-0.5 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35 border border-emerald-500/40 transition"
        >
          <Check size={12} strokeWidth={3} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            cancel();
          }}
          title="Cancel (Esc)"
          className="p-0.5 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/35 border border-rose-500/40 transition"
        >
          <X size={12} strokeWidth={3} />
        </button>
      </div>
    );
  }

  const textStr = String(data ?? tagId);
  const fontSize = textStr.length > 9 ? 15 : textStr.length > 6 ? 18 : 22;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setEditing(true);
      }}
      title={`Click to edit value for tag '${tagId}'`}
      className="group/edit relative w-full flex items-center justify-center gap-1.5 rounded-md px-2 py-0.5 cursor-text transition-colors hover:bg-white/10"
    >
      <span
        style={{
          fontFamily: 'JetBrains Mono, monospace',
          fontWeight: 800,
          fontSize: saving ? 13 : fontSize,
          lineHeight: 1.15,
          color: saving ? theme.mutedText : '#ffffff',
          letterSpacing: '0.02em',
          textShadow: `0 0 14px ${theme.glow}`,
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}
      >
        {saving ? 'saving...' : textStr}
      </span>
      <Pencil
        size={11}
        className="flex-shrink-0 opacity-45 group-hover/edit:opacity-100 transition-opacity"
        style={{ color: theme.accent }}
      />
    </button>
  );
};

// ─── Main 6-Face 3D Cuboid Node ─────────────────────────────────────────────

export const Node3D = ({
  tagId,
  data,
  onSave,
  theme,
  variant = 'stack', // 'stack' | 'queue' | 'linked-node'
  badge,
  sideBadge,
  nextLabel = 'NULL',
  camera = CAMERA_PRESETS.iso,
  isEntering = false,
  isExiting = false,
  isHighlighted = false,
  zIndex = 1
}) => {
  const { W, H, D } = DIMENSIONS[variant] || DIMENSIONS.stack;
  const [hovered, setHovered] = useState(false);
  const [editing, setEditing] = useState(false);
  const [entered, setEntered] = useState(!isEntering);

  useEffect(() => {
    if (isEntering) {
      setEntered(false);
      const id = requestAnimationFrame(() => {
        requestAnimationFrame(() => setEntered(true));
      });
      return () => cancelAnimationFrame(id);
    }
    setEntered(true);
  }, [isEntering]);

  const isLinked = variant === 'linked-node';

  // Calculate dynamic 3D transform
  const rx = editing ? -6 : camera.rx;
  const ry = editing ? -8 : hovered ? camera.ry - 4 : camera.ry;
  const tz = editing ? 28 : isHighlighted ? 18 : hovered ? 14 : 0;
  const scale = !entered ? 0.65 : isExiting ? 0.65 : editing ? 1.06 : isHighlighted ? 1.05 : 1;

  const entryTranslate = !entered
    ? variant === 'stack'
      ? 'translateY(-30px)'
      : 'translateX(30px)'
    : isExiting
    ? variant === 'stack'
      ? 'translateY(-28px)'
      : 'translateX(-30px)'
    : 'translateY(0px) translateX(0px)';

  const cubeTransform = `${entryTranslate} rotateX(${rx}deg) rotateY(${ry}deg) translateZ(${tz}px) scale(${scale})`;

  // Highlight border / glow override
  const activeBorder = isHighlighted ? '#fbbf24' : editing ? theme.accent : theme.edge;
  const frontShadow = isHighlighted
    ? '0 0 24px rgba(251, 191, 36, 0.55), inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -2px 6px rgba(0,0,0,0.45)'
    : `inset 0 1px 0 ${theme.bevelLight}, inset 1px 0 0 rgba(255,255,255,0.16), inset 0 -2px 6px rgba(0,0,0,0.45), inset -1px 0 0 rgba(0,0,0,0.35)`;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'relative',
        zIndex: editing ? 60 : hovered ? 40 : zIndex,
        perspective: '1100px',
        perspectiveOrigin: '50% 40%',
        width: W + (variant === 'stack' ? 42 : 34),
        height: H + (variant === 'stack' ? 24 : 34),
        paddingTop: variant === 'stack' ? 16 : 18,
        paddingBottom: variant === 'stack' ? 8 : 16,
        paddingLeft: 10,
        paddingRight: 24,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        opacity: !entered || isExiting ? 0 : 1,
        transition: 'opacity 0.28s ease'
      }}
    >
      {/* Realistic Ground Cast Shadow under the 3D Box */}
      <div
        style={{
          position: 'absolute',
          bottom: variant === 'stack' ? 2 : 6,
          left: '50%',
          transform: `translateX(-46%) scale(${hovered || editing ? 0.92 : 1})`,
          width: W * 0.88,
          height: 14,
          borderRadius: '50%',
          background: isHighlighted
            ? 'radial-gradient(ellipse, rgba(251,191,36,0.35) 0%, transparent 72%)'
            : 'radial-gradient(ellipse, rgba(0,0,0,0.75) 0%, transparent 72%)',
          pointerEvents: 'none',
          transition: 'transform 0.3s ease'
        }}
      />

      {/* ─── 6-Face Watertight 3D Cuboid ─── */}
      <div
        style={{
          width: W,
          height: H,
          position: 'relative',
          transformStyle: 'preserve-3d',
          transform: cubeTransform,
          transition: 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1)'
        }}
      >
        {/* ══ 1. FRONT FACE (W × H) ══════════════════════════════════════════ */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: W,
            height: H,
            boxSizing: 'border-box',
            transform: `rotateY(0deg) translateZ(${D / 2}px)`,
            background: theme.frontBg,
            border: `1.5px solid ${activeBorder}`,
            boxShadow: frontShadow,
            display: 'flex',
            alignItems: 'stretch',
            backfaceVisibility: 'hidden'
          }}
        >
          {/* Left / Main DATA Compartment */}
          <div
            style={{
              flex: isLinked ? '0 0 63%' : '1 1 100%',
              minWidth: 0,
              height: '100%',
              padding: variant === 'stack' ? '6px 8px' : '7px 8px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              position: 'relative'
            }}
          >
            {/* Top Header Strip: RFID Tag ID + Role Badge */}
            <div className="flex items-center justify-between gap-1">
              <div
                className="flex items-center gap-1 px-1.5 py-0.5 rounded"
                style={{
                  background: 'rgba(2, 6, 23, 0.55)',
                  border: '1px solid rgba(255,255,255,0.12)'
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{
                    backgroundColor: theme.accent,
                    boxShadow: `0 0 6px ${theme.accent}`
                  }}
                />
                <span
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 9,
                    fontWeight: 700,
                    color: theme.mutedText,
                    letterSpacing: '0.06em'
                  }}
                >
                  ID:{tagId}
                </span>
              </div>

              {badge && (
                <span
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 8.5,
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: 4,
                    background: theme.badgeBg,
                    border: `1px solid ${theme.badgeBorder}`,
                    color: theme.badgeText,
                    letterSpacing: '0.07em',
                    textTransform: 'uppercase'
                  }}
                >
                  {badge}
                </span>
              )}
            </div>

            {/* Recessed OLED Value Screen (Editable on Front Face) */}
            <div
              style={{
                background: 'rgba(5, 9, 20, 0.72)',
                border: `1px solid ${editing ? theme.accent : 'rgba(255,255,255,0.14)'}`,
                borderRadius: 7,
                padding: variant === 'stack' ? '3px 4px' : '5px 4px',
                boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.65), 0 1px 0 rgba(255,255,255,0.08)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              {variant !== 'stack' && (
                <span
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 7.5,
                    letterSpacing: '0.18em',
                    textTransform: 'uppercase',
                    color: theme.labelColor,
                    marginBottom: 1
                  }}
                >
                  data
                </span>
              )}
              <InlineEdit
                tagId={tagId}
                data={data}
                onSave={onSave}
                theme={theme}
                onEditingChange={setEditing}
                compact={isLinked}
              />
            </div>

            {/* Subtle bottom indicator */}
            {variant === 'stack' && (
              <div className="flex items-center justify-between px-0.5">
                <span
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 7.5,
                    color: theme.labelColor,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase'
                  }}
                >
                  DATA BLOCK
                </span>
                <span
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 7.5,
                    color: 'rgba(255,255,255,0.38)'
                  }}
                >
                  click value
                </span>
              </div>
            )}
          </div>

          {/* Linked List Physical 3D Divider + NEXT Pointer Bay */}
          {isLinked && (
            <>
              {/* Machined Divider Seam */}
              <div
                style={{
                  width: 3,
                  height: '100%',
                  background: 'linear-gradient(180deg, rgba(0,0,0,0.65), rgba(0,0,0,0.85))',
                  borderLeft: '1px solid rgba(0,0,0,0.5)',
                  borderRight: '1px solid rgba(255,255,255,0.16)',
                  flexShrink: 0
                }}
              />

              {/* Right Compartment: NEXT Pointer */}
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: '100%',
                  background: 'rgba(4, 7, 18, 0.42)',
                  padding: '7px 6px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <span
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 8.5,
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    color: theme.mutedText,
                    textTransform: 'uppercase'
                  }}
                >
                  NEXT *
                </span>

                {/* Glowing Pointer Socket */}
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(15,23,42,0.95) 40%, rgba(0,0,0,0.8) 100%)',
                    border: `2px solid ${theme.accent}`,
                    boxShadow: `0 0 12px ${theme.glow}, inset 0 2px 4px rgba(0,0,0,0.9)`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <div
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: nextLabel === 'NULL' ? '#fb7185' : '#e9d5ff',
                      boxShadow: nextLabel === 'NULL'
                        ? '0 0 8px rgba(251,113,133,0.9)'
                        : '0 0 10px rgba(216,180,254,0.95)'
                    }}
                  />
                </div>

                {/* Target Address / ID */}
                <span
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 8.5,
                    fontWeight: 700,
                    color: nextLabel === 'NULL' ? '#fda4af' : '#e9d5ff',
                    background: 'rgba(0,0,0,0.45)',
                    padding: '1px 5px',
                    borderRadius: 4,
                    border: '1px solid rgba(255,255,255,0.1)',
                    maxWidth: '100%',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  →{nextLabel}
                </span>
              </div>
            </>
          )}
        </div>

        {/* ══ 2. TOP FACE (W × D) — Brightest Studio Lit Surface ══════════════ */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: (H - D) / 2,
            width: W,
            height: D,
            boxSizing: 'border-box',
            transform: `rotateX(90deg) translateZ(${H / 2}px)`,
            background: theme.topBg,
            border: `1.5px solid ${isHighlighted ? '#fbbf24' : theme.topEdge}`,
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.45), inset 0 -1px 0 rgba(0,0,0,0.25)`,
            display: 'flex',
            alignItems: 'center',
            backfaceVisibility: 'hidden'
          }}
        >
          {/* Left / Main Top Surface */}
          <div
            style={{
              flex: isLinked ? '0 0 63%' : '1 1 100%',
              minWidth: 0,
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingInline: 8
            }}
          >
            <Cpu size={12} style={{ color: theme.topText, opacity: 0.85 }} />
            <span
              style={{
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: 10,
                fontWeight: 800,
                color: theme.topText,
                letterSpacing: '0.14em',
                textTransform: 'uppercase'
              }}
            >
              TAG {tagId}
            </span>
          </div>

          {/* Matching Top Seam for Linked List Node */}
          {isLinked && (
            <>
              <div
                style={{
                  width: 3,
                  height: '100%',
                  background: 'rgba(0,0,0,0.45)',
                  borderRight: '1px solid rgba(255,255,255,0.2)',
                  flexShrink: 0
                }}
              />
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(0,0,0,0.16)'
                }}
              >
                <span
                  style={{
                    fontFamily: 'JetBrains Mono, monospace',
                    fontSize: 9,
                    fontWeight: 700,
                    color: theme.topText,
                    letterSpacing: '0.12em'
                  }}
                >
                  PTR
                </span>
              </div>
            </>
          )}
        </div>

        {/* ══ 3. RIGHT FACE (D × H) — Deep Shaded Depth Face ═════════════════ */}
        <div
          style={{
            position: 'absolute',
            left: (W - D) / 2,
            top: 0,
            width: D,
            height: H,
            boxSizing: 'border-box',
            transform: `rotateY(90deg) translateZ(${W / 2}px)`,
            background: theme.sideBg,
            border: `1.5px solid ${isHighlighted ? '#d97706' : theme.sideEdge}`,
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.15), inset 0 -4px 12px rgba(0,0,0,0.55)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backfaceVisibility: 'hidden'
          }}
        >
          {/* Decorative vertical groove strip */}
          <div
            style={{
              width: 3,
              height: H * 0.35,
              borderRadius: 2,
              background: theme.accent,
              opacity: 0.45
            }}
          />
          {sideBadge && (
            <span
              style={{
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: 8.5,
                fontWeight: 800,
                color: theme.sideText,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)'
              }}
            >
              {sideBadge}
            </span>
          )}
        </div>

        {/* ══ 4. LEFT FACE (D × H) ═══════════════════════════════════════════ */}
        <div
          style={{
            position: 'absolute',
            left: (W - D) / 2,
            top: 0,
            width: D,
            height: H,
            boxSizing: 'border-box',
            transform: `rotateY(-90deg) translateZ(${W / 2}px)`,
            background: theme.sideBg,
            border: `1.5px solid ${theme.sideEdge}`,
            backfaceVisibility: 'hidden'
          }}
        />

        {/* ══ 5. BOTTOM FACE (W × D) ═════════════════════════════════════════ */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: (H - D) / 2,
            width: W,
            height: D,
            boxSizing: 'border-box',
            transform: `rotateX(-90deg) translateZ(${H / 2}px)`,
            background: '#020617',
            border: '1px solid rgba(255,255,255,0.08)',
            backfaceVisibility: 'hidden'
          }}
        />

        {/* ══ 6. BACK FACE (W × H) ═══════════════════════════════════════════ */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: W,
            height: H,
            boxSizing: 'border-box',
            transform: `rotateY(180deg) translateZ(${D / 2}px)`,
            background: theme.sideBg,
            border: `1px solid ${theme.sideEdge}`,
            backfaceVisibility: 'hidden'
          }}
        />
      </div>
    </div>
  );
};

// ─── 3D NULL Terminator Block (Linked List End) ─────────────────────────────

export const NullNode3D = ({ camera = CAMERA_PRESETS.iso }) => {
  const W = 86;
  const H = 84;
  const D = 56;

  return (
    <div
      style={{
        position: 'relative',
        perspective: '1100px',
        perspectiveOrigin: '50% 40%',
        width: W + 30,
        height: H + 34,
        paddingTop: 18,
        paddingBottom: 16,
        paddingLeft: 8,
        paddingRight: 22,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
    >
      {/* Floor shadow */}
      <div
        style={{
          position: 'absolute',
          bottom: 6,
          left: '50%',
          transform: 'translateX(-46%)',
          width: W * 0.85,
          height: 12,
          borderRadius: '50%',
          background: 'radial-gradient(ellipse, rgba(225,29,72,0.28) 0%, transparent 72%)',
          pointerEvents: 'none'
        }}
      />

      <div
        style={{
          width: W,
          height: H,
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
            transform: `translateZ(${D / 2}px)`,
            background: 'linear-gradient(155deg, #9f1239 0%, #4c0519 100%)',
            border: '1.5px solid #fb7185',
            boxShadow: 'inset 0 1px 0 rgba(254,205,211,0.4), inset 0 -2px 6px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            backfaceVisibility: 'hidden'
          }}
        >
          <span
            style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: 18,
              fontWeight: 900,
              color: '#ffe4e6',
              letterSpacing: '0.08em',
              textShadow: '0 0 12px rgba(251,113,133,0.7)'
            }}
          >
            NULL
          </span>
          <span
            style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: 7.5,
              color: 'rgba(254,205,211,0.7)',
              letterSpacing: '0.16em',
              textTransform: 'uppercase'
            }}
          >
            terminator
          </span>
        </div>

        {/* Top */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: (H - D) / 2,
            width: W,
            height: D,
            boxSizing: 'border-box',
            transform: `rotateX(90deg) translateZ(${H / 2}px)`,
            background: 'linear-gradient(180deg, #e11d48 0%, #be123c 100%)',
            border: '1.5px solid #fda4af',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backfaceVisibility: 'hidden'
          }}
        >
          <span
            style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: 8.5,
              fontWeight: 800,
              color: '#fff1f2',
              letterSpacing: '0.15em'
            }}
          >
            END
          </span>
        </div>

        {/* Right */}
        <div
          style={{
            position: 'absolute',
            left: (W - D) / 2,
            top: 0,
            width: D,
            height: H,
            boxSizing: 'border-box',
            transform: `rotateY(90deg) translateZ(${W / 2}px)`,
            background: 'linear-gradient(90deg, #4c0519 0%, #2b020d 100%)',
            border: '1.5px solid #881337',
            backfaceVisibility: 'hidden'
          }}
        />

        {/* Left */}
        <div
          style={{
            position: 'absolute',
            left: (W - D) / 2,
            top: 0,
            width: D,
            height: H,
            boxSizing: 'border-box',
            transform: `rotateY(-90deg) translateZ(${W / 2}px)`,
            background: '#4c0519',
            border: '1px solid #881337',
            backfaceVisibility: 'hidden'
          }}
        />

        {/* Bottom */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: (H - D) / 2,
            width: W,
            height: D,
            boxSizing: 'border-box',
            transform: `rotateX(-90deg) translateZ(${H / 2}px)`,
            background: '#1a0208',
            backfaceVisibility: 'hidden'
          }}
        />

        {/* Back */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            boxSizing: 'border-box',
            transform: `rotateY(180deg) translateZ(${D / 2}px)`,
            background: '#2b020d',
            backfaceVisibility: 'hidden'
          }}
        />
      </div>
    </div>
  );
};

// ─── Pointer Connector Arrow ────────────────────────────────────────────────

export const PointerArrow3D = ({ variant = 'list' }) => {
  const isPurple = variant === 'list';
  const color = isPurple ? '#a855f7' : '#10b981';
  const light = isPurple ? '#d8b4fe' : '#6ee7b7';

  return (
    <div className="flex-shrink-0 flex flex-col items-center justify-center -mx-1" style={{ marginBottom: 6 }}>
      <span
        style={{
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 8,
          fontWeight: 700,
          color: light,
          opacity: 0.75,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          marginBottom: 3
        }}
      >
        {isPurple ? 'ptr' : 'flow'}
      </span>
      <div className="flex items-center relative">
        {/* Connector Socket Dot */}
        <div
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: light,
            boxShadow: `0 0 8px ${color}`,
            flexShrink: 0
          }}
        />
        {/* Glowing Pipe Bar */}
        <div
          style={{
            width: 32,
            height: 3,
            background: `linear-gradient(90deg, ${color}, ${light})`,
            boxShadow: `0 0 8px ${color}`,
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          <div
            className="animate-pointer-flow"
            style={{
              width: 12,
              height: '100%',
              background: '#ffffff',
              borderRadius: 4
            }}
          />
        </div>
        {/* Arrowhead */}
        <div
          style={{
            width: 0,
            height: 0,
            borderTop: '6px solid transparent',
            borderBottom: '6px solid transparent',
            borderLeft: `9px solid ${light}`,
            marginLeft: -1
          }}
        />
      </div>
    </div>
  );
};

// ─── Preset Colour Themes (Proper 3-Tone Directional Lighting) ───────────────
// Top = brightest, Front = primary rich gradient, Side = deep shaded shadow

export const themes = {
  /* Stack */
  stackTop: {
    topBg:       'linear-gradient(135deg, #7dd3fc 0%, #38bdf8 55%, #0284c7 100%)',
    topEdge:     '#bae6fd',
    topText:     '#082f49',
    frontBg:     'linear-gradient(155deg, #0ea5e9 0%, #0369a1 65%, #0c4a6e 100%)',
    edge:        '#38bdf8',
    bevelLight:  'rgba(186, 230, 253, 0.45)',
    sideBg:      'linear-gradient(90deg, #075985 0%, #082f49 100%)',
    sideEdge:    '#0284c7',
    sideText:    'rgba(186, 230, 253, 0.85)',
    accent:      '#38bdf8',
    glow:        'rgba(56, 189, 248, 0.6)',
    mutedText:   '#bae6fd',
    labelColor:  '#7dd3fc',
    badgeBg:     'rgba(255, 255, 255, 0.18)',
    badgeBorder: 'rgba(255, 255, 255, 0.35)',
    badgeText:   '#ffffff'
  },
  stackNormal: {
    topBg:       'linear-gradient(135deg, #475569 0%, #334155 100%)',
    topEdge:     '#64748b',
    topText:     '#e2e8f0',
    frontBg:     'linear-gradient(155deg, #1e293b 0%, #0f172a 75%, #020617 100%)',
    edge:        '#475569',
    bevelLight:  'rgba(148, 163, 184, 0.25)',
    sideBg:      'linear-gradient(90deg, #0f172a 0%, #020617 100%)',
    sideEdge:    '#334155',
    sideText:    '#94a3b8',
    accent:      '#38bdf8',
    glow:        'rgba(56, 189, 248, 0.35)',
    mutedText:   '#cbd5e1',
    labelColor:  '#64748b',
    badgeBg:     'rgba(15, 23, 42, 0.7)',
    badgeBorder: 'rgba(100, 116, 139, 0.45)',
    badgeText:   '#cbd5e1'
  },

  /* Queue */
  queueFront: {
    topBg:       'linear-gradient(135deg, #fda4af 0%, #fb7185 55%, #e11d48 100%)',
    topEdge:     '#fecdd3',
    topText:     '#4c0519',
    frontBg:     'linear-gradient(155deg, #e11d48 0%, #9f1239 70%, #881337 100%)',
    edge:        '#fb7185',
    bevelLight:  'rgba(254, 205, 211, 0.45)',
    sideBg:      'linear-gradient(90deg, #881337 0%, #4c0519 100%)',
    sideEdge:    '#be123c',
    sideText:    'rgba(254, 205, 211, 0.85)',
    accent:      '#fb7185',
    glow:        'rgba(251, 113, 133, 0.6)',
    mutedText:   '#fecdd3',
    labelColor:  '#fda4af',
    badgeBg:     'rgba(255, 255, 255, 0.18)',
    badgeBorder: 'rgba(255, 255, 255, 0.35)',
    badgeText:   '#ffffff'
  },
  queueRear: {
    topBg:       'linear-gradient(135deg, #6ee7b7 0%, #34d399 55%, #059669 100%)',
    topEdge:     '#a7f3d0',
    topText:     '#022c22',
    frontBg:     'linear-gradient(155deg, #059669 0%, #047857 65%, #064e3b 100%)',
    edge:        '#34d399',
    bevelLight:  'rgba(167, 243, 208, 0.45)',
    sideBg:      'linear-gradient(90deg, #065f46 0%, #022c22 100%)',
    sideEdge:    '#047857',
    sideText:    'rgba(167, 243, 208, 0.85)',
    accent:      '#34d399',
    glow:        'rgba(52, 211, 153, 0.6)',
    mutedText:   '#a7f3d0',
    labelColor:  '#6ee7b7',
    badgeBg:     'rgba(255, 255, 255, 0.18)',
    badgeBorder: 'rgba(255, 255, 255, 0.35)',
    badgeText:   '#ffffff'
  },
  queueMid: {
    topBg:       'linear-gradient(135deg, #475569 0%, #334155 100%)',
    topEdge:     '#64748b',
    topText:     '#e2e8f0',
    frontBg:     'linear-gradient(155deg, #1e293b 0%, #0f172a 75%, #020617 100%)',
    edge:        '#475569',
    bevelLight:  'rgba(148, 163, 184, 0.25)',
    sideBg:      'linear-gradient(90deg, #0f172a 0%, #020617 100%)',
    sideEdge:    '#334155',
    sideText:    '#94a3b8',
    accent:      '#34d399',
    glow:        'rgba(52, 211, 153, 0.35)',
    mutedText:   '#cbd5e1',
    labelColor:  '#64748b',
    badgeBg:     'rgba(15, 23, 42, 0.7)',
    badgeBorder: 'rgba(100, 116, 139, 0.45)',
    badgeText:   '#cbd5e1'
  },

  /* Linked List */
  listHead: {
    topBg:       'linear-gradient(135deg, #d8b4fe 0%, #a855f7 55%, #7e22ce 100%)',
    topEdge:     '#e9d5ff',
    topText:     '#3b0764',
    frontBg:     'linear-gradient(155deg, #7c3aed 0%, #5b21b6 70%, #4c1d95 100%)',
    edge:        '#a78bfa',
    bevelLight:  'rgba(233, 213, 255, 0.45)',
    sideBg:      'linear-gradient(90deg, #4c1d95 0%, #2e1065 100%)',
    sideEdge:    '#6d28d9',
    sideText:    'rgba(233, 213, 255, 0.85)',
    accent:      '#c084fc',
    glow:        'rgba(192, 132, 252, 0.6)',
    mutedText:   '#e9d5ff',
    labelColor:  '#d8b4fe',
    badgeBg:     'rgba(255, 255, 255, 0.18)',
    badgeBorder: 'rgba(255, 255, 255, 0.35)',
    badgeText:   '#ffffff'
  },
  listTail: {
    topBg:       'linear-gradient(135deg, #a5b4fc 0%, #6366f1 55%, #4338ca 100%)',
    topEdge:     '#c7d2fe',
    topText:     '#1e1b4b',
    frontBg:     'linear-gradient(155deg, #4f46e5 0%, #3730a3 70%, #312e81 100%)',
    edge:        '#818cf8',
    bevelLight:  'rgba(199, 210, 254, 0.45)',
    sideBg:      'linear-gradient(90deg, #312e81 0%, #1e1b4b 100%)',
    sideEdge:    '#4338ca',
    sideText:    'rgba(199, 210, 254, 0.85)',
    accent:      '#818cf8',
    glow:        'rgba(129, 140, 248, 0.6)',
    mutedText:   '#c7d2fe',
    labelColor:  '#a5b4fc',
    badgeBg:     'rgba(255, 255, 255, 0.18)',
    badgeBorder: 'rgba(255, 255, 255, 0.35)',
    badgeText:   '#ffffff'
  },
  listMid: {
    topBg:       'linear-gradient(135deg, #4c1d95 0%, #3b0764 100%)',
    topEdge:     '#7c3aed',
    topText:     '#e9d5ff',
    frontBg:     'linear-gradient(155deg, #27224b 0%, #171530 70%, #0c0a1d 100%)',
    edge:        '#6d28d9',
    bevelLight:  'rgba(192, 132, 252, 0.25)',
    sideBg:      'linear-gradient(90deg, #171530 0%, #090717 100%)',
    sideEdge:    '#4c1d95',
    sideText:    '#c4b5fd',
    accent:      '#a855f7',
    glow:        'rgba(168, 85, 247, 0.4)',
    mutedText:   '#ddd6fe',
    labelColor:  '#a78bfa',
    badgeBg:     'rgba(168, 85, 247, 0.15)',
    badgeBorder: 'rgba(168, 85, 247, 0.4)',
    badgeText:   '#e9d5ff'
  }
};
