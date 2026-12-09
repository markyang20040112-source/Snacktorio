import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { SandboxNodeData, SandboxConnection, SandboxBlueprint, SandboxPlanConfig } from '../../core/sandbox/sandboxTypes';
import { getNodePortCoordinates } from '../../core/sandbox/sandboxGeometry';
import { simulateSandboxPhysics } from '../../core/sandbox/sandboxPhysics';
import { SandboxNode } from './SandboxNode';
import { SandboxBlueprintModal } from './SandboxBlueprintModal';
import {
  calibrateNodeBaseRates, configureDishNodeRates, cloneSubgraph,
  sameNodesIgnoringPosition
} from '../../core/sandbox/sandboxNodeUtils';
import { loadSandboxCanvas, saveSandboxCanvas } from '../../services/sandboxStorage';
import { buildPlantBlueprint } from '../../core/sandbox/dishBlueprintGenerator';
import { Machine, Item, IntermediateRecipe, Recipe } from '../../types';
import { SandboxCatalogSidebar, InfrastructureType } from './SandboxCatalogSidebar';
import { SandboxMetricsPanel } from './SandboxMetricsPanel';
import { SandboxToolbar } from './SandboxToolbar';
import { SandboxConnectionsLayer, ConnectingSource } from './SandboxConnectionsLayer';
import { useSandboxHover } from './useSandboxHover';
import { useSandboxAutoPan } from './useSandboxAutoPan';
import { useSandboxHistory } from './useSandboxHistory';
import { useFeedback } from '../Common/FeedbackProvider';
import { DigitalTwinModal } from './DigitalTwinModal';
import { Compass, Maximize } from 'lucide-react';
import { buildFluidNameSet, isFluidName } from '../../core/catalog';
import {
  getDefaultSandboxNodes,
  getDefaultSandboxConnections,
  syncAutoPeptoNodes,
  buildAddedMachineNodes,
  buildHarvesterNode,
  buildInfrastructureNode
} from './sandboxNodeFactory';
import { validateAndCreateConnection } from './sandboxConnectionRules';
import { useSandboxClipboard } from './useSandboxClipboard';
import { useSandboxViewport } from './useSandboxViewport';

interface SandboxSimulatorProps {
  machines: Machine[];
  items: Item[];
  intermediate: IntermediateRecipe[];
  recipes: Recipe[];
}

export const SandboxSimulator: React.FC<SandboxSimulatorProps> = ({
  machines,
  items,
  intermediate,
  recipes
}) => {
  // 連續管網流體集合：由食譜 fluidType 引用推導（資料驅動）
  const fluidNames = useMemo(() => buildFluidNameSet(recipes, intermediate), [recipes, intermediate]);

  // 一次性從版本化單一存檔鍵讀取完整沙盒狀態（含 pan / zoom / 專案名 / planConfig 與斷線清理）
  const [initialLoaded] = useState(() => loadSandboxCanvas());

  // 核心沙盒狀態
  const [nodes, setNodes] = useState<SandboxNodeData[]>(() => {
    if (initialLoaded?.canvas.nodes) {
      // 自動校準既有節點的端口型別與物理基準產能 (防止舊版快取殘留膨脹產能或將固體標記為 fluid)
      return initialLoaded.canvas.nodes.map(n => ({
        ...calibrateNodeBaseRates(n, recipes, intermediate),
        outputs: n.outputs.map(p => ({
          ...p,
          type: isFluidName(p.name, fluidNames, items) || n.machineName === '注入機' ? 'fluid' : 'solid'
        }))
      }));
    }
    // 預設樣板：1 台發電熔爐 + 1 台採煤機 (示範新手開局)
    return getDefaultSandboxNodes();
  });

  const [connections, setConnections] = useState<SandboxConnection[]>(() =>
    initialLoaded?.canvas.connections ?? getDefaultSandboxConnections()
  );

  // 畫布視角狀態 (平移與縮放)
  const [pan, setPan] = useState<{ x: number; y: number }>(() => initialLoaded?.canvas.pan ?? { x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(() => initialLoaded?.canvas.zoom ?? 1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [isMarqueeMode, setIsMarqueeMode] = useState<boolean>(false);
  const [selectionBox, setSelectionBox] = useState<{ startX: number; startY: number; currentX: number; currentY: number } | null>(null);
  const dragNodesStartPositionsRef = useRef<Record<string, { x: number; y: number }>>({});

  // 產線專案 (Blueprint) 狀態
  const [currentBlueprintId, setCurrentBlueprintId] = useState<string | null>(() => initialLoaded?.canvas.currentBlueprintId ?? null);
  const [currentBlueprintName, setCurrentBlueprintName] = useState<string>(() => initialLoaded?.canvas.currentBlueprintName || '未命名產線');
  const [currentPlanConfig, setCurrentPlanConfig] = useState<SandboxPlanConfig | undefined>(() => initialLoaded?.canvas.planConfig);
  const [isBlueprintModalOpen, setIsBlueprintModalOpen] = useState(false);
  const [quickSaveFeedback, setQuickSaveFeedback] = useState<string | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { toast, confirm } = useFeedback();
  // 顯示操作提示：新訊息會取消舊計時器，避免舊計時器提早清除新訊息
  const flashFeedback = useCallback((msg: string, ms: number = 3000) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setQuickSaveFeedback(msg);
    feedbackTimerRef.current = setTimeout(() => setQuickSaveFeedback(null), ms);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedNodeIds([]);
  }, []);

  useEffect(() => {
    if (initialLoaded && initialLoaded.droppedConnections > 0) {
      flashFeedback(`已自動清理 ${initialLoaded.droppedConnections} 條失效或斷開的舊連線。`, 4000);
    }
  }, [initialLoaded, flashFeedback]);

  // 滑鼠互動狀態 (拖曳節點、拖曳畫布、拉線)
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; initialX: number; initialY: number }>({ mouseX: 0, mouseY: 0, initialX: 0, initialY: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);

  // 拉線中狀態 (支援自輸出端口或自輸入端口雙向拉出)
  const [connectingSource, setConnectingSource] = useState<ConnectingSource | null>(null);

  // 數位雙生閉環檢查彈窗狀態
  const [isDigitalTwinModalOpen, setIsDigitalTwinModalOpen] = useState(false);

  // 邊緣自動推鏡頭 (Auto-Pan) 與全域事件監聽
  const {
    lastMousePosRef,
    panRef,
    zoomRef,
    handleEdgeAutoPan,
    stopAutoPan
  } = useSandboxAutoPan({
    canvasRef,
    pan,
    setPan,
    zoom,
    connectingSource,
    setConnectingSource,
    setIsPanning,
    setDraggingNodeId,
    setSelectionBox
  });

  // ==========================================
  // 即時物理演算 (動態自適應更新)
  // 物理結果與節點座標無關：拖曳時僅座標改變，沿用上次物理結果並套用最新座標，避免每幀重算
  // ==========================================
  const physicsNodesRef = useRef(nodes);
  if (!sameNodesIgnoringPosition(physicsNodesRef.current, nodes)) {
    physicsNodesRef.current = nodes;
  }
  const physicsNodes = physicsNodesRef.current;
  const physics = useMemo(() => {
    return simulateSandboxPhysics(physicsNodes, connections);
  }, [physicsNodes, connections]);
  const { updatedConnections, metrics } = physics;
  const updatedNodes = useMemo(() => {
    if (physicsNodes === nodes) return physics.updatedNodes;
    const posMap = new Map(nodes.map(n => [n.id, n]));
    return physics.updatedNodes.map(n => {
      const cur = posMap.get(n.id);
      return cur && (cur.x !== n.x || cur.y !== n.y) ? { ...n, x: cur.x, y: cur.y } : n;
    });
  }, [physics, physicsNodes, nodes]);

  // 數位雙生即時二元健康狀態判定 (< 0.1ms 快速收斂)：
  const isDigitalTwinHealthy = useMemo(() => {
    if (updatedNodes.length === 0) return true;
    const hasHealedNodes = updatedNodes.some(n => n.id.startsWith('heal-'));
    if (hasHealedNodes) return false;
    const hasStoppage = updatedNodes.some(n => n.type === 'machine' && n.efficiency === 0 && !n.id.startsWith('heal-'));
    if (hasStoppage) return false;
    const chefNodes = updatedNodes.filter(n => n.machineName === '自動廚師機');
    if (chefNodes.length > 0 && chefNodes.some(n => n.efficiency < 0.999)) {
      return false;
    }
    return true;
  }, [updatedNodes]);

  const currentDishName = useMemo(() => {
    const chef = updatedNodes.find(n => n.machineName === '自動廚師機');
    if (chef?.recipeName) return chef.recipeName;
    const matched = recipes.find(r => currentBlueprintName.includes(r.name));
    if (matched) return matched.name;
    return recipes[0]?.name || '';
  }, [updatedNodes, recipes, currentBlueprintName]);

  // 連線懸停發光與延遲焦點過濾 (350ms 延遲暗化無關元素，防誤觸)
  const {
    hoveredConnId, inspectedNodeId, isFocusDimActive,
    handleHoverConnection, handleNodeMouseEnter, handleNodeMouseLeave,
    getNodeGlowMode, isNodeDimmed
  } = useSandboxHover(updatedConnections);

  // 本機原子自動存檔 (300ms 防抖；離開頁面或切換分頁時立即寫入單一 v2 鍵)
  const latestCanvasRef = useRef({
    nodes,
    connections,
    pan,
    zoom,
    currentBlueprintId,
    currentBlueprintName,
    planConfig: currentPlanConfig,
  });
  latestCanvasRef.current = {
    nodes,
    connections,
    pan,
    zoom,
    currentBlueprintId,
    currentBlueprintName,
    planConfig: currentPlanConfig,
  };
  useEffect(() => {
    const timer = setTimeout(() => {
      const res = saveSandboxCanvas({
        nodes,
        connections,
        pan,
        zoom,
        currentBlueprintId,
        currentBlueprintName,
        planConfig: currentPlanConfig,
      });
      if (!res.ok && res.error) {
        flashFeedback(`⚠️ ${res.error}`, 4500);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [nodes, connections, pan, zoom, currentBlueprintId, currentBlueprintName, currentPlanConfig, flashFeedback]);
  useEffect(() => {
    const flush = () => saveSandboxCanvas(latestCanvasRef.current);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, []);

  const interactionRef = useRef({
    nodes,
    connections,
    selectedNodeId,
    selectedNodeIds,
    connectingSource,
    pan,
    zoom,
    isBlueprintModalOpen,
    isDigitalTwinModalOpen,
  });
  interactionRef.current = {
    nodes,
    connections,
    selectedNodeId,
    selectedNodeIds,
    connectingSource,
    pan,
    zoom,
    isBlueprintModalOpen,
    isDigitalTwinModalOpen,
  };

  // 歷史復原 / 重做 (Ctrl+Z / Ctrl+Shift+Z) 與 Delete / Esc 快捷鍵
  const handleDeleteSelectedNodes = useCallback(() => {
    const { selectedNodeIds: selIds, selectedNodeId: selId } = interactionRef.current;
    const idsToDelete = selIds.length > 0 ? selIds : (selId ? [selId] : []);
    if (idsToDelete.length === 0) return;
    recordSnapshot();
    setNodes(prev => syncAutoPeptoNodes(prev.filter(n => !idsToDelete.includes(n.id)), items, recipes, machines));
    setConnections(prev => prev.filter(c => !idsToDelete.includes(c.fromNodeId) && !idsToDelete.includes(c.toNodeId)));
    clearSelection();
    flashFeedback(`已刪除 ${idsToDelete.length} 台機台`, 1800);
  }, [items, recipes, machines, clearSelection, flashFeedback]);

  const {
    canUndo,
    canRedo,
    recordSnapshot,
    undo,
    redo,
  } = useSandboxHistory({
    nodes,
    connections,
    setNodes,
    setConnections,
    onDeleteSelected: handleDeleteSelectedNodes,
    onEscape: () => {
      setConnectingSource(null);
      setSelectionBox(null);
      setIsMarqueeMode(false);
      setIsBlueprintModalOpen(false);
      setIsDigitalTwinModalOpen(false);
    },
    flashFeedback,
    clearSelection,
  });

  // 快速存檔 / 剪貼簿複製貼上與快捷鍵 (Ctrl+S / Ctrl+C / Ctrl+V)
  const { handleQuickSave, handleCopy, handlePaste } = useSandboxClipboard({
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
    onBeforePaste: recordSnapshot,
  });

  // 載入專案 (清空並覆寫當前畫布，同時校準歷史殘留產能倍率)
  const handleLoadBlueprint = useCallback((bp: SandboxBlueprint) => {
    recordSnapshot();
    const calibratedNodes = bp.nodes.map(n => calibrateNodeBaseRates(n, recipes, intermediate));
    setNodes(calibratedNodes);
    setConnections(bp.connections);
    if (bp.pan) setPan(bp.pan);
    if (bp.zoom) setZoom(bp.zoom);
    setCurrentBlueprintId(bp.id);
    setCurrentBlueprintName(bp.name);
    setCurrentPlanConfig(bp.planConfig);
    flashFeedback(`已載入「${bp.name}」！`);
  }, [recipes, intermediate, flashFeedback, recordSnapshot]);

  // 動態產線規劃生成
  const handleGeneratePlant = useCallback((planConfig: SandboxPlanConfig, autoAudit: boolean = true) => {
    try {
      const blueprint = buildPlantBlueprint(planConfig, { recipes, intermediate });
      recordSnapshot();
      setNodes(blueprint.nodes);
      setConnections(blueprint.connections);
      if (blueprint.pan) setPan(blueprint.pan);
      if (blueprint.zoom) setZoom(blueprint.zoom);
      setCurrentBlueprintId(null);
      setCurrentBlueprintName(blueprint.name || '規劃產線');
      setCurrentPlanConfig(planConfig);
      flashFeedback(`已生成「${blueprint.name}」(${blueprint.nodes.length} 台設備)！`);
      if (autoAudit) setIsDigitalTwinModalOpen(true);
    } catch (e: any) {
      console.error('Failed to generate plant blueprint', e);
      toast(`產線生成失敗: ${e.message}`, 'error');
    }
  }, [recipes, intermediate, flashFeedback, recordSnapshot, toast]);

  // 追加專案至當前畫布 (不覆寫現有機台，自動計算右側邊界平移)
  const handleAppendBlueprint = useCallback((bp: SandboxBlueprint) => {
    if (bp.nodes.length === 0) return;

    const { nodes: curNodes, pan: curPan } = interactionRef.current;
    // 計算現有畫布右側邊界
    const maxX = curNodes.length > 0 ? Math.max(...curNodes.map(n => n.x)) + 380 : (-curPan.x + 100);
    const minY = curNodes.length > 0 ? Math.min(...curNodes.map(n => n.y)) : (-curPan.y + 100);
    const bpMinX = Math.min(...bp.nodes.map(n => n.x));
    const bpMinY = Math.min(...bp.nodes.map(n => n.y));
    const offsetX = maxX - bpMinX;
    const offsetY = minY - bpMinY;

    const { nodes: clonedNodes, connections: clonedConns } =
      cloneSubgraph(bp.nodes, bp.connections, offsetX, offsetY, 7, recipes, intermediate);

    recordSnapshot();
    setNodes(prev => [...prev, ...clonedNodes]);
    setConnections(prev => [...prev, ...clonedConns]);
    flashFeedback(`已將「${bp.name}」追加至畫布 (${clonedNodes.length} 台設備)！`, 3500);
    setIsBlueprintModalOpen(false);
  }, [recipes, intermediate, flashFeedback, recordSnapshot]);

  // 另存/儲存成功回調
  const handleSaveCurrentSuccess = useCallback((bp: SandboxBlueprint) => {
    setCurrentBlueprintId(bp.id);
    setCurrentBlueprintName(bp.name);
    flashFeedback(`已成功儲存「${bp.name}」！`);
  }, [flashFeedback]);

  // ==========================================
  // 節點生成工廠 (純資料庫驅動，抽離至 sandboxNodeFactory.ts)
  // ==========================================
  const handleAddMachineWithRecipe = useCallback((mach: Machine, recipeOrInter?: IntermediateRecipe | Recipe) => {
    const { nodes: curNodes, pan: curPan } = interactionRef.current;
    recordSnapshot();
    const { addedNodes, selectedId } = buildAddedMachineNodes({
      mach,
      recipeOrInter,
      pan: curPan,
      fluidNames,
      items,
      recipes,
      machines,
      existingNodes: curNodes
    });
    setNodes(prev => syncAutoPeptoNodes([...prev, ...addedNodes], items, recipes, machines));
    setSelectedNodeId(selectedId);
  }, [fluidNames, items, recipes, machines, recordSnapshot]);

  const handleAddItemHarvester = useCallback((item: Item) => {
    recordSnapshot();
    const newNode = buildHarvesterNode({ item, pan: interactionRef.current.pan, machines });
    setNodes(prev => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
  }, [machines, recordSnapshot]);

  const handleAddInfrastructure = useCallback((type: InfrastructureType, subtype?: string) => {
    recordSnapshot();
    const node = buildInfrastructureNode({ type, subtype, pan: interactionRef.current.pan, machines, items });
    setNodes(prev => [...prev, node]);
    setSelectedNodeId(node.id);
  }, [machines, items, recordSnapshot]);

  // ==========================================
  // 滑鼠互動：拖曳、平移與縮放（抽離至 useSandboxViewport.ts）
  // ==========================================
  const {
    handleCanvasMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleWheel,
    handleFitToView,
  } = useSandboxViewport({
    canvasRef,
    nodes,
    setNodes,
    pan,
    setPan,
    zoom,
    setZoom,
    panRef,
    zoomRef,
    lastMousePosRef,
    dragStartRef,
    dragNodesStartPositionsRef,
    isMarqueeMode,
    selectionBox,
    setSelectionBox,
    selectedNodeIds,
    setSelectedNodeId,
    setSelectedNodeIds,
    isPanning,
    setIsPanning,
    draggingNodeId,
    setDraggingNodeId,
    connectingSource,
    setConnectingSource,
    handleEdgeAutoPan,
    stopAutoPan,
    flashFeedback,
    onBeforeDragMove: recordSnapshot,
  });

  const handleNodeSelect = useCallback((nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (e.shiftKey || e.ctrlKey) {
      setSelectedNodeIds(prev => {
        const next = prev.includes(nodeId) ? prev.filter(id => id !== nodeId) : [...prev, nodeId];
        setSelectedNodeId(next[next.length - 1] || null);
        return next;
      });
      return;
    }

    const { selectedNodeIds: selIds, nodes: curNodes } = interactionRef.current;
    const currentMulti = selIds.includes(nodeId) ? selIds : [nodeId];
    setSelectedNodeIds(currentMulti);
    setSelectedNodeId(nodeId);
    setDraggingNodeId(nodeId);

    // 記錄群組拖曳起始位置
    const posMap: Record<string, { x: number; y: number }> = {};
    curNodes.forEach(n => {
      if (currentMulti.includes(n.id)) {
        posMap[n.id] = { x: n.x, y: n.y };
      }
    });
    dragNodesStartPositionsRef.current = posMap;

    const targetNode = curNodes.find(n => n.id === nodeId);
    if (targetNode) {
      dragStartRef.current = {
        mouseX: e.clientX,
        mouseY: e.clientY,
        initialX: targetNode.x,
        initialY: targetNode.y
      };
    }
  }, []);

  const handleDeleteNode = useCallback((id: string) => {
    const { selectedNodeIds: selIds, selectedNodeId: selId } = interactionRef.current;
    const idsToDelete = (selIds.includes(id) && selIds.length > 1)
      ? selIds
      : [id];

    recordSnapshot();
    setNodes(prev => {
      const remaining = prev.filter(n => !idsToDelete.includes(n.id));
      return syncAutoPeptoNodes(remaining, items, recipes, machines);
    });
    setConnections(prev => prev.filter(c => !idsToDelete.includes(c.fromNodeId) && !idsToDelete.includes(c.toNodeId)));
    setSelectedNodeIds(prev => prev.filter(i => !idsToDelete.includes(i)));
    if (selId && idsToDelete.includes(selId)) setSelectedNodeId(null);
  }, [items, recipes, machines, recordSnapshot]);

  const handleUpdateDishTargetRate = useCallback((nodeId: string, rateMin: number) => {
    recordSnapshot();
    setNodes(prev => {
      const next = prev.map(node => {
        if (node.id === nodeId) {
          const rec = recipes.find(r => r.name === node.recipeName);
          const mach = machines.find(m => m.name === (node.machineName || '自動廚師機')) || { name: '自動廚師機', power: 1.0, goblins: 3 };
          if (rec) {
            return configureDishNodeRates(node, rateMin, rec, mach as Machine);
          }
          return { ...node, targetRatePerMin: rateMin };
        }
        return node;
      });
      return syncAutoPeptoNodes(next, items, recipes, machines);
    });
  }, [items, recipes, machines, recordSnapshot]);

  const handleToggleMock = useCallback((id: string) => {
    recordSnapshot();
    setNodes(prev => prev.map(n => {
      if (n.id === id) {
        return { ...n, isMockInfiniteSupply: !n.isMockInfiniteSupply };
      }
      return n;
    }));
  }, [recordSnapshot]);

  const handleUpdateNode = useCallback((id: string, updates: Partial<SandboxNodeData>) => {
    recordSnapshot();
    setNodes(prev => prev.map(n => {
      if (n.id === id) {
        return { ...n, ...updates };
      }
      return n;
    }));
  }, [recordSnapshot]);

  // 取得節點端口的畫布絕對座標 (由 sandboxGeometry 統一計算)
  const nodeById = useMemo(() => {
    const map = new Map<string, SandboxNodeData>();
    nodes.forEach(n => { if (!map.has(n.id)) map.set(n.id, n); });
    return map;
  }, [nodes]);
  const nodeByIdRef = useRef(nodeById);
  nodeByIdRef.current = nodeById;

  const getPortCoordinates = useCallback((nodeId: string, portId: string, isOutput: boolean) => {
    return getNodePortCoordinates(nodeByIdRef.current.get(nodeId), portId, isOutput);
  }, []);

  // 連線起點拉出 (支援自輸出端口或自輸入端口雙向拉出)
  const handleStartConnect = useCallback((
    nodeId: string,
    portId: string,
    portType: 'solid' | 'fluid',
    isOutput: boolean,
    e: React.MouseEvent
  ) => {
    const coords = getNodePortCoordinates(nodeByIdRef.current.get(nodeId), portId, isOutput);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const { pan: curPan, zoom: curZoom } = interactionRef.current;
    const currentX = (e.clientX - rect.left - curPan.x) / curZoom;
    const currentY = (e.clientY - rect.top - curPan.y) / curZoom;

    setConnectingSource({
      nodeId,
      portId,
      portType,
      isOutput,
      startX: coords.x,
      startY: coords.y,
      currentX,
      currentY
    });
  }, []);

  // 連線終點放開 (雙向對接：規則驗證抽離至 sandboxConnectionRules.ts)
  const handleEndConnect = useCallback((
    targetNodeId: string,
    targetPortId: string,
    targetIsOutput: boolean
  ) => {
    const { connectingSource: curSource, nodes: curNodes, connections: curConns } = interactionRef.current;
    if (!curSource) return;
    stopAutoPan();

    const result = validateAndCreateConnection({
      connectingSource: curSource,
      targetNodeId,
      targetPortId,
      targetIsOutput,
      nodes: curNodes,
      connections: curConns
    });

    if (result.status === 'ok') {
      recordSnapshot();
      setConnections(prev => [...prev, result.connection]);
    } else if (result.alertMessage) {
      toast(result.alertMessage, 'warning');
    }
    setConnectingSource(null);
  }, [stopAutoPan, recordSnapshot, toast]);

  // 刪除連線
  const handleDeleteConnection = useCallback((connId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    recordSnapshot();
    setConnections(prev => prev.filter(c => c.id !== connId));
  }, [recordSnapshot]);

  const activeDraggingIds = useMemo(() => {
    if (!draggingNodeId) return null;
    const set = new Set<string>(selectedNodeIds);
    set.add(draggingNodeId);
    return set;
  }, [draggingNodeId, selectedNodeIds]);

  const openBlueprintsModal = useCallback(() => setIsBlueprintModalOpen(true), []);
  const openDigitalTwinModal = useCallback(() => setIsDigitalTwinModalOpen(true), []);
  const toggleMarqueeMode = useCallback(() => setIsMarqueeMode(prev => !prev), []);

  return (
    <div className="flex h-[calc(100vh-140px)] w-full overflow-hidden bg-[#050b0e] rounded-3xl border border-[#1c2e38] shadow-2xl relative select-none">
      {/* 1. 左側可折疊物資庫 (純資料庫驅動) */}
      <SandboxCatalogSidebar
        machines={machines} items={items} intermediate={intermediate} recipes={recipes}
        handleAddMachineWithRecipe={handleAddMachineWithRecipe} handleAddItemHarvester={handleAddItemHarvester}
        handleAddInfrastructure={handleAddInfrastructure} onGeneratePlant={handleGeneratePlant}
      />

      {/* 2. 中央無限畫布 (Canvas / Node Graph) */}
      <div 
        ref={canvasRef}
        className="flex-1 relative overflow-hidden bg-[#070d10] cursor-grab active:cursor-grabbing"
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      >
        {/* 畫布左上角浮動專案控制列 (產線專案/藍圖管理、復原重做、剪貼簿、框選) */}
        <SandboxToolbar
          currentBlueprintName={currentBlueprintName} currentBlueprintId={currentBlueprintId}
          isMarqueeMode={isMarqueeMode} quickSaveFeedback={quickSaveFeedback}
          isDigitalTwinHealthy={isDigitalTwinHealthy}
          canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo}
          onQuickSave={handleQuickSave}
          onOpenBlueprints={openBlueprintsModal}
          onOpenDigitalTwinModal={openDigitalTwinModal}
          onCopy={handleCopy} onPaste={handlePaste} onToggleMarquee={toggleMarqueeMode}
        />

        {/* 背景網格點 */}
        <div 
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#3a5060 1px, transparent 1px)',
            backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
            backgroundPosition: `${pan.x}px ${pan.y}px`
          }}
        />

        {/* 畫布平移與縮放容器 */}
        <div 
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0'
          }}
          className="absolute inset-0 pointer-events-none"
        >
          {/* 矩形框選拖曳視覺指示框 */}
          {selectionBox && (
            <div 
              className="absolute border-2 border-dashed border-cyan-400 bg-cyan-500/15 rounded-xl pointer-events-none z-30 transition-none shadow-lg shadow-cyan-500/10"
              style={{
                left: Math.min(selectionBox.startX, selectionBox.currentX),
                top: Math.min(selectionBox.startY, selectionBox.currentY),
                width: Math.abs(selectionBox.currentX - selectionBox.startX),
                height: Math.abs(selectionBox.currentY - selectionBox.startY)
              }}
            />
          )}

          {/* SVG 連線層 */}
          <SandboxConnectionsLayer
            connections={updatedConnections}
            connectingSource={connectingSource}
            getPortCoordinates={getPortCoordinates}
            onDeleteConnection={handleDeleteConnection} allNodes={updatedNodes} nodeMap={nodeById}
            hoveredConnId={hoveredConnId} onHoverConnection={handleHoverConnection}
            inspectedNodeId={inspectedNodeId} isFocusDimActive={isFocusDimActive}
            draggingNodeIds={activeDraggingIds}
          />

          {/* 節點卡片層 */}
          <div className="pointer-events-auto">
            {updatedNodes.map(node => (
              <SandboxNode
                key={node.id} node={node}
                isSelected={selectedNodeIds.includes(node.id) || selectedNodeId === node.id}
                glowMode={getNodeGlowMode(node.id)} isDimmed={isNodeDimmed(node.id)}
                onNodeMouseEnter={handleNodeMouseEnter} onNodeMouseLeave={handleNodeMouseLeave}
                onSelect={handleNodeSelect} onDelete={handleDeleteNode} onToggleMock={handleToggleMock}
                onUpdateNode={handleUpdateNode} onUpdateDishTargetRate={handleUpdateDishTargetRate}
                onStartConnect={handleStartConnect} onEndConnect={handleEndConnect}
              />
            ))}
          </div>
        </div>

        {/* 畫布左下角浮動工具按鈕 (重置視角 / 全景適應 / 縮放 / 清空) */}
        <div className="absolute bottom-4 left-4 z-20 flex items-center space-x-2 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-slate-800 text-xs text-slate-300 shadow-xl">
          <button 
            onClick={() => { setPan({ x: 0, y: 0 }); setZoom(1); }}
            className="p-1 hover:text-amber-400 hover:bg-slate-800 rounded-lg transition-colors flex items-center space-x-1"
            title="視角回正 (100%)"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>重置</span>
          </button>
          <span className="text-slate-600">|</span>
          <button 
            onClick={handleFitToView}
            className="p-1 hover:text-cyan-400 hover:bg-slate-800 rounded-lg transition-colors flex items-center space-x-1"
            title="全景適應 (一次查看全部產線)"
          >
            <Maximize className="w-3.5 h-3.5" />
            <span>全景適應</span>
          </button>
          <span className="text-slate-600">|</span>
          <span className="font-mono text-slate-400">{(zoom * 100).toFixed(0)}%</span>
          <span className="text-slate-600">|</span>
          <button 
            onClick={async () => {
              if (await confirm({
                title: '清空畫布確認',
                message: '確定要清空畫布上的所有機台與管線嗎？',
                confirmLabel: '清空畫布',
                danger: true
              })) {
                recordSnapshot();
                setNodes([]);
                setConnections([]);
                setCurrentPlanConfig(undefined);
                setCurrentBlueprintId(null);
                setCurrentBlueprintName('未命名產線');
                setSelectedNodeId(null);
                setSelectedNodeIds([]);
              }
            }}
            className="p-1 text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 rounded-lg transition-colors"
            title="清空畫布"
          >
            清空
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. 右側即時物理監控儀表板 (電網、流體盈虧、出餐效率) */}
      {/* ========================================================================= */}
      <SandboxMetricsPanel metrics={metrics} />

      {/* 產線專案庫管理彈窗 */}
      <SandboxBlueprintModal
        isOpen={isBlueprintModalOpen} onClose={() => setIsBlueprintModalOpen(false)}
        currentNodes={nodes} currentConnections={connections}
        currentPan={pan} currentZoom={zoom} currentBlueprintId={currentBlueprintId}
        currentPlanConfig={currentPlanConfig} onLoadBlueprint={handleLoadBlueprint}
        onAppendBlueprint={handleAppendBlueprint} onSaveCurrentSuccess={handleSaveCurrentSuccess}
      />

      {/* 數位雙生閉環檢查與診斷卡彈窗 */}
      <DigitalTwinModal
        isOpen={isDigitalTwinModalOpen} onClose={() => setIsDigitalTwinModalOpen(false)}
        currentDishName={currentDishName}
        recipes={recipes}
        currentBlueprint={{
          id: currentBlueprintId || 'canvas', name: currentBlueprintName, description: '', createdAt: '', updatedAt: '',
          nodes, connections, pan, zoom, planConfig: currentPlanConfig,
          stats: { machineCount: nodes.length, powerLoad: metrics.totalPowerLoad, mainDishes: [] }
        }}
      />
    </div>
  );
};
