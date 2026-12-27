// 集中维护 Vite 开发服务的代理前缀和目标地址。
import type { ProxyOptions } from 'vite'

const gateway = 'https://test-maahoapi.meetxp.com'
const clientGateway = 'https://client-gw.mesocial.cn'

const targets = {
  '/mdapi/': 'http://118.25.37.104:8034',
  '/atapi/': gateway,
  '/imgapi/': gateway,
  '/veoapi/': gateway,
  '/api/': gateway,
  '/webapi/': gateway,
  '/wfapi/': gateway,
  '/ws/': gateway,
  '/pub-api/': 'http://bff-muse.mesocial.cn',
  '/agent-api/': clientGateway,
  '/storage/': 'http://storage.docworld.top',
  '/asset/': 'http://asset.docworld.top',
  '/sb-server/': clientGateway,
  '/imagestudio/': clientGateway,
  '/client/': clientGateway,
}

/** 生成开发代理配置，保留后端接口的原始路径前缀。 */
export function createDevProxy(): Record<string, ProxyOptions> {
  return Object.fromEntries(
    Object.entries(targets).map(([prefix, target]) => [
      prefix,
      {
        target,
        changeOrigin: true,
        ...(prefix === '/ws/' ? { ws: true } : {}),
      },
    ]),
  )
}
