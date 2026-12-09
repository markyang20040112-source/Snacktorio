import type { SandboxNodeData } from './sandboxTypes';

export const SANDBOX_NODE_WIDTH = 288;

export interface NodeBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * 取得節點實體碰撞邊界（AABB 帶安全邊距）
 */
export function estimateNodeBounds(node: SandboxNodeData): NodeBounds {
  let estimatedHeight = 220;
  if (node.machineName === '自動廚師機') {
    estimatedHeight = 360;
  } else if (node.type === 'splitter') {
    estimatedHeight = node.splitterMode === 'custom' ? 440 : 280;
  } else if (node.type === 'pump' || node.type === 'environment_pool') {
    estimatedHeight = 220;
  } else {
    const portCount = Math.max(node.inputs.length, node.outputs.length);
    const hasWarnings = (node.efficiency < 1.0) || node.inputs.some(p => p.isDeficit) || !!node.statusNote;
    estimatedHeight = Math.max(220, 180 + portCount * 28 + (hasWarnings ? 55 : 0));
  }

  return {
    left: node.x - 12,
    right: node.x + SANDBOX_NODE_WIDTH + 12,
    top: node.y - 12,
    bottom: node.y + estimatedHeight + 16,
  };
}

/**
 * 計算節點端口在沙盒畫布上的絕對座標（與 SandboxNode 卡片實際排版保持對齊）
 */
export function getNodePortCoordinates(
  node: SandboxNodeData | undefined,
  portId: string,
  isOutput: boolean
): { x: number; y: number } {
  if (!node) return { x: 0, y: 0 };

  const headerHeight = 44;
  const bodyHeight = node.type === 'splitter'
    ? (node.splitterMode === 'custom' ? 240 : 170)
    : 110;
  const portStartY = headerHeight + bodyHeight + 25;

  const ports = isOutput ? node.outputs : node.inputs;
  const portIndex = ports.findIndex(p => p.id === portId);
  const offsetY = portIndex >= 0 ? portIndex * 22 : 0;

  return {
    x: isOutput ? node.x + SANDBOX_NODE_WIDTH - 12 : node.x + 12,
    y: node.y + portStartY + offsetY,
  };
}
