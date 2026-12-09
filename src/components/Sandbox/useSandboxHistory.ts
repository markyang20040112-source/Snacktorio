import { useState, useRef, useCallback, useEffect } from 'react';
import type { SandboxConnection, SandboxNodeData } from '../../core/sandbox/sandboxTypes';

interface CanvasSnapshot {
  nodes: SandboxNodeData[];
  connections: SandboxConnection[];
}

const MAX_HISTORY = 50;

function cloneCanvas(nodes: SandboxNodeData[], connections: SandboxConnection[]): CanvasSnapshot {
  return {
    nodes: nodes.map(n => ({
      ...n,
      inputs: n.inputs.map(p => ({ ...p })),
      outputs: n.outputs.map(p => ({ ...p })),
    })),
    connections: connections.map(c => ({ ...c })),
  };
}

interface UseSandboxHistoryParams {
  nodes: SandboxNodeData[];
  connections: SandboxConnection[];
  setNodes: React.Dispatch<React.SetStateAction<SandboxNodeData[]>>;
  setConnections: React.Dispatch<React.SetStateAction<SandboxConnection[]>>;
  onDeleteSelected: () => void;
  onEscape: () => void;
  flashFeedback: (msg: string, ms?: number) => void;
  clearSelection: () => void;
}

/**
 * 沙盒復原/重做歷史棧（上限 50 步）＋ 全域快捷鍵：
 * - Ctrl+Z / Cmd+Z：復原上一步
 * - Ctrl+Shift+Z / Ctrl+Y / Cmd+Shift+Z：重做下一步
 * - Delete / Backspace：刪除選取節點
 * - Escape：取消拉線 / 框選 / 關閉視窗
 */
export function useSandboxHistory({
  nodes,
  connections,
  setNodes,
  setConnections,
  onDeleteSelected,
  onEscape,
  flashFeedback,
  clearSelection,
}: UseSandboxHistoryParams) {
  const pastRef = useRef<CanvasSnapshot[]>([]);
  const futureRef = useRef<CanvasSnapshot[]>([]);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  const latestRef = useRef({ nodes, connections, onDeleteSelected, onEscape });
  latestRef.current = { nodes, connections, onDeleteSelected, onEscape };

  const syncMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: pastRef.current.length > 0,
      canRedo: futureRef.current.length > 0,
    });
  }, []);

  const recordSnapshot = useCallback((snapNodes?: SandboxNodeData[], snapConns?: SandboxConnection[]) => {
    const srcNodes = snapNodes ?? latestRef.current.nodes;
    const srcConns = snapConns ?? latestRef.current.connections;
    pastRef.current.push(cloneCanvas(srcNodes, srcConns));
    if (pastRef.current.length > MAX_HISTORY) {
      pastRef.current.shift();
    }
    futureRef.current = [];
    syncMeta();
  }, [syncMeta]);

  const undo = useCallback(() => {
    if (pastRef.current.length === 0) return;
    const previous = pastRef.current.pop()!;
    futureRef.current.push(cloneCanvas(latestRef.current.nodes, latestRef.current.connections));
    setNodes(previous.nodes);
    setConnections(previous.connections);
    clearSelection();
    syncMeta();
    flashFeedback('↩️ 已復原上一步操作', 1800);
  }, [setNodes, setConnections, clearSelection, syncMeta, flashFeedback]);

  const redo = useCallback(() => {
    if (futureRef.current.length === 0) return;
    const next = futureRef.current.pop()!;
    pastRef.current.push(cloneCanvas(latestRef.current.nodes, latestRef.current.connections));
    setNodes(next.nodes);
    setConnections(next.connections);
    clearSelection();
    syncMeta();
    flashFeedback('↪️ 已重做下一步操作', 1800);
  }, [setNodes, setConnections, clearSelection, syncMeta, flashFeedback]);

  const clearHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    syncMeta();
  }, [syncMeta]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        if (e.key === 'Escape') {
          latestRef.current.onEscape();
        }
        return;
      }

      if (e.key === 'Escape') {
        latestRef.current.onEscape();
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        latestRef.current.onDeleteSelected();
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
        } else if ((lower === 'z' && e.shiftKey) || lower === 'y') {
          e.preventDefault();
          redo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  return {
    canUndo: historyMeta.canUndo,
    canRedo: historyMeta.canRedo,
    recordSnapshot,
    undo,
    redo,
    clearHistory,
  };
}
