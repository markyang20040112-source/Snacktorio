import type { SandboxConnection, SandboxNodeData, SandboxPlanConfig } from '../core/sandbox/sandboxTypes';

export const SANDBOX_CANVAS_STORAGE_KEY = 'snacktorio_sandbox_canvas_v2';

const LEGACY_KEYS = {
  NODES: 'snacktorio_sandbox_nodes_v1',
  CONNS: 'snacktorio_sandbox_conns_v1',
  BP_ID: 'snacktorio_current_blueprint_id_v1',
  BP_NAME: 'snacktorio_current_blueprint_name_v1',
};

export interface StoredSandboxCanvas {
  version: 2;
  savedAt: string;
  nodes: SandboxNodeData[];
  connections: SandboxConnection[];
  pan: { x: number; y: number };
  zoom: number;
  currentBlueprintId: string | null;
  currentBlueprintName: string;
  planConfig?: SandboxPlanConfig;
}

export interface LoadSandboxCanvasResult {
  canvas: StoredSandboxCanvas;
  droppedConnections: number;
  migratedFromLegacy: boolean;
}

export interface SandboxSaveResult {
  ok: boolean;
  error?: string;
}

/**
 * 清理指向不存在節點／端口或自環的損壞連線，避免物理引擎與走線渲染異常。
 */
export function sanitizeSandboxConnections(
  nodes: SandboxNodeData[],
  connections: SandboxConnection[]
): { validConnections: SandboxConnection[]; droppedCount: number } {
  const nodeMap = new Map<string, SandboxNodeData>();
  for (const node of nodes) {
    if (node && typeof node.id === 'string' && !nodeMap.has(node.id)) {
      nodeMap.set(node.id, node);
    }
  }

  const validConnections: SandboxConnection[] = [];
  let droppedCount = 0;

  for (const conn of connections) {
    if (!conn || typeof conn.fromNodeId !== 'string' || typeof conn.toNodeId !== 'string') {
      droppedCount++;
      continue;
    }
    if (conn.fromNodeId === conn.toNodeId) {
      droppedCount++;
      continue;
    }
    const fromNode = nodeMap.get(conn.fromNodeId);
    const toNode = nodeMap.get(conn.toNodeId);
    if (!fromNode || !toNode) {
      droppedCount++;
      continue;
    }
    const hasOutPort = Array.isArray(fromNode.outputs) && fromNode.outputs.some(p => p.id === conn.fromPortId);
    const hasInPort = Array.isArray(toNode.inputs) && toNode.inputs.some(p => p.id === conn.toPortId);
    if (!hasOutPort || !hasInPort) {
      droppedCount++;
      continue;
    }
    validConnections.push(conn);
  }

  return { validConnections, droppedCount };
}

function writeV2Canvas(canvas: StoredSandboxCanvas): SandboxSaveResult {
  if (typeof localStorage === 'undefined') return { ok: true };
  try {
    localStorage.setItem(SANDBOX_CANVAS_STORAGE_KEY, JSON.stringify(canvas));
    return { ok: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `沙盒畫布存檔失敗：${msg}` };
  }
}

export function loadSandboxCanvas(): LoadSandboxCanvasResult | null {
  if (typeof localStorage === 'undefined') return null;

  try {
    const rawV2 = localStorage.getItem(SANDBOX_CANVAS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<StoredSandboxCanvas>;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.nodes) && Array.isArray(parsed.connections)) {
        const { validConnections, droppedCount } = sanitizeSandboxConnections(parsed.nodes, parsed.connections);
        const canvas: StoredSandboxCanvas = {
          version: 2,
          savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
          nodes: parsed.nodes,
          connections: validConnections,
          pan: parsed.pan && typeof parsed.pan.x === 'number' && typeof parsed.pan.y === 'number'
            ? parsed.pan
            : { x: 0, y: 0 },
          zoom: typeof parsed.zoom === 'number' && parsed.zoom > 0 ? parsed.zoom : 1,
          currentBlueprintId: typeof parsed.currentBlueprintId === 'string' ? parsed.currentBlueprintId : null,
          currentBlueprintName: typeof parsed.currentBlueprintName === 'string' && parsed.currentBlueprintName
            ? parsed.currentBlueprintName
            : '未命名產線',
          planConfig: parsed.planConfig,
        };
        if (droppedCount > 0) {
          writeV2Canvas(canvas);
        }
        return { canvas, droppedConnections: droppedCount, migratedFromLegacy: false };
      }
    }
  } catch {
    // 若 v2 損壞則嘗試由舊鍵備援或回傳 null 使用預設畫布
  }

  // 相容舊版四鍵分離儲存：一次性原子遷移至 v2
  try {
    const legacyNodesRaw = localStorage.getItem(LEGACY_KEYS.NODES);
    const legacyConnsRaw = localStorage.getItem(LEGACY_KEYS.CONNS);
    if (!legacyNodesRaw && !legacyConnsRaw) return null;

    const nodes: SandboxNodeData[] = legacyNodesRaw ? JSON.parse(legacyNodesRaw) : [];
    const rawConns: SandboxConnection[] = legacyConnsRaw ? JSON.parse(legacyConnsRaw) : [];
    if (!Array.isArray(nodes) || !Array.isArray(rawConns)) return null;

    const { validConnections, droppedCount } = sanitizeSandboxConnections(nodes, rawConns);
    const canvas: StoredSandboxCanvas = {
      version: 2,
      savedAt: new Date().toISOString(),
      nodes,
      connections: validConnections,
      pan: { x: 0, y: 0 },
      zoom: 1,
      currentBlueprintId: localStorage.getItem(LEGACY_KEYS.BP_ID) || null,
      currentBlueprintName: localStorage.getItem(LEGACY_KEYS.BP_NAME) || '未命名產線',
    };

    const writeRes = writeV2Canvas(canvas);
    if (writeRes.ok) {
      localStorage.removeItem(LEGACY_KEYS.NODES);
      localStorage.removeItem(LEGACY_KEYS.CONNS);
      localStorage.removeItem(LEGACY_KEYS.BP_ID);
      localStorage.removeItem(LEGACY_KEYS.BP_NAME);
    }
    return { canvas, droppedConnections: droppedCount, migratedFromLegacy: true };
  } catch {
    return null;
  }
}

export function saveSandboxCanvas(
  canvas: Omit<StoredSandboxCanvas, 'version' | 'savedAt'>
): SandboxSaveResult {
  const { validConnections } = sanitizeSandboxConnections(canvas.nodes, canvas.connections);
  const payload: StoredSandboxCanvas = {
    version: 2,
    savedAt: new Date().toISOString(),
    nodes: canvas.nodes,
    connections: validConnections,
    pan: canvas.pan,
    zoom: canvas.zoom,
    currentBlueprintId: canvas.currentBlueprintId,
    currentBlueprintName: canvas.currentBlueprintName,
    planConfig: canvas.planConfig,
  };
  return writeV2Canvas(payload);
}
