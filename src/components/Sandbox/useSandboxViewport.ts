import { useCallback, useRef } from 'react';
import { SandboxNodeData } from '../../core/sandbox/sandboxTypes';
import { calculateFitView } from '../../core/sandbox/sandboxNodeUtils';
import { ConnectingSource } from './SandboxConnectionsLayer';

interface UseSandboxViewportParams {
  canvasRef: React.RefObject<HTMLDivElement | null>;
  nodes: SandboxNodeData[];
  setNodes: React.Dispatch<React.SetStateAction<SandboxNodeData[]>>;
  pan: { x: number; y: number };
  setPan: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  panRef: React.MutableRefObject<{ x: number; y: number }>;
  zoomRef: React.MutableRefObject<number>;
  lastMousePosRef: React.MutableRefObject<{ clientX: number; clientY: number } | null>;
  dragStartRef: React.MutableRefObject<{ mouseX: number; mouseY: number; initialX: number; initialY: number }>;
  dragNodesStartPositionsRef: React.MutableRefObject<Record<string, { x: number; y: number }>>;
  isMarqueeMode: boolean;
  selectionBox: { startX: number; startY: number; currentX: number; currentY: number } | null;
  setSelectionBox: React.Dispatch<React.SetStateAction<{ startX: number; startY: number; currentX: number; currentY: number } | null>>;
  selectedNodeIds: string[];
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedNodeIds: React.Dispatch<React.SetStateAction<string[]>>;
  isPanning: boolean;
  setIsPanning: React.Dispatch<React.SetStateAction<boolean>>;
  draggingNodeId: string | null;
  setDraggingNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  connectingSource: ConnectingSource | null;
  setConnectingSource: React.Dispatch<React.SetStateAction<ConnectingSource | null>>;
  handleEdgeAutoPan: (e: React.MouseEvent, active: boolean) => void;
  stopAutoPan: () => void;
  flashFeedback: (msg: string, ms?: number) => void;
  onBeforeDragMove?: () => void;
}

export function useSandboxViewport(p: UseSandboxViewportParams) {
  const {
    canvasRef, nodes, setNodes, pan, setPan, zoom, setZoom, panRef, zoomRef,
    lastMousePosRef, dragStartRef, dragNodesStartPositionsRef,
    isMarqueeMode, selectionBox, setSelectionBox,
    selectedNodeIds, setSelectedNodeId, setSelectedNodeIds,
    isPanning, setIsPanning, draggingNodeId, setDraggingNodeId,
    connectingSource, setConnectingSource,
    handleEdgeAutoPan, stopAutoPan, flashFeedback, onBeforeDragMove,
  } = p;
  const dragHistoryRecordedRef = useRef(false);

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0 && (e.shiftKey || isMarqueeMode)) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        const worldX = (e.clientX - rect.left - pan.x) / zoom;
        const worldY = (e.clientY - rect.top - pan.y) / zoom;
        setSelectionBox({ startX: worldX, startY: worldY, currentX: worldX, currentY: worldY });
        setSelectedNodeIds([]);
        setSelectedNodeId(null);
      }
      return;
    }

    if (e.button === 1 || e.button === 2 || e.target === canvasRef.current || (e.target as HTMLElement).tagName === 'svg') {
      setIsPanning(true);
      dragStartRef.current = {
        mouseX: e.clientX,
        mouseY: e.clientY,
        initialX: pan.x,
        initialY: pan.y
      };
      if (e.button === 0) {
        setSelectedNodeId(null);
        setSelectedNodeIds([]);
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    lastMousePosRef.current = { clientX: e.clientX, clientY: e.clientY };

    if (selectionBox) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        const worldX = (e.clientX - rect.left - pan.x) / zoom;
        const worldY = (e.clientY - rect.top - pan.y) / zoom;
        setSelectionBox(prev => prev ? { ...prev, currentX: worldX, currentY: worldY } : null);

        const minX = Math.min(selectionBox.startX, worldX);
        const maxX = Math.max(selectionBox.startX, worldX);
        const minY = Math.min(selectionBox.startY, worldY);
        const maxY = Math.max(selectionBox.startY, worldY);

        const insideIds = nodes.filter(n => {
          const w = 260;
          const h = 180;
          return n.x + w >= minX && n.x <= maxX && n.y + h >= minY && n.y <= maxY;
        }).map(n => n.id);

        setSelectedNodeIds(insideIds);
        setSelectedNodeId(insideIds[insideIds.length - 1] || null);
      }
      return;
    }

    if ((e.buttons & 4) || (e.buttons & 2)) {
      setPan(prev => {
        const nextX = prev.x + e.movementX;
        const nextY = prev.y + e.movementY;
        panRef.current = { x: nextX, y: nextY };
        return { x: nextX, y: nextY };
      });
      if (connectingSource) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          setConnectingSource(prev => prev ? {
            ...prev,
            currentX: (e.clientX - rect.left - (pan.x + e.movementX)) / zoom,
            currentY: (e.clientY - rect.top - (pan.y + e.movementY)) / zoom
          } : null);
        }
      }
      return;
    }

    if (isPanning) {
      const dx = e.clientX - dragStartRef.current.mouseX;
      const dy = e.clientY - dragStartRef.current.mouseY;
      setPan({ x: dragStartRef.current.initialX + dx, y: dragStartRef.current.initialY + dy });
      panRef.current = { x: dragStartRef.current.initialX + dx, y: dragStartRef.current.initialY + dy };
    } else if (draggingNodeId) {
      if (!dragHistoryRecordedRef.current) {
        dragHistoryRecordedRef.current = true;
        onBeforeDragMove?.();
      }
      const dx = (e.clientX - dragStartRef.current.mouseX) / zoom;
      const dy = (e.clientY - dragStartRef.current.mouseY) / zoom;
      const posMap = dragNodesStartPositionsRef.current;

      setNodes(prev => prev.map(n => {
        if (posMap && posMap[n.id]) {
          return { ...n, x: posMap[n.id].x + dx, y: posMap[n.id].y + dy };
        } else if (n.id === draggingNodeId) {
          return { ...n, x: (dragStartRef.current.initialX || n.x) + dx, y: (dragStartRef.current.initialY || n.y) + dy };
        }
        return n;
      }));
    } else if (connectingSource) {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        setConnectingSource(prev => prev ? {
          ...prev,
          currentX: (e.clientX - rect.left - pan.x) / zoom,
          currentY: (e.clientY - rect.top - pan.y) / zoom
        } : null);
      }
    }

    handleEdgeAutoPan(e, Boolean(connectingSource || draggingNodeId));
  };

  const handleMouseUp = () => {
    dragHistoryRecordedRef.current = false;
    if (selectionBox) {
      if (selectedNodeIds.length > 0) {
        flashFeedback(`已框選 ${selectedNodeIds.length} 台機台！(可按 Ctrl+C 複製)`);
      }
      setSelectionBox(null);
    }
    setIsPanning(false);
    setDraggingNodeId(null);
    setConnectingSource(null);
    stopAutoPan();
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (e.shiftKey) {
      setPan(prev => {
        const next = { x: prev.x - e.deltaY, y: prev.y };
        panRef.current = next;
        return next;
      });
      return;
    }

    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
    const newZoom = Math.min(2.0, Math.max(0.1, zoom * zoomFactor));

    const mouseCanvasX = (e.clientX - rect.left - pan.x) / zoom;
    const mouseCanvasY = (e.clientY - rect.top - pan.y) / zoom;

    const newPanX = e.clientX - rect.left - mouseCanvasX * newZoom;
    const newPanY = e.clientY - rect.top - mouseCanvasY * newZoom;

    setZoom(newZoom);
    zoomRef.current = newZoom;
    setPan({ x: newPanX, y: newPanY });
    panRef.current = { x: newPanX, y: newPanY };

    if (connectingSource) {
      setConnectingSource(prev => prev ? { ...prev, currentX: mouseCanvasX, currentY: mouseCanvasY } : null);
    }
  };

  const handleFitToView = useCallback(() => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const fit = calculateFitView(nodes, rect.width, rect.height);
    setZoom(fit.zoom);
    zoomRef.current = fit.zoom;
    setPan(fit.pan);
    panRef.current = fit.pan;
    flashFeedback(`已縮放至全景 (${(fit.zoom * 100).toFixed(0)}%)！`);
  }, [nodes, canvasRef, setZoom, zoomRef, setPan, panRef, flashFeedback]);

  return {
    handleCanvasMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleWheel,
    handleFitToView,
  };
}
