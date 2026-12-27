import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

// 使用生产预览和隔离本机测试接口，不调用真实生成服务。
const base = process.env.WEB_BASE || 'http://127.0.0.1:8896/design'
const project = { id: 'size-check', name: '节点尺寸检查', createdAt: '2026-10-14T00:00:00Z', updatedAt: '2026-10-14T00:00:00Z' }
const task = (id, kind, x, y = 60) => ({
  id, nodeType: 'task', kind, name: `${kind}节点`, groupId: null,
  position: { x, y }, size: { width: 1240, height: 900 },
  status: { state: 'idle', progress: 0, runId: null, error: null },
  ports: [], connections: { incoming: [], outgoing: [] },
  inputs: { nodeWidth: 1240, nodeHeight: 900, textManualSized: true },
  content: { selectedResultId: null, results: [] },
  ui: { editor: [], action: [] },
})
const text = task('text-check', 'text', 80)
text.size = { width: 460, height: 360 }
text.inputs.prompt = '长文本内容，用于检查内部滚动和固定尺寸。\n'.repeat(180)
const image = task('image-check', 'image', 600)
image.inputs.imageUrl = `${base}/size-check.svg`
// 旧变体尺寸用于验证其不再影响候选卡片。
image.inputs.variantsBaseWidth = 1200
image.inputs.variantsBaseHeight = 900
image.content = { selectedResultId: 'image-main', results: [
  { id: 'image-main', mediaType: 'image', url: `${base}/size-check.svg`, width: 720, height: 1280 },
  { id: 'image-variant', mediaType: 'image', url: `${base}/size-check.svg?variant=1` },
] }
const video = task('video-check', 'video', 960)
video.inputs.videoUrl = `${base}/size-check.mp4`
video.content = { selectedResultId: 'video-main', results: [{ id: 'video-main', mediaType: 'video', url: video.inputs.videoUrl, width: 1280, height: 720 }] }
const groupedImage = task('grouped-image-check', 'image', 600, 800)
const io = { ...task('io-check', 'input', 1100, 800), nodeType: 'input', size: { width: 104, height: 36 } }
const group = { ...task('group-check', 'group', 560, 780), nodeType: 'group', size: { width: 900, height: 700 }, inputs: { manualSize: true } }
groupedImage.groupId = group.id
groupedImage.position = { x: 30, y: 40 }
const wideVideo = task('wide-video-check', 'video', 1320)
wideVideo.inputs.videoUrl = `${base}/wide-check.webm`
let graph = { format: 'canvas-graph', version: 1, graphId: 'size-flow', revision: 0, name: project.name, maxGroupDepth: 1,
  viewport: { x: 0, y: 0, zoom: 1 }, creationOptions: [], canvasActions: [],
  nodes: [text, image, video, group, groupedImage, io, wideVideo] }
const flow = () => ({ id: 'size-flow', name: project.name, projectId: project.id, ownerType: 'project', ownerId: project.id, createdAt: project.createdAt, updatedAt: project.updatedAt, data: graph })
await mkdir('artifacts/node-size-removal', { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'msedge' })
try {
  const page = await browser.newPage({ viewport: { width: 1780, height: 1160 }, colorScheme: 'dark' })
  // 浏览器生成两段真实 WebM，确保原生排版确实使用了可解码素材的固有比例。
  const samples = await page.evaluate(async () => {
    const record = async (width, height) => {
      const canvas = document.createElement('canvas')
      canvas.width = width; canvas.height = height
      const context = canvas.getContext('2d')
      const stream = canvas.captureStream(10)
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' })
      const chunks = []
      recorder.ondataavailable = event => chunks.push(event.data)
      const finished = new Promise(resolve => recorder.onstop = resolve)
      recorder.start()
      for (let frame = 0; frame < 10; frame += 1) {
        context.fillStyle = frame % 2 ? '#76a9bf' : '#82b7c9'
        context.fillRect(0, 0, width, height)
        stream.getVideoTracks()[0].requestFrame()
        await new Promise(resolve => setTimeout(resolve, 60))
      }
      recorder.stop(); await finished
      stream.getTracks().forEach(track => track.stop())
      return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()))
    }
    const recordValid = async (width, height) => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const sample = await record(width, height)
        if (sample.length > 500) return sample
      }
      throw new Error(`无法录制 ${width}×${height} 的视频样本`)
    }
    return { portrait: await recordValid(180, 320), landscape: await recordValid(320, 180) }
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(base).origin) return route.abort()
    // 媒体夹具属于 /design 应用基址；接口夹具仍使用站点根路径的 /api。
    if (url.pathname === `${new URL(base).pathname}/size-check.svg`) {
      const [w, h] = url.searchParams.has('variant') ? [720, 1280] : [1280, 720]
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#86b8bf"/></svg>` })
    }
    if (url.pathname === `${new URL(base).pathname}/size-check.mp4`) return route.fulfill({ contentType: 'video/webm', body: Buffer.from(samples.portrait) })
    if (url.pathname === `${new URL(base).pathname}/wide-check.webm`) return route.fulfill({ contentType: 'video/webm', body: Buffer.from(samples.landscape) })
    if (url.pathname === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [project], nextCursor: null } } })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (url.pathname === '/api/flows/size-flow') return route.fulfill({ json: flow() })
    if (url.pathname === '/api/flows' && route.request().method() === 'POST') {
      graph = route.request().postDataJSON().data
      return route.fulfill({ json: flow() })
    }
    if (url.pathname === '/api/flows') return route.fulfill({ json: [flow()] })
    return route.fulfill({ json: [] })
  })
  await installAuthSmokeFixture(page)
  await page.goto(`${base}/studio?projectId=${project.id}&flowId=size-flow&ownerType=project&ownerId=${project.id}`)
  await page.locator('.react-flow__node').nth(5).waitFor()
  try {
    await page.waitForFunction(() => [...document.querySelectorAll('video')].length === 2 && [...document.querySelectorAll('video')].every(video => video.readyState >= 1), null, { timeout: 10000 })
  } catch (error) {
    console.log({ samples: [samples.portrait.length, samples.landscape.length], videos: await page.locator('video').evaluateAll(elements => elements.map(video => ({ src: video.currentSrc, ready: video.readyState, error: video.error?.message }))), errors })
    throw error
  }
  await page.waitForTimeout(200)
  const size = id => page.locator(`.react-flow__node[data-id="${id}"]`).evaluate(el => ({ w: el.offsetWidth, h: el.offsetHeight }))
  assert.deepEqual(await size(text.id), { w: 460, h: 360 })
  assert.deepEqual(await size(image.id), { w: 320, h: 213 })
  assert.equal((await size(video.id)).w, 320)
  assert.ok(Math.abs((await size(video.id)).h - (40 + 308 * 1600 / 900)) < 1)
  assert.deepEqual(await size(groupedImage.id), { w: 320, h: 360 })
  for (const id of [text.id, image.id, video.id, groupedImage.id, io.id, group.id]) {
    await page.locator(`.react-flow__node[data-id="${id}"]`).click({ position: { x: 10, y: 10 }, force: true })
    assert.equal(await page.locator('.react-flow__resize-control, .tc-group-node__resize-handle').count(), id === text.id ? 1 : 0)
  }
  for (const [id, label] of [[image.id, '720 × 1280'], [video.id, '1280 × 720']]) {
    const node = page.locator(`.react-flow__node[data-id="${id}"]`)
    assert.equal(await node.locator('.tc-task-node__dimensions').innerText(), label)
    const bounds = await node.evaluate(el => {
      const header = el.querySelector('.tc-task-node__header').getBoundingClientRect()
      const media = el.querySelector('img, video').getBoundingClientRect()
      return { headerBottom: header.bottom, mediaTop: media.top }
    })
    assert.ok(bounds.headerBottom <= bounds.mediaTop + 1)
  }
  assert.equal(await page.locator('.react-flow__node[data-id="edit-check"] .tc-task-node__dimensions').count(), 0)
  assert.equal(await page.locator('.video-content-header, .video-content-title').count(), 0)
  assert.deepEqual(await size(wideVideo.id), { w: 320, h: 213 })
  assert.equal(await page.locator('.react-flow__node[data-id="wide-video-check"] .tc-task-node__dimensions').count(), 0)
  for (const id of [image.id, video.id, wideVideo.id]) {
    const bounds = await page.locator(`.react-flow__node[data-id="${id}"]`).evaluate(el => {
      const media = el.querySelector('img, video')
      return { node: el.offsetHeight, media: media.offsetHeight, parent: media.parentElement.offsetHeight }
    })
    assert.equal(bounds.parent, bounds.media)
    assert.equal(bounds.node, bounds.media + 40)
  }
  const imageNode = page.locator('.react-flow__node[data-id="image-check"]')
  assert.equal(await imageNode.locator('[aria-label*="采纳"], [aria-label*="上传图片"]').count(), 0)
  assert.equal(await page.locator('.react-flow__node[data-id="video-check"] [aria-label*="采纳"], .react-flow__node[data-id="video-check"] [aria-label*="上传视频"]').count(), 0)
  await imageNode.click({ position: { x: 10, y: 10 } })
  const name = imageNode.locator('.tc-task-node__header [role="button"]')
  assert.equal(await imageNode.getByRole('button', { name: '编辑节点名称' }).count(), 0)
  await name.press('Enter')
  const nameInput = imageNode.getByRole('textbox', { name: '节点名称', exact: true })
  await nameInput.fill('取消的名称')
  await nameInput.press('Escape')
  assert.equal(await name.innerText(), image.name)
  await name.press('F2')
  assert.equal(await nameInput.count(), 0)
  await name.dblclick()
  await nameInput.fill('重命名后的图片节点')
  await nameInput.press('Enter')
  assert.equal(await name.innerText(), '重命名后的图片节点')
  const variantToggle = page.locator('.task-node-image__variants-toggle')
  await variantToggle.click()
  const variant = page.locator('.task-node-image__variant')
  await page.waitForFunction(() => {
    const image = document.querySelector('.task-node-image__variant img')
    return image?.complete && !image.src.startsWith('data:image/gif')
  }, null, { timeout: 10000 })
  assert.deepEqual(await variant.evaluate(el => ({ w: el.offsetWidth, h: el.offsetHeight })), { w: 320, h: 567 })
  assert.deepEqual(await size(image.id), { w: 320, h: 213 })
  await variant.click()
  await page.waitForTimeout(150)
  assert.ok(Math.abs((await size(image.id)).h - (40 + 308 * 1280 / 720)) < 1)
  assert.equal(await imageNode.locator('.tc-task-node__dimensions').count(), 0)
  await variantToggle.click()
  await page.locator('.task-node-image__variant').click()
  await page.waitForTimeout(150)
  assert.deepEqual(await size(image.id), { w: 320, h: 213 })
  const preview = page.locator('.tc-task-node__text-preview')
  assert.equal(await preview.evaluate(el => el.scrollHeight > el.clientHeight), true)
  await preview.click({ position: { x: 50, y: 50 } })
  // 当前文本预览通过双击进入 TipTap 编辑，不再展示独立的“编辑文本”按钮。
  await preview.dblclick({ position: { x: 50, y: 50 } })
  const editor = page.locator('.tiptap[contenteditable=true]')
  await editor.waitFor()
  assert.equal(await page.locator('.react-flow__resize-control').count(), 0)
  await editor.fill('编辑后文本\n'.repeat(600))
  // 当前富文本编辑器通过 Ctrl+Enter 提交，不再展示独立的“完成”按钮。
  await editor.press('Control+Enter')
  assert.deepEqual(await size(text.id), { w: 460, h: 360 })
  const resizeText = async (width, height) => {
    const handle = page.locator('.react-flow__resize-control')
    const bounds = await handle.boundingBox()
    const current = await size(text.id)
    const zoom = await page.locator('.react-flow__viewport').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
    await page.mouse.down()
    await page.mouse.move(bounds.x + bounds.width / 2 + (width - current.w) * zoom, bounds.y + bounds.height / 2 + (height - current.h) * zoom, { steps: 12 })
    await page.mouse.up()
    await page.waitForTimeout(100)
  }
  await resizeText(620, 440)
  assert.deepEqual(await size(text.id), { w: 620, h: 440 })
  // 首次拖拽已覆盖指针缩放；最小尺寸用调整柄键盘操作核对，避免第二次拖拽受画布平移影响。
  const minimumHandle = page.getByRole('button', { name: '调整文本节点大小', exact: true })
  await minimumHandle.focus()
  for (let step = 0; step < 25; step += 1) await minimumHandle.press('ArrowLeft')
  for (let step = 0; step < 20; step += 1) await minimumHandle.press('ArrowUp')
  assert.deepEqual(await size(text.id), { w: 280, h: 180 })
  await page.getByRole('button', { name: '缩小', exact: true }).click()
  await page.waitForTimeout(250)
  await resizeText(620, 440)
  // 画布启用 16 单位网格吸附，目标与结果可有小幅差异；保存须原样恢复实际结果。
  const resizedText = await size(text.id)
  assert.ok(Math.abs(resizedText.w - 620) <= 16 && Math.abs(resizedText.h - 440) <= 16)
  const resizeHandle = page.getByRole('button', { name: '调整文本节点大小', exact: true })
  await resizeHandle.focus()
  await resizeHandle.press('ArrowRight')
  assert.deepEqual(await size(text.id), { w: resizedText.w + 16, h: resizedText.h })
  await resizeHandle.press('ArrowLeft')
  assert.deepEqual(await size(text.id), resizedText)
  await page.evaluate(async () => {
    if (typeof window.silentSaveProject !== 'function') throw new Error('画布静默保存入口不可用')
    await window.silentSaveProject()
  })
  assert.equal(graph.nodes.find(n => n.id === image.id).name, '重命名后的图片节点')
  assert.equal(graph.nodes.find(n => n.id === image.id).inputs.naturalWidth, undefined)
  assert.equal(graph.nodes.find(n => n.id === video.id).inputs.naturalWidth, undefined)
  assert.equal(graph.nodes.find(n => n.id === image.id).inputs.variantsBaseWidth, 1200)
  assert.equal(graph.nodes.find(n => n.id === image.id).inputs.variantsBaseHeight, 900)
  await page.getByRole('button', { name: '自适应画布' }).click()
  await page.waitForTimeout(350)
  for (const node of graph.nodes) {
    const actual = await size(node.id)
    assert.ok(Math.abs(node.size.width - actual.w) < 1)
    assert.ok(Math.abs(node.size.height - actual.h) < 1)
  }
  await page.reload()
  await preview.waitFor()
  await page.waitForFunction(() => [...document.querySelectorAll('video')].every(video => video.readyState >= 1))
  await page.waitForTimeout(200)
  assert.deepEqual(await size(text.id), resizedText)
  assert.equal((await size(video.id)).w, 320)
  assert.ok(Math.abs((await size(video.id)).h - (40 + 308 * 1600 / 900)) < 1)
  assert.equal(await page.locator('.react-flow__resize-control').count(), 0)
  const groupSize = await size(group.id)
  assert.ok(groupSize.w < 900 && groupSize.h < 700)
  for (const id of [image.id, groupedImage.id]) {
    const frame = page.locator(`.react-flow__node[data-id="${id}"] .task-node-image__frame`)
    assert.ok(await frame.evaluate(el => el.offsetHeight) >= 173)
  }
  await page.locator('video').evaluateAll(async videos => {
    await Promise.all(videos.map(async video => {
      await video.play()
      await new Promise(resolve => setTimeout(resolve, 150))
      video.pause()
      if (video.currentTime <= 0) throw new Error('测试视频未实际推进播放时间')
    }))
  })
  await page.screenshot({ path: 'artifacts/node-size-removal/desktop.png' })
  await page.route('**/size-check.svg', route => route.fulfill({ status: 404 }))
  await page.reload()
  await page.locator('.task-node-image__overlay').filter({ hasText: '资源不可用' }).waitFor({ state: 'visible' })
  assert.deepEqual(errors, [])
  console.log('通过：名称与尺寸标题、图片／视频无采纳上传按钮、原生素材比例与父 DOM 紧贴、schema 尺寸文字与结果切换、无尺寸视频及真实 WebM 解码/播放、图片失败提示、仅文本显示调整柄、文本拖拽与最小尺寸、编辑时隐藏调整柄、文本编辑滚动、分组包围、旧变体尺寸无效及保存重载；无页面异常。')
} finally {
  await browser.close()
}
