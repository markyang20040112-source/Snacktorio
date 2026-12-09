import { SandboxNodeData, SandboxConnection } from '../../core/sandbox/sandboxTypes';
import { isItemMatch, normalizeItemName } from '../../core/sandbox/sandboxPhysics';
import { ConnectingSource } from './SandboxConnectionsLayer';

export type ConnectionValidationResult =
  | { status: 'ok'; connection: SandboxConnection }
  | { status: 'cancel'; alertMessage?: string };

function findDownstreamConflict(
  hubNodeId: string,
  incomingName: string,
  hubLabel: string,
  nodes: SandboxNodeData[],
  connections: SandboxConnection[]
): string | null {
  const outgoingConns = connections.filter(c => c.fromNodeId === hubNodeId);
  for (const outConn of outgoingConns) {
    const downstreamNode = nodes.find(n => n.id === outConn.toNodeId);
    const downstreamInPort = downstreamNode?.inputs.find(p => p.id === outConn.toPortId);
    if (downstreamNode && downstreamInPort) {
      if (!isItemMatch(incomingName, downstreamInPort.name, downstreamNode, downstreamInPort.id)) {
        return `⚠️ ${hubLabel}下游衝突！\n該${hubLabel}下游已連接至「${downstreamNode.title}」的「${downstreamInPort.name}」端口。\n無法連入不相符的「${incomingName}」！`;
      }
    }
  }
  return null;
}

export function validateAndCreateConnection(params: {
  connectingSource: ConnectingSource;
  targetNodeId: string;
  targetPortId: string;
  targetIsOutput: boolean;
  nodes: SandboxNodeData[];
  connections: SandboxConnection[];
}): ConnectionValidationResult {
  const { connectingSource, targetNodeId, targetPortId, targetIsOutput, nodes, connections } = params;

  if (connectingSource.nodeId === targetNodeId) {
    return { status: 'cancel' };
  }

  if (connectingSource.isOutput === targetIsOutput) {
    return {
      status: 'cancel',
      alertMessage: connectingSource.isOutput
        ? '⚠️ 端口連接錯誤：不能將「輸出端口」連接至另一個「輸出端口」！請連接至目標機台的「輸入端」。'
        : '⚠️ 端口連接錯誤：不能將「輸入端口」連接至另一個「輸入端口」！請連接至來源機台的「輸出端」。'
    };
  }

  const fromNodeId = connectingSource.isOutput ? connectingSource.nodeId : targetNodeId;
  const fromPortId = connectingSource.isOutput ? connectingSource.portId : targetPortId;
  const toNodeId = connectingSource.isOutput ? targetNodeId : connectingSource.nodeId;
  const toPortId = connectingSource.isOutput ? targetPortId : connectingSource.portId;

  const fromNode = nodes.find(n => n.id === fromNodeId);
  const toNode = nodes.find(n => n.id === toNodeId);
  if (!fromNode || !toNode) return { status: 'cancel' };

  const outPort = fromNode.outputs.find(p => p.id === fromPortId);
  const inPort = toNode.inputs.find(p => p.id === toPortId);
  if (!outPort || !inPort) return { status: 'cancel' };

  if (outPort.type !== inPort.type) {
    return {
      status: 'cancel',
      alertMessage: `⚠️ 端口類型不相容：無法將 ${outPort.type === 'fluid' ? '流體' : '固體'} 連接至 ${inPort.type === 'fluid' ? '流體' : '固體'} 端口！`
    };
  }

  if (fromNode.machineName === '注入機' && toNode.type !== 'pump') {
    return {
      status: 'cancel',
      alertMessage: '⚠️ 注入機屬於「原位轉化」環境設備，原位轉化液無法直接拉管接至加工機台！\n請先將注入機輸出端接至「抽取泵機」，再由泵機抽取輸送至目標設備。'
    };
  }

  if (toNode.type === 'splitter') {
    const existingIncoming = connections.filter(c => c.toNodeId === toNode.id);
    if (existingIncoming.length > 0) {
      const existingItem = normalizeItemName(existingIncoming[0].itemOrFluidName);
      const newItem = normalizeItemName(outPort.name);
      if (existingItem && newItem && existingItem !== '待分流物料' && newItem !== '待分流物料' && existingItem !== newItem) {
        return {
          status: 'cancel',
          alertMessage: `⚠️ 分流器物料衝突！\n該分流器已接收「${existingItem}」，嚴禁混入「${newItem}」造成混流污染！\n如需分流請使用獨立分流器。`
        };
      }
    }

    const conflict = findDownstreamConflict(toNode.id, outPort.name, '分流器', nodes, connections);
    if (conflict) return { status: 'cancel', alertMessage: conflict };
  }

  if (toNode.type === 'pump' && inPort.id === 'in-fluid') {
    const conflict = findDownstreamConflict(toNode.id, outPort.name, '泵機', nodes, connections);
    if (conflict) return { status: 'cancel', alertMessage: conflict };
  }

  const isUnconfiguredSplitterOut = fromNode.type === 'splitter' && (
    normalizeItemName(outPort.name) === '分流物品' ||
    outPort.name.startsWith('分流') ||
    connections.filter(c => c.toNodeId === fromNode.id).length === 0
  );
  const isUnconfiguredPumpOut = fromNode.type === 'pump' && (
    outPort.name === '通用流體' ||
    connections.filter(c => c.toNodeId === fromNode.id && c.toPortId === 'in-fluid').length === 0
  );

  if (!isUnconfiguredSplitterOut && !isUnconfiguredPumpOut && !isItemMatch(outPort.name, inPort.name, toNode, inPort.id)) {
    return {
      status: 'cancel',
      alertMessage: `⚠️ 物料不符合！\n目標端口需求：「${inPort.name}」\n來源輸出提供：「${outPort.name}」\n兩者不相符，無法連接！`
    };
  }

  const exists = connections.some(
    c => c.fromNodeId === fromNode.id && c.fromPortId === outPort.id && c.toNodeId === toNode.id && c.toPortId === inPort.id
  );
  if (exists) return { status: 'cancel' };

  return {
    status: 'ok',
    connection: {
      id: `conn-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      fromNodeId: fromNode.id,
      fromPortId: outPort.id,
      toNodeId: toNode.id,
      toPortId: inPort.id,
      itemOrFluidName: outPort.name,
      type: outPort.type,
      actualFlowRate: 0
    }
  };
}
