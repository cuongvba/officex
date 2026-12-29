import { useCallback, useEffect, useRef, useState } from 'react';

const MAX_HISTORY_STORAGE_KEY = 'aegis-free-office-undo-limit-v1';
export const DEFAULT_UNDO_LIMIT = 5;
export const MIN_UNDO_LIMIT = 1;
export const MAX_UNDO_LIMIT = 50;

export function clampUndoLimit(raw: number): number {
  if (!Number.isFinite(raw)) return DEFAULT_UNDO_LIMIT;
  return Math.max(MIN_UNDO_LIMIT, Math.min(MAX_UNDO_LIMIT, Math.round(raw)));
}

export interface UndoRedoState<T> {
  past: T[];
  present: T;
  future: T[];
}

export function pushHistorySnapshot<T>(
  state: UndoRedoState<T>,
  nextValue: T,
  maxHistory: number,
): UndoRedoState<T> {
  if (Object.is(state.present, nextValue)) return state;
  const limit = clampUndoLimit(maxHistory);
  const nextPast = [...state.past, state.present].slice(-limit);
  return {
    past: nextPast,
    present: nextValue,
    future: [],
  };
}

export function applyUndo<T>(state: UndoRedoState<T>): UndoRedoState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
}

export function applyRedo<T>(state: UndoRedoState<T>): UndoRedoState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  return {
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
}

export function trimHistoryToLimit<T>(
  state: UndoRedoState<T>,
  maxHistory: number,
): UndoRedoState<T> {
  const limit = clampUndoLimit(maxHistory);
  return {
    past: state.past.slice(-limit),
    present: state.present,
    future: state.future.slice(0, limit),
  };
}

/**
 * [Aegis Free Office — Configurable Ctrl+Z / Ctrl+Y History Hook]
 * Default depth: 5 steps (persisted in localStorage, user-adjustable 1..50).
 * Coalesces rapid typing (350ms idle) into logical snapshots; supports immediate commit
 * for paste, snippet insert, Auto-Fix, and file import.
 */
export function useUndoRedoHistory(initialValue: string) {
  const [maxHistory, setMaxHistoryState] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(MAX_HISTORY_STORAGE_KEY));
      return saved ? clampUndoLimit(saved) : DEFAULT_UNDO_LIMIT;
    } catch {
      return DEFAULT_UNDO_LIMIT;
    }
  });

  const [history, setHistory] = useState<UndoRedoState<string>>({
    past: [],
    present: initialValue,
    future: [],
  });

  const lastCommitTsRef = useRef<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(MAX_HISTORY_STORAGE_KEY, String(maxHistory));
    } catch { /* ignore */ }
  }, [maxHistory]);

  const setMaxHistory = useCallback((nextLimit: number) => {
    const clamped = clampUndoLimit(nextLimit);
    setMaxHistoryState(clamped);
    setHistory((prev) => trimHistoryToLimit(prev, clamped));
  }, []);

  /** Standard typing update: groups keystrokes within 350ms into a single undo step */
  const setValue = useCallback(
    (nextOrUpdater: string | ((prev: string) => string), immediate = false) => {
      const now = Date.now();
      const shouldCreateStep = immediate || now - lastCommitTsRef.current > 350;
      lastCommitTsRef.current = now;

      setHistory((prev) => {
        const nextVal =
          typeof nextOrUpdater === 'function' ? nextOrUpdater(prev.present) : nextOrUpdater;
        if (nextVal === prev.present) return prev;

        if (shouldCreateStep) {
          return pushHistorySnapshot(prev, nextVal, maxHistory);
        }
        return { ...prev, present: nextVal, future: [] };
      });
    },
    [maxHistory],
  );

  /** Immediate snapshot commit (for paste, snippet insert, Auto-Fix, file load, translation apply) */
  const commitNow = useCallback(
    (nextOrUpdater: string | ((prev: string) => string)) => {
      setValue(nextOrUpdater, true);
    },
    [setValue],
  );

  const undo = useCallback(() => {
    setHistory((prev) => applyUndo(prev));
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => applyRedo(prev));
  }, []);

  return {
    value: history.present,
    setValue,
    commitNow,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoCount: history.past.length,
    redoCount: history.future.length,
    maxHistory,
    setMaxHistory,
  };
}
