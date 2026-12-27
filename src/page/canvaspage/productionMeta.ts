// 读取节点明确提供的生产元数据；显式锚点操作另行计算用户操作产生的阶段值。
import {
  PUBLIC_FLOW_APPROVAL_STATUS_VALUES,
  PUBLIC_FLOW_CREATION_STAGE_VALUES,
  PUBLIC_FLOW_PRODUCTION_LAYER_VALUES,
  type PublicFlowApprovalStatus,
  type PublicFlowCreationStage,
  type PublicFlowProductionLayer,
} from '@aideaon/flow-production-metadata'

export const PRODUCTION_LAYER_VALUES = PUBLIC_FLOW_PRODUCTION_LAYER_VALUES
export type ProductionLayer = PublicFlowProductionLayer

export const CREATION_STAGE_VALUES = PUBLIC_FLOW_CREATION_STAGE_VALUES
export type CreationStage = PublicFlowCreationStage

export const APPROVAL_STATUS_VALUES = PUBLIC_FLOW_APPROVAL_STATUS_VALUES
export type ApprovalStatus = PublicFlowApprovalStatus

export type ProductionNodeMeta = {
  productionLayer?: ProductionLayer
  creationStage?: CreationStage
  approvalStatus?: ApprovalStatus
  sourceEvidence?: string[]
}

const PRODUCTION_LAYER_SET = new Set<string>(PRODUCTION_LAYER_VALUES)
const CREATION_STAGE_SET = new Set<string>(CREATION_STAGE_VALUES)
const APPROVAL_STATUS_SET = new Set<string>(APPROVAL_STATUS_VALUES)

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function readTrimmedString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

function normalizeStringArray(value: unknown, limit: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const normalized = value
    .map((item) => readTrimmedString(item))
    .filter((item): item is string => Boolean(item))
    .slice(0, limit)
  return normalized.length ? normalized : undefined
}

export function normalizeProductionLayer(value: unknown): ProductionLayer | undefined {
  const normalized = readTrimmedString(value)
  if (!normalized || !PRODUCTION_LAYER_SET.has(normalized)) return undefined
  return normalized as ProductionLayer
}

export function normalizeCreationStage(value: unknown): CreationStage | undefined {
  const normalized = readTrimmedString(value)
  if (!normalized || !CREATION_STAGE_SET.has(normalized)) return undefined
  return normalized as CreationStage
}

export function normalizeApprovalStatus(value: unknown): ApprovalStatus | undefined {
  const normalized = readTrimmedString(value)
  if (!normalized || !APPROVAL_STATUS_SET.has(normalized)) return undefined
  return normalized as ApprovalStatus
}

export function normalizeSourceEvidence(value: unknown): string[] | undefined {
  return normalizeStringArray(value, 24)
}

// 按当前注册节点初始化生产层与创作阶段，不推断旧类型的语义。
export function inferProductionNodeMeta(kind: unknown): Pick<ProductionNodeMeta, 'productionLayer' | 'creationStage'> {
  const normalizedKind = readTrimmedString(kind)
  if (normalizedKind === 'text') {
    return {
      productionLayer: 'constraints',
      creationStage: 'constraint_definition',
    }
  }
  if (normalizedKind === 'image') {
    return {
      productionLayer: 'expansion',
      creationStage: 'single_variable_expansion',
    }
  }
  if (normalizedKind === 'video') {
    return {
      productionLayer: 'execution',
      creationStage: 'video_plan',
    }
  }
  return {}
}

// 展示和布局只使用节点自身的生产字段，不根据 kind、执行状态或缺省值推断审批结论。
export function getNodeProductionMeta(node: { type?: string; data?: unknown }): ProductionNodeMeta {
  const data = asRecord(node.data)
  const productionLayer = normalizeProductionLayer(data.productionLayer)
  const creationStage = normalizeCreationStage(data.creationStage)
  const approvalStatus = normalizeApprovalStatus(data.approvalStatus)
  const sourceEvidence = normalizeSourceEvidence(data.sourceEvidence)
  return {
    ...(productionLayer ? { productionLayer } : null),
    ...(creationStage ? { creationStage } : null),
    ...(approvalStatus ? { approvalStatus } : null),
    ...(sourceEvidence ? { sourceEvidence } : null),
  }
}
