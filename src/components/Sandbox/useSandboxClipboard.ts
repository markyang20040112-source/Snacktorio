import { useState, useCallback, useEffect } from 'react';
import { SandboxNodeData, SandboxConnection, SandboxPlanConfig } from '../../core/sandbox/sandboxTypes';
import { cloneSubgraph } from '../../core/sandbox/sandboxNodeUtils';
import { sandboxBlueprintService } from '../../services/sandboxBlueprintService';
import { Recipe, IntermediateRecipe } from '../../types';

interface UseSandboxClipboardParams {
  nodes: SandboxNodeData[];
  setNodes: React.Dispatch<React.SetStateAction<SandboxNodeData[]>>;
  connections: SandboxConnection[];
  setConnections: React.Dispatch<React.SetStateAction<SandboxConnection[]>>;
  pan: { x: number; y: number };
  zoom: number;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedNodeIds: React.Dispatch<React.SetStateAction<string[]>>;
  currentBlueprintId: string | null;
  currentBlueprintName: string;
  currentPlanConfig: SandboxPlanConfig | undefined;
  setIsBlueprintModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  flashFeedback: (msg: string, ms?: number) => void;
  recipes: Recipe[];
  intermediate: IntermediateRecipe[];
  onBeforePaste?: () => void;
}

export function useSandboxClipboard({
  nodes,
  setNodes,
  connections,
  setConnections,
  pan,
  zoom,
  selectedNodeId,
  selectedNodeIds,
  setSelectedNodeId,
  setSelectedNodeIds,
  currentBlueprintId,
  currentBlueprintName,
  currentPlanConfig,
  setIsBlueprintModalOpen,
  flashFeedback,
  recipes,
  intermediate,
  onBeforePaste,
}: UseSandboxClipboardParams) {
  const [clipboardData, setClipboardData] = useState<{ nodes: SandboxNodeData[]; connections: SandboxConnection[] } | null>(null);

  const handleQuickSave = useCallback(() => {
    if (currentBlueprintId) {
      const updated = sandboxBlueprintService.saveBlueprint({
        name: currentBlueprintName,
        nodes,
        connections,
        pan,
        zoom,
        existingId: currentBlueprintId,
        planConfig: currentPlanConfig
      });
      flashFeedback(`已儲存「${updated.name}」！`);
    } else {
      setIsBlueprintModalOpen(true);
    }
  }, [currentBlueprintId, currentBlueprintName, currentPlanConfig, nodes, connections, pan, zoom, flashFeedback, setIsBlueprintModalOpen]);

  const handleCopy = useCallback(() => {
    let nodesToCopy: SandboxNodeData[] = [];
    const activeSelectedIds = selectedNodeIds.length > 0 ? selectedNodeIds : (selectedNodeId ? [selectedNodeId] : []);
    if (activeSelectedIds.length > 0) {
      nodesToCopy = nodes.filter(n => activeSelectedIds.includes(n.id));
    }
    if (nodesToCopy.length === 0) {
      nodesToCopy = [...nodes];
    }
    if (nodesToCopy.length === 0) return;

    const nodeIds = new Set(nodesToCopy.map(n => n.id));
    const connsToCopy = connections.filter(c => nodeIds.has(c.fromNodeId) && nodeIds.has(c.toNodeId));

    setClipboardData({ nodes: nodesToCopy, connections: connsToCopy });
    flashFeedback(`已複製 ${nodesToCopy.length} 台機台與 ${connsToCopy.length} 條內部管線至剪貼簿！(按 Ctrl+V 貼上)`);
  }, [selectedNodeIds, selectedNodeId, nodes, connections, flashFeedback]);

  const handlePaste = useCallback(() => {
    if (!clipboardData || clipboardData.nodes.length === 0) {
      flashFeedback('剪貼簿為空！請先框選/點選機台按 Ctrl+C 複製', 2500);
      return;
    }

    const { nodes: clipNodes, connections: clipConns } = clipboardData;
    const minX = Math.min(...clipNodes.map(n => n.x));
    const minY = Math.min(...clipNodes.map(n => n.y));

    const offsetX = (-pan.x + 350) - minX + (Math.random() * 40);
    const offsetY = (-pan.y + 180) - minY + (Math.random() * 40);

    const { nodes: newNodes, connections: newConns } =
      cloneSubgraph(clipNodes, clipConns, offsetX, offsetY, 6, recipes, intermediate);

    onBeforePaste?.();
    setNodes(prev => [...prev, ...newNodes]);
    setConnections(prev => [...prev, ...newConns]);
    const pastedIds = newNodes.map(n => n.id);
    setSelectedNodeIds(pastedIds);
    setSelectedNodeId(pastedIds[0] || null);

    flashFeedback(`已貼上 ${newNodes.length} 台設備與 ${newConns.length} 條管線！`);
  }, [clipboardData, pan, recipes, intermediate, setNodes, setConnections, setSelectedNodeIds, setSelectedNodeId, flashFeedback]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 's') {
          e.preventDefault();
          handleQuickSave();
        } else if (e.key.toLowerCase() === 'c') {
          e.preventDefault();
          handleCopy();
        } else if (e.key.toLowerCase() === 'v') {
          e.preventDefault();
          handlePaste();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleQuickSave, handleCopy, handlePaste]);

  return { handleQuickSave, handleCopy, handlePaste };
}
