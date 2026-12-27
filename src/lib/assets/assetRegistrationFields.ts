// 人脸审核是协议迁移中唯一保留双命名读取的标记；显式新字段优先，避免旧 true 覆盖新 false。
export type AssetRegistrationFields = { is_asset_registered?: boolean | null; isAssetRegistered?: boolean | null }

/** 读取服务端注册状态；新键存在时不回退旧键，null 和缺失均不代表审核通过。 */
export function readAssetRegistered(value: AssetRegistrationFields | null | undefined): boolean | undefined {
  const registered = value?.is_asset_registered !== undefined ? value.is_asset_registered : value?.isAssetRegistered
  return typeof registered === 'boolean' ? registered : undefined
}

/** 仅在已确认审核成功后调用；写新标记并同步已存在的旧键，其他身份与业务字段保持原值。 */
export function withAssetRegistered<T extends AssetRegistrationFields>(value: T): T {
  return { ...value, is_asset_registered: true,
    ...(Object.prototype.hasOwnProperty.call(value, 'isAssetRegistered') ? { isAssetRegistered: true } : {}) }
}
