import { useState, useCallback, useRef, useEffect } from 'react';
import { useTagApi } from './useTagApi';

let uidCounter = 0;
const generateUid = (id) => `node_${id}_${Date.now()}_${++uidCounter}`;

/**
 * makeNode — create a node object.
 * `data` is the user-editable label shown on the visualizer.
 * It starts as the same value as `id` but can diverge once the user edits it.
 * `tagValue` is the persistent value loaded from the server for this RFID tag.
 */
const makeNode = (id, tagValue = null, extra = {}) => ({
  id,
  uid: generateUid(id),
  // If the server has a saved value for this tag, use it; otherwise fall back to id.
  data: tagValue !== null && tagValue !== '' ? tagValue : id,
  ...extra
});

export const useDataStructure = (initialStructure = 'stack') => {
  const [structure, setStructure] = useState(initialStructure);
  const [items, setItems] = useState([]);
  const [lastAction, setLastAction] = useState({
    type: 'init',
    description: 'System ready',
    timestamp: new Date().toLocaleTimeString()
  });
  const [eventLogs, setEventLogs] = useState([]);
  const [activeHighlightId, setActiveHighlightId] = useState(null);
  const [invalidMovePopup, setInvalidMovePopup] = useState(null);

  /**
   * tagValues cache: { tagId → storedValue }
   * Populated from the server on demand and kept in sync when user edits.
   */
  const [tagValues, setTagValues] = useState({});

  const { batchGetTagValues, setTagValue } = useTagApi();
  const exitingTimerRef = useRef(null);

  // ─── Helpers ───────────────────────────────────────────────────────────────

  const triggerInvalidMove = useCallback((msg, title = 'INVALID MOVE', source = 'Hardware') => {
    const rawTitle = title || 'INVALID MOVE';
    const rawMsg = msg || 'Action not permitted';
    const now = new Date().toLocaleTimeString();

    setInvalidMovePopup({
      id: `invalid_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      title: rawTitle,
      message: rawMsg,
      line0: rawTitle,
      line1: rawMsg,
      timestamp: now,
      source
    });

    setLastAction({
      type: 'warning',
      description: `INVALID MOVE: ${rawMsg}`,
      timestamp: now,
      isError: true
    });
  }, []);

  const dismissInvalidMove = useCallback(() => {
    setInvalidMovePopup(null);
  }, []);

  const addLog = useCallback((event, source = 'Hardware') => {
    const logEntry = {
      id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      raw: event,
      source,
      timestamp:
        new Date().toLocaleTimeString() +
        '.' +
        String(new Date().getMilliseconds()).padStart(3, '0')
    };
    setEventLogs((prev) => [...prev.slice(-199), logEntry]);
  }, []);

  const clearLogs = useCallback(() => {
    setEventLogs([]);
  }, []);

  // ─── Tag value loading ─────────────────────────────────────────────────────

  /**
   * Whenever items change, fetch any tag values we don't yet have cached.
   * This runs in a useEffect so it doesn't block the main render.
   */
  const tagValuesRef = useRef(tagValues);
  useEffect(() => {
    tagValuesRef.current = tagValues;
  }, [tagValues]);

  useEffect(() => {
    if (items.length === 0) return;
    const unknownIds = items
      .map((it) => it.id)
      .filter((id) => !(id in tagValuesRef.current));

    if (unknownIds.length === 0) return;

    batchGetTagValues(unknownIds).then(({ tagValues: fetched }) => {
      if (!fetched) return;
      setTagValues((prev) => ({ ...prev, ...fetched }));

      // Also update the `data` field of any node whose tag has a stored value
      setItems((prev) =>
        prev.map((it) => {
          const stored = fetched[it.id];
          if (stored !== undefined && stored !== '' && it.data === it.id) {
            // Only override if the user hasn't already edited it this session
            return { ...it, data: stored };
          }
          return it;
        })
      );
    });
  }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── updateNodeData ────────────────────────────────────────────────────────

  /**
   * Called when the user finishes editing a node's value on the visualizer.
   * - Updates local items state immediately (optimistic)
   * - Persists to server via PUT /api/tags/:tagId (upsert — old value replaced)
   * - Updates local tagValues cache
   */
  const updateNodeData = useCallback(
    async (tagId, newValue) => {
      const trimmed = String(newValue).trim();

      // 1. Optimistic UI update
      setItems((prev) =>
        prev.map((it) => (it.id === tagId ? { ...it, data: trimmed } : it))
      );

      // 2. Update local cache
      setTagValues((prev) => ({ ...prev, [tagId]: trimmed }));

      // 3. Persist to server (upsert — replaces old value)
      const result = await setTagValue(tagId, trimmed);

      const now = new Date().toLocaleTimeString();
      if (result.success) {
        setLastAction({
          type: 'tag_update',
          description: `Tag '${tagId}' value updated → '${trimmed}'`,
          timestamp: now
        });
        addLog(
          { type: 'tag_update', id: tagId, value: trimmed },
          'User (Visualizer)'
        );
      } else {
        // Persist failed — still keep the local value but warn in log
        addLog(
          { type: 'tag_update_error', id: tagId, value: trimmed, error: 'Server save failed' },
          'User (Visualizer)'
        );
      }
    },
    [setTagValue, addLog]
  );

  // ─── processEvent ─────────────────────────────────────────────────────────

  const processEvent = useCallback(
    (event, source = 'ESP32') => {
      if (!event || !event.type) return;

      addLog(event, source);

      const now = new Date().toLocaleTimeString();

      switch (event.type) {
        case 'structure': {
          if (['stack', 'queue', 'list'].includes(event.structure)) {
            setStructure(event.structure);
            setLastAction({
              type: 'structure',
              description: `Switched structure mode to ${event.structure.toUpperCase()}`,
              timestamp: now
            });
          }
          break;
        }

        case 'snapshot': {
          if (event.structure && ['stack', 'queue', 'list'].includes(event.structure)) {
            setStructure(event.structure);
          }
          const snapshotItems = Array.isArray(event.items)
            ? event.items.map((it) => makeNode(String(it.id), tagValuesRef.current[it.id] ?? null, { isEntering: true }))
            : [];
          setItems(snapshotItems);
          setLastAction({
            type: 'snapshot',
            description: `Loaded snapshot (${snapshotItems.length} items)`,
            timestamp: now
          });
          setTimeout(() => {
            setItems((curr) => curr.map((it) => ({ ...it, isEntering: false })));
          }, 350);
          break;
        }

        case 'push': {
          const val = event.id ? String(event.id) : `V${Date.now()}`;
          const newItem = makeNode(val, tagValuesRef.current[val] ?? null, { isEntering: true });
          setItems((prev) => [...prev, newItem]);
          setActiveHighlightId(val);
          setLastAction({
            type: 'push',
            description: `PUSH: Added '${val}' to TOP of stack`,
            timestamp: now
          });
          setTimeout(() => {
            setItems((curr) =>
              curr.map((it) => (it.uid === newItem.uid ? { ...it, isEntering: false } : it))
            );
            setActiveHighlightId(null);
          }, 400);
          break;
        }

        case 'pop': {
          setItems((prev) => {
            if (prev.length === 0) {
              triggerInvalidMove('Stack is empty', 'INVALID MOVE', source);
              return prev;
            }
            const target = prev[prev.length - 1];
            setActiveHighlightId(target.id);
            setLastAction({
              type: 'pop',
              description: `POP: Removed '${target.id}' from TOP of stack`,
              timestamp: now
            });
            const marked = prev.map((it, idx) =>
              idx === prev.length - 1 ? { ...it, isExiting: true } : it
            );
            setTimeout(() => {
              setItems((curr) => curr.filter((it) => !it.isExiting));
              setActiveHighlightId(null);
            }, 300);
            return marked;
          });
          break;
        }

        case 'enqueue': {
          const val = event.id ? String(event.id) : `Q${Date.now()}`;
          const newItem = makeNode(val, tagValuesRef.current[val] ?? null, { isEntering: true });
          setItems((prev) => [...prev, newItem]);
          setActiveHighlightId(val);
          setLastAction({
            type: 'enqueue',
            description: `ENQUEUE: Added '${val}' to REAR of queue`,
            timestamp: now
          });
          setTimeout(() => {
            setItems((curr) =>
              curr.map((it) => (it.uid === newItem.uid ? { ...it, isEntering: false } : it))
            );
            setActiveHighlightId(null);
          }, 400);
          break;
        }

        case 'dequeue': {
          setItems((prev) => {
            if (prev.length === 0) {
              triggerInvalidMove('Queue is empty', 'INVALID MOVE', source);
              return prev;
            }
            const target = prev[0];
            setActiveHighlightId(target.id);
            setLastAction({
              type: 'dequeue',
              description: `DEQUEUE: Removed '${target.id}' from FRONT of queue`,
              timestamp: now
            });
            const marked = prev.map((it, idx) => (idx === 0 ? { ...it, isExiting: true } : it));
            setTimeout(() => {
              setItems((curr) => curr.filter((it) => !it.isExiting));
              setActiveHighlightId(null);
            }, 300);
            return marked;
          });
          break;
        }

        case 'insert': {
          const val = event.id ? String(event.id) : `N${Date.now()}`;
          const afterVal =
            event.after !== undefined && event.after !== null ? String(event.after) : null;
          const newItem = makeNode(val, tagValuesRef.current[val] ?? null, { isEntering: true });

          setItems((prev) => {
            let updated = [...prev];

            if (afterVal === 'tail') {
              updated = [...prev, newItem];
              setLastAction({
                type: 'insert',
                description: `INSERT: Node '${val}' appended at TAIL`,
                timestamp: now
              });
            } else if (afterVal === 'head' || afterVal === null || afterVal === '') {
              updated = [newItem, ...prev];
              setLastAction({
                type: 'insert',
                description: `INSERT: Node '${val}' inserted at HEAD`,
                timestamp: now
              });
            } else {
              const idx = prev.findIndex((it) => String(it.id) === afterVal);
              if (idx !== -1) {
                updated.splice(idx + 1, 0, newItem);
                setLastAction({
                  type: 'insert',
                  description: `INSERT: Node '${val}' inserted after '${afterVal}'`,
                  timestamp: now
                });
              } else {
                updated.push(newItem);
                setLastAction({
                  type: 'insert',
                  description: `INSERT: '${afterVal}' not found, appended '${val}' at TAIL`,
                  timestamp: now
                });
              }
            }
            return updated;
          });

          setActiveHighlightId(val);
          setTimeout(() => {
            setItems((curr) =>
              curr.map((it) => (it.uid === newItem.uid ? { ...it, isEntering: false } : it))
            );
            setActiveHighlightId(null);
          }, 400);
          break;
        }

        case 'remove': {
          const val = event.id ? String(event.id) : null;
          if (!val) break;

          setItems((prev) => {
            const exists = prev.some((it) => String(it.id) === val);
            if (!exists) {
              triggerInvalidMove(`Node '${val}' not found`, 'INVALID MOVE', source);
              return prev;
            }
            setActiveHighlightId(val);
            setLastAction({
              type: 'remove',
              description: `REMOVE: Node '${val}' removed and re-linked`,
              timestamp: now
            });
            const marked = prev.map((it) =>
              String(it.id) === val ? { ...it, isExiting: true } : it
            );
            setTimeout(() => {
              setItems((curr) => curr.filter((it) => !it.isExiting));
              setActiveHighlightId(null);
            }, 300);
            return marked;
          });
          break;
        }

        case 'warning':
        case 'invalid':
        case 'invalid_move':
        case 'error': {
          const msg =
            event.message || event.description || event.error || event.line1 || 'Action not permitted';
          const title = event.title || event.line0 || 'INVALID MOVE';
          triggerInvalidMove(msg, title, source);
          break;
        }

        default:
          console.warn('Unknown event type:', event);
      }
    },
    [addLog, triggerInvalidMove]
  );

  // ─── clearAll ──────────────────────────────────────────────────────────────

  const clearAll = useCallback(() => {
    setItems([]);
    setLastAction({
      type: 'clear',
      description: 'Cleared all items in structure',
      timestamp: new Date().toLocaleTimeString()
    });
  }, []);

  // ──────────────────────────────────────────────────────────────────────────

  return {
    structure,
    setStructure,
    items,
    setItems,
    lastAction,
    eventLogs,
    activeHighlightId,
    invalidMovePopup,
    triggerInvalidMove,
    dismissInvalidMove,
    processEvent,
    updateNodeData,
    addLog,
    clearLogs,
    clearAll,
    tagValues
  };
};
