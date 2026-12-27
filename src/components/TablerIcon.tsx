// 按接口给出的 Tabler 名称懒加载官方单图标模块，复用请求和结果，不维护业务映射或白名单。
import { useEffect, useState } from 'react'
import dynamicImports from '@tabler/icons-react/dist/esm/dynamic-imports.mjs'
import type { IconProps, TablerIcon as TablerIconComponent } from '@tabler/icons-react'

type IconEntry = { Icon?: TablerIconComponent; promise: Promise<TablerIconComponent | undefined> }
const loadedIcons = new Map<string, IconEntry>()

// 直接按官方名称加载单个模块；同名请求合并，失败不影响页面，并允许下次挂载或切回该名称时重试。
export function loadTablerIcon(name: string): Promise<TablerIconComponent | undefined> {
  if (!Object.prototype.hasOwnProperty.call(dynamicImports, name)) return Promise.resolve(undefined)
  const cached = loadedIcons.get(name)
  if (cached) return cached.promise
  const entry: IconEntry = { promise: dynamicImports[name]().then(module => {
    entry.Icon = module.default
    return module.default
  }).catch(() => {
    loadedIcons.delete(name)
    return undefined
  }) }
  loadedIcons.set(name, entry)
  return entry.promise
}

// 只订阅当前名称的加载结果；切换名称或卸载后忽略旧请求，加载中／失败／未知名称均不补默认图标。
export function useTablerIcon(name?: string | null): TablerIconComponent | undefined {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!name || loadedIcons.get(name)?.Icon || !Object.prototype.hasOwnProperty.call(dynamicImports, name)) return
    let active = true
    void loadTablerIcon(name).then(() => {
      if (active) refresh(value => value + 1)
    })
    return () => { active = false }
  }, [name])
  // 按当前名称读缓存，不能在下一次 effect 执行前短暂显示上一个名称的图标。
  return name ? loadedIcons.get(name)?.Icon : undefined
}

// 共用接口图标渲染入口，尺寸、颜色与无障碍属性由使用位置提供。
export function TablerIcon({ name, ...props }: Omit<IconProps, 'name'> & { name?: string | null }) {
  const Icon = useTablerIcon(name)
  return Icon ? <Icon {...props} /> : null
}
