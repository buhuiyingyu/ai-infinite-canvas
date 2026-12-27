// 启动隔离 Vite 虚拟入口，以 Edge 验证公共上传组件、真实图片和 WAV 元数据；不访问真实业务服务。
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer, transformWithEsbuild } from 'vite'
import { chromium } from '@playwright/test'

const port = Number(process.env.MEDIA_UPLOAD_SMOKE_PORT || 8896)
const origin = `http://127.0.0.1:${port}`
const moduleId = '\0media-upload-smoke.tsx'
const png = await readFile(new URL('../public/logo.png', import.meta.url))
const output = resolve('artifacts/media-upload-smoke')
const uploads = []
const transfers = []
const queries = []
const assets = new Map()
const failures = []

// 生成标准单声道 PCM WAV，使用浏览器真实读取时长而非篡改 duration 属性。
function wav(seconds) {
  const bytes = 8000 * 2 * seconds
  const buffer = Buffer.alloc(44 + bytes)
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + bytes, 4); buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(8000, 24); buffer.writeUInt32LE(16000, 28); buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34); buffer.write('data', 36); buffer.writeUInt32LE(bytes, 40)
  return buffer
}

const harness = `// 隔离验证公共上传组件，不注册应用路由或持久化业务数据。
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MediaUploader } from '/src/page/components/assets/MediaUploader'
import '/src/styles/tailwind.css'
const formats = { image: { formats: [{ extensions: ['png'], mimeTypes: ['image/png'] }], maxSizeBytes: 1000000 },
  audio: { formats: [{ extensions: ['wav'], mimeTypes: ['audio/wav', 'audio/x-wav'] }], maxDurationMs: 2000 } }
// 同时挂载画布批量和非画布单个场景，成功值仅保留在各自表单状态。
function Harness() {
  const [batch, setBatch] = useState([])
  const [single, setSingle] = useState([])
  return <main className="mx-auto grid w-full max-w-2xl gap-6 p-4">
    <h1 className="text-xl font-semibold">媒体上传组件检查</h1>
    <MediaUploader label="批量媒体" value={batch} onChange={setBatch} policy={{ mode: 'multiple', maxCount: 3, rules: formats }} context={{ canvas_id: 'batch', is_canva: true }} />
    <output data-batch>{batch.length}</output>
    <MediaUploader label="单个图片" value={single} onChange={setSingle} policy={{ mode: 'single', rules: { image: formats.image } }} context={{ canvas_id: 'single', is_canva: false }} />
    <output data-single>{single.length}</output>
  </main>
}
createRoot(document.getElementById('root')).render(<Harness />)
`
const server = await createServer({ mode: 'development', cacheDir: 'node_modules/.vite-media-upload-smoke', server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: false }, plugins: [{
  name: 'media-upload-smoke', enforce: 'pre',
  // 使用虚拟模块验证真实源码，不在产品中新增测试页面。
  resolveId(id) { if (id.endsWith('__media-upload-smoke.tsx')) return moduleId },
  // 仅在本脚本拥有的开发服务中提供测试入口。
  async load(id) {
    if (id === moduleId) return (await transformWithEsbuild(harness, 'media-upload-smoke.tsx', { loader: 'tsx', jsx: 'automatic' })).code
  },
  // Vite 负责注入 React 开发前置代码和转换入口 HTML。
  configureServer(vite) {
    vite.middlewares.use((req, res, next) => {
      if (req.url?.split('?')[0] !== '/design/__media-upload-smoke.html') return next()
      void vite.transformIndexHtml('/design/__media-upload-smoke.html', '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>媒体上传检查</title><body><div id="root"></div><script type="module" src="/design/__media-upload-smoke.tsx"></script></body></html>')
        .then(html => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(html) }).catch(next)
    })
  },
}] })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 1100, height: 950 } })
  await context.addInitScript(() => localStorage.setItem('access_token', 'media-upload-smoke-token'))
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === origin && (url.pathname === '/imagestudio/imgapi/v1/image/async_upload' || url.pathname === '/imagestudio/imgapi/v1/image/upload_result')) {
      assert.equal(request.headers()['x-menu-path'], new URL(page.url()).pathname)
      assert.equal(request.headers().authorization, 'Bearer media-upload-smoke-token')
      if (url.pathname.endsWith('/async_upload')) {
        const body = request.postDataJSON()
        assert.equal(body.source_system, 'MUSE')
        assert.equal(body.is_canva, body.canvas_id === 'batch')
        uploads.push(body)
        assert.equal(body.files.length, body.is_canva ? 2 : 1)
        assert.equal('file_name' in body, false)
        const items = body.files.map(media => {
          const id = `asset-${assets.size + 1}`
          assert.equal('duration' in media, false)
          const contentType = media.file_type === 'audio' ? 'audio/wav' : 'image/png'
          assets.set(id, { ...media, contentType, isCanva: body.is_canva })
          return { ...media, asset_id: id, content_type: contentType, upload_url: `https://upload.example.test/${id}` }
        })
        return route.fulfill({ json: { code: 200, data: { items } } })
      }
      assert.equal(request.method(), 'POST')
      const ids = request.postDataJSON().asset_ids
      queries.push(ids)
      return route.fulfill({ json: { code: 200, data: { items: ids.slice().reverse().map(id => ({ asset_id: id, status: 567,
        http_url: `https://media.example.test/${id}`, thumbnail_http_url: `https://media.example.test/${id}`,
        duration_milliseconds: assets.get(id).duration_milliseconds, duration_seconds: assets.get(id).duration_seconds,
        resolution: assets.get(id).resolution, fps: assets.get(id).fps,
        result_data: assets.get(id).isCanva ? { nodes: [] } : null,
      })) } } })
    }
    if (url.hostname === 'upload.example.test') {
      if (request.method() !== 'OPTIONS') {
        assert.equal(request.method(), 'PUT')
        assert.equal(request.headers().authorization, undefined)
        assert.equal(request.headers()['x-menu-path'], undefined)
        assert.equal(request.headers()['content-type'], assets.get(url.pathname.slice(1)).contentType)
        assert.ok(request.postDataBuffer()?.length)
        transfers.push(url.pathname)
      }
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'PUT, OPTIONS', 'access-control-allow-headers': 'content-type' } })
    }
    if (url.hostname === 'media.example.test') return route.fulfill({ contentType: 'image/png', body: png })
    if (url.origin === origin) return route.continue()
    failures.push(`阻止外部请求：${url.origin}${url.pathname}`)
    return route.abort()
  })
  const page = await context.newPage()
  page.on('pageerror', error => failures.push(error.message))
  await page.goto(`${origin}/design/__media-upload-smoke.html`)
  const batch = page.getByRole('region', { name: '批量媒体' })
  const single = page.getByRole('region', { name: '单个图片' })
  await batch.getByRole('button', { name: '选择多个文件' }).waitFor()
  const image = { name: 'example.PNG', mimeType: 'image/png', buffer: png }
  await batch.locator('input').setInputFiles([image, image, image, image])
  await batch.getByRole('alert').filter({ hasText: '本次选择 4 个' }).waitFor()
  assert.equal(uploads.length, 0)
  await batch.locator('input').setInputFiles([image, { name: 'too-long.wav', mimeType: 'audio/wav', buffer: wav(3) }, { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('text') }])
  await batch.getByRole('alert').filter({ hasText: 'too-long.wav' }).waitFor()
  assert.match(await batch.getByRole('alert').textContent(), /bad.txt/)
  assert.equal(uploads.length, 0)
  await batch.locator('input').setInputFiles([image, { name: 'voice.wav', mimeType: 'audio/wav', buffer: wav(2) }])
  await page.locator('[data-batch]').filter({ hasText: '2' }).waitFor()
  assert.equal(uploads.length, 1)
  assert.deepEqual(queries, [['asset-1', 'asset-2']])
  assert.deepEqual(transfers.slice().sort(), ['/asset-1', '/asset-2'])
  assert.equal(uploads[0].files[0].file_type, 'image')
  assert.equal(uploads[0].files[0].resolution, '1K')
  assert.equal(uploads[0].files[0].duration_milliseconds, null)
  assert.equal(uploads[0].files[0].duration_seconds, null)
  assert.equal(uploads[0].files[1].file_type, 'audio')
  assert.equal(uploads[0].files[1].duration_milliseconds, 2000)
  assert.equal(uploads[0].files[1].duration_seconds, 2)
  assert.equal(uploads[0].files[1].resolution, null)
  assert.equal(uploads[0].files[1].fps, null)
  assert.equal(uploads[0].files[1].width, null)
  assert.equal(uploads[0].files[1].height, null)
  await batch.getByRole('button', { name: '预览图片：example.PNG' }).click()
  await page.getByRole('dialog').waitFor()
  assert.match(await page.getByRole('dialog').locator('img').getAttribute('src'), /media.example.test/)
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await batch.getByRole('button', { name: '预览图片：example.PNG' }).evaluate(element => {
    if (element !== document.activeElement) throw new Error('预览关闭后焦点没有返回原缩略图')
  })
  await mkdir(output, { recursive: true })
  await page.screenshot({ path: resolve(output, 'desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await page.screenshot({ path: resolve(output, 'mobile.png'), fullPage: true })
  await batch.getByRole('button', { name: '删除文件：example.PNG' }).click()
  await page.locator('[data-batch]').filter({ hasText: '1' }).waitFor()
  assert.equal(uploads.length, 1)
  assert.equal(await page.getByRole('button', { name: /批量删除|全部删除|全选/ }).count(), 0)
  await single.locator('input').setInputFiles(image)
  await page.locator('[data-single]').filter({ hasText: '1' }).waitFor()
  assert.equal(uploads.length, 2)
  assert.equal(transfers.length, 3)
  assert.deepEqual(queries, [['asset-1', 'asset-2'], ['asset-3']])
  assert.equal(await single.getByRole('button', { name: '选择文件', exact: true }).isDisabled(), true)
  await single.getByRole('button', { name: '删除文件：example.PNG' }).click()
  assert.equal(await single.getByRole('button', { name: '选择文件', exact: true }).isEnabled(), true)
  assert.deepEqual(failures, [])
  console.log(JSON.stringify({ passed: true, uploads: uploads.length, transfers: transfers.length, queries: queries.length, screenshots: output }))
  await context.close()
} finally {
  await browser?.close()
  await server.close()
}
