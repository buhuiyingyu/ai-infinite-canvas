// 使用隔离接口验证项目入口、操作区草稿、媒体差量、UUID 组保存加载、删除零查询与项目改名回读。
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

const base = process.env.WEB_BASE || 'http://127.0.0.1:8911/design'
const origin = new URL(base).origin
const projectId = 'project-card'
const flowId = 'flow-card'
const sessionId = 'session-card'
const createdAt = '2026-11-12T00:00:00Z'
const groupTemplate = { id: '', version: 0, nodeType: 'group', kind: 'group', source: '', name: '',
  position: { x: null, y: null }, size: { width: null, height: null } }
const browser = await chromium.launch({ channel: 'msedge', headless: true })

// 分别构造原始目标和对照节点；对照节点不能从保存后的目标复制，以免夹具掩盖误写。
function flowSnapshot(boundSessionId, projectName, version, withNode, canvasVersion, savedNode, withUnchangedNode = false, nodeKind = 'text') {
  const initial = { id: 'rename-node', version: 0, nodeType: 'task', kind: nodeKind, name: '自动保存位置验证', groupId: null,
    position: { x: 120, y: 180 }, size: nodeKind === 'text' ? { width: 240, height: 180 } : { width: 320, height: 360 },
    status: { state: 'idle', jobId: null, error: null },
    connections: { incoming: [], outgoing: [] }, inputs: {}, content: { selectedResultId: null, results: [] } }
  const node = savedNode || initial
  const unchanged = { ...initial, id: 'unchanged-node', version: 5, name: '未改动节点', position: { x: 650, y: 180 },
    kind: nodeKind === 'image' ? 'video' : nodeKind === 'video' ? 'image' : 'text' }
  const nodeList = [
    ...(withNode ? [{ nodeId: node.id, flowId, name: node.name, data: { nodes: [node] } }] : []),
    ...(withUnchangedNode ? [{ nodeId: unchanged.id, flowId, name: unchanged.name, data: { nodes: [unchanged] } }] : []),
  ]
  return { flowId, projectData: { id: projectId, name: projectName, version }, name: '画布 1', version: canvasVersion,
    flowList: [{ flowId, name: '画布 1', version: canvasVersion }], sessionList: boundSessionId ? [{ sessionId: boundSessionId, name: '新会话', version: 0 }] : [],
    nodeList, createdAt, updatedAt: createdAt }
}

// 通过真实关闭按钮移除已检查的提示，避免顶层通知遮挡后续项目名称点击。
async function dismissToast(page, message) {
  const item = page.locator('[data-sonner-toast]').filter({ hasText: message })
  if (!await item.count()) return
  await item.locator('[data-close-button]').click()
  await expect(item).toHaveCount(0)
}

try {
  for (const scenarioName of ['home', 'projects', 'empty-session', 'reuse-without-url', 'create-home', 'legacy-link', 'invalid-card', 'rename', 'rename-image', 'rename-video', 'group']) {
    const scenario = scenarioName.startsWith('rename-') ? 'rename' : scenarioName
    const nodeKind = scenarioName === 'rename-image' ? 'image' : scenarioName === 'rename-video' ? 'video' : 'text'
    const context = await browser.newContext()
    const page = await context.newPage()
    const pageErrors = []
    const reads = { flow: 0, details: 0, list: 0, session: 0, bind: 0, preset: 0, history: [], sessionPaths: [] }
    let projectName = '卡片项目'
    let projectVersion = scenario === 'rename' ? 4 : 0
    let canvasVersion = 0
    let savedNode = null
    let nodeDeleted = false
    let nodeDeleteCount = 0
    let failRename = false
    let failFlowReadAfter = 0
    const writes = []
    let nodeSaveCount = 0
    let metadataSaveCount = 0
    let groupCards = flowSnapshot(sessionId, projectName, 0, true, 0, null, true, 'image').nodeList
    if (scenario === 'group') {
      const portrait = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="800"><rect width="400" height="800" fill="#93c5fd"/></svg>')}`
      groupCards[0].data.nodes[0].content = { selectedResultId: 'portrait', results: [
        { id: 'portrait', mediaType: 'image', thumbnailUrl: portrait, width: null, height: null },
      ] }
    }
    const groupWrites = []
    let boundSessionId = scenario === 'empty-session' || scenario === 'create-home' ? '' : sessionId
    const listedSessionId = scenario === 'empty-session' || scenario === 'invalid-card' ? '' : sessionId
    const listItem = { id: projectId, name: '卡片项目', version: 0, coverView: null, coverAssetId: null, coverUrl: null,
      createdAt, updatedAt: createdAt, flowData: scenario === 'invalid-card' ? [] :
        [{ flowId, flowName: '画布 1', version: 0, sessionList: listedSessionId ? [{ sessionId: listedSessionId, name: '新会话' }] : [] }] }
    page.on('pageerror', error => pageErrors.push(error.message))
    // 改名场景收起左侧对话，避免其遮挡用于拖动验证的节点。
    await page.addInitScript(mode => localStorage.setItem('canvas.aiChat.layoutPreference.v1', JSON.stringify({ mode, expandedWidthPx: 480 })), scenario === 'rename' || scenario === 'group' ? 'compact' : 'expanded')
    await page.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      const path = url.pathname
      // 文本节点挂载时也不得调用已删除的节点预设接口。
      if (path.endsWith('/ai/node-presets')) {
        reads.preset++
        return route.fulfill({ status: 404, json: { message: '旧节点预设接口已删除' } })
      }
      if (path === '/asset/v1/projects/page') {
        reads.list++
        return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [listItem], nextCursor: null } } })
      }
      if (path === `/asset/v1/projects/${projectId}` && request.method() === 'PUT') {
        const input = request.postDataJSON()
        assert.deepEqual(Object.keys(input).sort(), ['name', 'operationId', 'version'])
        assert.equal(input.version, projectVersion)
        writes.push(input)
        if (failRename) { failRename = false; return route.fulfill({ status: 503, json: { message: '隔离改名失败' } }) }
        projectName = input.name
        projectVersion += 7
        return route.fulfill({ json: { code: 200, message: '请求成功' } })
      }
      if (path === `/asset/v1/projects/${projectId}`) {
        reads.details++
        return route.fulfill({ json: { code: 200, message: '请求成功', data: {
          id: projectId, name: '卡片项目', version: 0, createdAt, updatedAt: createdAt,
          flows: { items: [{ flowId, projectId, name: '画布 1', version: 0, createdAt, updatedAt: createdAt,
            sessions: { items: [{ sessionId, name: '新会话', version: 0, createdAt, updatedAt: createdAt }] } }] },
        } } })
      }
      if (path === '/asset/v1/projects' && request.method() === 'POST') return route.fulfill({ json: { code: 200, message: '请求成功', data: {
        id: projectId, name: '卡片项目', version: 0, createdAt, operationId: request.postDataJSON().operationId,
        flowData: [{ flowId, flowName: '画布 1', version: 0, sessionList: [] }],
      } } })
      if (path === `/asset/v1/flows/${flowId}` && request.method() === 'GET') {
        reads.flow++
        if (failFlowReadAfter && --failFlowReadAfter === 0) return route.fulfill({ status: 503, json: { message: '隔离回读失败' } })
        if (scenario === 'group') return route.fulfill({ json: { code: 200, data: {
          ...flowSnapshot(boundSessionId, projectName, projectVersion, false, canvasVersion, null), nodeList: groupCards,
        } } })
        return route.fulfill({ json: { code: 200, message: '请求成功', data: flowSnapshot(boundSessionId, projectName, projectVersion, scenario === 'rename' && !nodeDeleted, canvasVersion, savedNode, scenario === 'rename', nodeKind) } })
      }
      if (path === `/asset/v1/flows/${flowId}/nodes/save`) {
        nodeSaveCount++
        const body = request.postDataJSON()
        if (scenario === 'group') {
          groupWrites.push(structuredClone(body))
          const originalMemberIds = groupCards.flatMap(card => card.data.nodes.map(node => node.id)).sort()
          const previous = new Map(groupCards.flatMap(card => [...(card.data.groupData ? [card.data.groupData] : []), ...card.data.nodes]).map(node => [node.id, node]))
          const items = []
          for (const card of body.nodeList) {
            if (card.data.groupData) {
              const group = card.data.groupData
              assert.match(group.id, /^[0-9a-f-]{36}$/)
              assert.equal(Object.prototype.hasOwnProperty.call(group, 'groupId'), false)
              assert.equal(card.nodeId, group.id)
              assert.deepEqual(Object.keys(group).sort(), Object.keys(groupTemplate).sort())
              assert.deepEqual(card.data.nodes.map(node => node.groupId), [group.id, group.id])
            }
            for (const node of [...(card.data.groupData ? [card.data.groupData] : []), ...card.data.nodes]) {
              assert.equal(node.version, previous.get(node.id)?.version ?? 0, '组和成员请求均不自增版本')
              node.version += 7
              items.push({ nodeId: node.id, version: node.version, isDeleted: false })
            }
          }
          for (const removed of body.removeGroups ?? []) {
            assert.equal(removed.version, previous.get(removed.id).version)
            items.push({ nodeId: removed.id, version: removed.version, isDeleted: true })
          }
          const replacedIds = new Set([...body.nodeList.flatMap(card => [card.nodeId, ...card.data.nodes.map(node => node.id)]), ...(body.removeGroups ?? []).map(group => group.id)])
          groupCards = [...groupCards.filter(card => !replacedIds.has(card.nodeId)), ...body.nodeList.map(card => ({ ...card, flowId, name: card.data.groupData?.name ?? card.data.nodes[0].name }))]
          assert.deepEqual(groupCards.flatMap(card => card.data.nodes.map(node => node.id)).sort(), originalMemberIds)
          canvasVersion++
          return route.fulfill({ json: { code: 200, data: { operationId: body.operationId, flowId, items: items.reverse() } } })
        }
        assert.deepEqual(body.nodeList.map(card => card.nodeId), ['rename-node'], '未变化的普通节点不进入保存请求')
        const submittedNode = body.nodeList[0].data.nodes[0]
        assert.equal(submittedNode.version, savedNode?.version ?? 0, 'save 传入当前版本，不在前端加一')
        // 模拟后端独立生成版本，使用非连续值验证前端不能猜测加一。
        savedNode = { ...submittedNode, version: (savedNode?.version ?? 0) + 7 }
        assert.deepEqual(savedNode.size, nodeKind === 'text' ? { width: 240, height: 180 } : { width: 320, height: 360 }, '仅拖动位置时不得保存 DOM 测量尺寸')
        canvasVersion++
        return route.fulfill({ json: { code: 200, message: '请求成功', data: { operationId: body.operationId, flowId,
          items: [{ nodeId: savedNode.id, version: savedNode.version, isDeleted: false }] } } })
      }
      if (path === `/asset/v1/flows/${flowId}/nodes/delete`) {
        const body = request.postDataJSON()
        assert.deepEqual(body.nodes, [{ nodeId: savedNode.id, version: savedNode.version }], '删除请求携带已读节点版本')
        assert.equal(typeof body.operationId, 'string')
        nodeDeleteCount++
        nodeDeleted = true
        canvasVersion++
        return route.fulfill({ json: { code: 200, data: { operationId: body.operationId, flowId,
          items: [{ nodeId: savedNode.id, version: savedNode.version, isDeleted: true }] } } })
      }
      if (path === `/asset/v1/flows/${flowId}/metadata`) {
        metadataSaveCount++
        const body = request.postDataJSON()
        assert.equal('viewport' in body, false, '画布元数据写入不携带视口')
        assert.equal(body.version, canvasVersion + 1)
        canvasVersion++
        return route.fulfill({ json: { code: 200, data: { operationId: body.operationId, flowId, items: [], version: canvasVersion } } })
      }
      if (path === `/asset/v1/flows/${flowId}/sessions/bind`) {
        reads.bind++
        const body = request.postDataJSON()
        assert.equal(body.sessionId, sessionId)
        boundSessionId = body.sessionId
        return route.fulfill({ json: { code: 200, message: '请求成功', data: { flowId, sessionId, operationId: body.operationId, name: '新会话', version: 0 } } })
      }
      if (path === '/agent-api/v1/agent/session') {
        reads.session++
        reads.sessionPaths.push(new URL(page.url()).pathname)
        return route.fulfill({ json: { code: 200, data: { session_id: sessionId } } })
      }
      if (path === '/agent-api/v1/agent/canvas/memory/context') {
        reads.history.push(request.postDataJSON().sessionId)
        return route.fulfill({ json: { code: 200, data: { items: [], nextCursor: null, hasMore: false, total: null, activeRun: null } } })
      }
      if (path.startsWith('/api/projects/')) reads.details++
      if (scenario === 'group' && path === '/imagestudio/imgapi/v1/canvas/config/node-templates') return route.fulfill({ json: { code: 200, data: { templates: { group: { groupData: groupTemplate, nodes: [] } } } } })
      if (scenario === 'group' && path === '/imagestudio/imgapi/v1/canvas/config') return route.fulfill({ json: { code: 200, data: {
        version: 'test', generated_at: '', node_types: ['image', 'video'].map(id => ({ id, name: id, description: '', icon: '', canvas_available: true,
          default_model: null, default_capability: null, model_list: [], slots: { try: [], toolbar: [] } })),
        capabilities: [], actions: [], selection_slots: { nodes: [], groups: [], single_group: [] }, connection_rules: [],
      } } })
      if (path === '/imagestudio/imgapi/v1/canvas/config/models') return route.fulfill({ json: { code: 200, data: { models: [] } } })
      if (path.startsWith('/imagestudio/')) return route.fulfill({ status: 503, json: { message: '隔离夹具不提供画布配置' } })
      if (path.startsWith('/api/') || path.startsWith('/agent-api/') || path.startsWith('/asset/')) return route.fulfill({ json: [] })
      return route.continue()
    })
    await installAuthSmokeFixture(page)
    await page.goto(`${base}/${scenario === 'projects' || scenario === 'invalid-card' ? 'projects' : ''}`)
    if (scenario === 'reuse-without-url' || scenario === 'rename' || scenario === 'group') {
      await page.goto(`${base}/studio?projectId=${projectId}&flowId=${flowId}`)
    } else if (scenario === 'legacy-link') {
      await page.goto(`${base}/projects/${projectId}`)
    } else if (scenario === 'create-home') {
      await page.getByRole('button', { name: '新建项目', exact: true }).first().click()
      const dialog = page.getByRole('dialog', { name: '新建项目', exact: true })
      await dialog.getByRole('textbox').fill('卡片项目')
      await dialog.getByRole('button', { name: '创建项目', exact: true }).click()
      await expect.poll(() => new URL(page.url()).pathname).toBe('/design/studio')
    } else {
      const card = page.locator(scenario === 'projects' || scenario === 'invalid-card' ? '.tc-pm__project-link' : '.workspace-home__project')
      if (scenario !== 'invalid-card') assert.equal(new URL(await card.getAttribute('href'), base).searchParams.has('sessionId'), false, '卡片只能传项目和画布 ID')
      await card.click()
    }
    if (scenario === 'invalid-card') {
      assert.equal(new URL(page.url()).pathname, '/design/projects')
      assert.equal(reads.flow, 0)
      await page.goto(`${base}/studio?projectId=${projectId}`)
      await expect(page.getByRole('alert')).toContainText('画布地址缺少有效的项目或画布标识')
      assert.equal(reads.flow, 0, '缺少 flowId 时不得请求画布')
    } else {
      await expect.poll(() => new URL(page.url()).searchParams.get('sessionId')).toBe(sessionId)
      await expect.poll(() => reads.history.length).toBeGreaterThan(0)
      assert.equal(reads.flow, 1, '补齐 sessionId 不应重读画布')
      assert.equal(reads.details, scenario === 'legacy-link' ? 1 : 0, '只有旧链接需要项目详情定位画布')
      const needsBinding = scenario === 'empty-session' || scenario === 'create-home'
      assert.equal(reads.session, needsBinding ? 1 : 0)
      assert.equal(reads.bind, needsBinding ? 1 : 0)
      if (needsBinding) assert.deepEqual(reads.sessionPaths, ['/design/studio'], '会话必须在进入 Studio 后申请')
      if (['home', 'projects', 'empty-session'].includes(scenario)) {
        const routeProject = await page.evaluate(() => window.history.state?.usr?.project)
        assert.equal(routeProject.version, 0, '路由直接携带项目 version')
        assert.equal('revision' in routeProject, false, '路由不得保留旧业务版本字段')
      }
      await page.reload()
      await expect.poll(() => reads.history.length).toBeGreaterThan(1)
      assert.equal(reads.flow, 2, '刷新只重新加载一次画布')
      assert.equal(reads.session, needsBinding ? 1 : 0, '刷新不重复申请会话')
      assert.equal(reads.bind, needsBinding ? 1 : 0, '刷新不重复绑定会话')
    }
    if (scenario === 'group') {
      const first = page.locator('.react-flow__node[data-id="rename-node"]')
      await expect(first).toBeVisible()
      // 图片解码后的外框是框选与打组的共同尺寸依据，结果宽高故意保持 null。
      await expect.poll(() => first.locator('.task-node-image__frame img').evaluate(image => image.naturalHeight)).toBe(800)
      await first.click({ position: { x: 30, y: 12 } })
      await page.keyboard.press('Control+a')
      await page.keyboard.press('Control+g')
      await expect(page.locator('.react-flow__node-groupNode')).toHaveCount(1)
      // 读取真实 DOM 外框，确认竖图没有越过组线框下边界。
      const portraitGap = async () => {
        const groupBox = await page.locator('.react-flow__node-groupNode .tc-group-node__shell').boundingBox()
        const imageBox = await first.locator('.tc-task-node').boundingBox()
        return groupBox && imageBox ? groupBox.y + groupBox.height - imageBox.y - imageBox.height : -1
      }
      await expect(first.locator('.task-node-image__frame img')).toBeVisible()
      await expect.poll(() => first.locator('.task-node-image__frame img').evaluate(image => image.naturalHeight)).toBe(800)
      await expect.poll(portraitGap).toBeGreaterThan(0)
      const status = page.getByRole('toolbar', { name: '画布操作' }).getByRole('status')
      await expect.poll(() => nodeSaveCount).toBe(1)
      await expect(status).toHaveCount(0)
      await page.waitForTimeout(800)
      const renderedGroupSize = await page.locator('.react-flow__node-groupNode').evaluate(node => ({
        width: Number.parseFloat(node.style.width), height: Number.parseFloat(node.style.height),
      }))
      assert.deepEqual(groupCards[0].data.groupData.size, renderedGroupSize, '打组即保存当前可见组框尺寸')
      assert.ok(groupCards[0].data.groupData.size.height > 680, '结果尺寸缺失时仍保存包住竖图的组高度')
      assert.equal(nodeSaveCount, 1, '打组回执不产生重复保存')
      assert.equal(reads.flow, 3, '打组后只查询一次')
      const groupId = groupCards[0].nodeId
      await page.reload()
      await expect(page.locator(`.react-flow__node[data-id="${groupId}"]`)).toBeVisible()
      await expect(first).toBeVisible()
      await expect.poll(portraitGap).toBeGreaterThan(0)
      await page.waitForTimeout(800)
      assert.equal(nodeSaveCount, 1, '重新加载组不产生保存')
      // 组内移动另一个成员后，组框仍须覆盖已解码竖图，并将当前外框写入本次组包。
      const second = page.locator('.react-flow__node[data-id="unchanged-node"]')
      const secondBox = await second.boundingBox()
      assert.ok(secondBox)
      await page.mouse.move(secondBox.x + 30, secondBox.y + 12)
      await page.mouse.down()
      await page.mouse.move(secondBox.x + 70, secondBox.y + 52, { steps: 12 })
      await page.mouse.up()
      await expect.poll(portraitGap).toBeGreaterThan(0)
      await expect.poll(() => nodeSaveCount).toBe(2)
      await expect(status).toHaveCount(0)
      const movedGroupSize = await page.locator('.react-flow__node-groupNode').evaluate(node => ({
        width: Number.parseFloat(node.style.width), height: Number.parseFloat(node.style.height),
      }))
      assert.deepEqual(groupWrites.at(-1).nodeList[0].data.groupData.size, movedGroupSize, '组内拖动保存当前组框尺寸')
      assert.ok(movedGroupSize.height > 680, '组内拖动后仍包住已解码竖图')
      // 卡片中心移出原组，但仍有可见重叠时必须留组；目标位置按拖拽前的组框计算。
      const groupBeforePartial = await page.locator('.react-flow__node-groupNode .tc-group-node__shell').boundingBox()
      const cardBeforePartial = await second.boundingBox()
      assert.ok(groupBeforePartial && cardBeforePartial)
      const overlap = 20
      assert.ok(cardBeforePartial.width > overlap * 2)
      const moveX = groupBeforePartial.x + groupBeforePartial.width - overlap - cardBeforePartial.x
      await page.mouse.move(cardBeforePartial.x + 30, cardBeforePartial.y + 12)
      await page.mouse.down()
      await page.mouse.move(cardBeforePartial.x + 30 + moveX, cardBeforePartial.y + 12, { steps: 18 })
      await page.mouse.up()
      await expect(page.locator('.react-flow__node-groupNode')).toHaveCount(1)
      await expect.poll(() => nodeSaveCount).toBe(3)
      assert.equal(groupWrites.at(-1).nodeList[0].data.nodes.find(node => node.id === 'unchanged-node')?.groupId,
        groupId, '部分出界的成员仍属于原组')
      await expect.poll(portraitGap).toBeGreaterThan(0)
      await first.click({ position: { x: 30, y: 12 } })
      await page.keyboard.press('Control+a')
      await page.keyboard.press('Control+Shift+g')
      await expect(page.locator('.react-flow__node-groupNode')).toHaveCount(0)
      await expect.poll(() => nodeSaveCount).toBe(4)
      await expect(status).toHaveCount(0)
      await page.waitForTimeout(800)
      assert.equal(nodeSaveCount, 4, '解组回执不产生重复保存')
      assert.equal(reads.flow, 7, '解组后只查询一次')
      assert.equal(nodeDeleteCount, 0, '解组只走 save/removeGroups')
      assert.ok(groupCards.every(card => !card.data.groupData && card.data.nodes[0].groupId === null))

      // 加载两个带手动留白的大组，真实拖动 A，验证 B 不会被全局自动包围连带保存。
      const members = groupCards.flatMap(card => card.data.nodes)
      const groupIds = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']
      groupCards = groupIds.map((id, index) => ({ nodeId: id, flowId, name: `多组 ${index + 1}`, data: {
        groupData: { ...groupTemplate, id, version: 5, name: `多组 ${index + 1}`,
          position: { x: 100 + index * 1800, y: 100 }, size: { width: 1400, height: 900 } },
        nodes: members.map((node, n) => ({ ...structuredClone(node), id: index ? `control-${n}` : node.id,
          groupId: id, position: { x: 20 + n * 400, y: 20 } })),
      } }))
      const untouchedGroup = structuredClone(groupCards[1])
      await page.reload()
      const groupRoot = page.locator(`.react-flow__node[data-id="${groupIds[0]}"]`)
      await expect(groupRoot).toBeVisible()
      await page.waitForTimeout(800)
      assert.equal(nodeSaveCount, 4, '多组加载和 DOM 测量不保存')
      const readsBeforeMove = reads.flow
      const handle = groupRoot.locator('[title="拖这里移动组"]')
      const box = await handle.boundingBox()
      assert.ok(box)
      await page.mouse.move(box.x + 40, box.y + 10)
      await page.mouse.down()
      await page.mouse.move(box.x + 110, box.y + 60, { steps: 12 })
      await page.mouse.up()
      await expect.poll(() => nodeSaveCount).toBe(5)
      await expect(status).toHaveCount(0)
      await page.waitForTimeout(800)
      assert.equal(nodeSaveCount, 5, '拖组回执与查询不重复保存')
      assert.equal(reads.flow, readsBeforeMove + 1)
      assert.deepEqual(groupWrites.at(-1).nodeList.map(card => card.nodeId), [groupIds[0]])
      assert.deepEqual(groupWrites.at(-1).nodeList[0].data.groupData.size, { width: 1400, height: 900 })
      assert.deepEqual(groupCards.find(card => card.nodeId === groupIds[1]), untouchedGroup)
    }
    if (scenario === 'rename') {
      const nav = page.getByRole('toolbar', { name: '画布导航' })
      const input = nav.getByRole('textbox', { name: '项目名称' })
      const node = page.locator('.react-flow__node[data-id="rename-node"]')
      await expect(node).toBeVisible()
      await expect(page.locator('.react-flow__node[data-id="unchanged-node"]')).toBeVisible()
      await page.waitForTimeout(800)
      const canvasToolbar = page.getByRole('toolbar', { name: '画布操作' })
      await canvasToolbar.getByRole('button', { name: '添加节点' }).click()
      await expect(page.locator('.add-node-panel')).toBeVisible()
      await canvasToolbar.getByRole('button', { name: '添加节点' }).click()
      await page.waitForTimeout(800)
      assert.equal(nodeSaveCount, 0, '加载画布与打开面板不保存节点')
      assert.equal(metadataSaveCount, 0, '加载画布与打开面板不保存画布元数据')
      if (nodeKind === 'image') {
        // 草稿输入不单独发 save；后续拖动仍须把这份草稿一并保存。
        await node.click({ position: { x: 80, y: 80 } })
        const prompt = page.locator('.tc-task-node__toolbar-frame--media textarea')
        await expect(prompt).toBeVisible()
        await prompt.fill('操作区草稿不自动保存')
        await page.waitForTimeout(800)
        assert.equal(nodeSaveCount, 0, '操作区提示词编辑不触发节点保存')
      }
      const flowReadsBeforeDrag = reads.flow
      const originalPosition = await node.evaluate(element => element.style.transform)
      await node.hover({ position: { x: 30, y: 12 } })
      const bounds = await node.boundingBox()
      await page.mouse.move(bounds.x + 30, bounds.y + 12)
      await page.mouse.down()
      await page.mouse.move(bounds.x + 100, bounds.y + 70, { steps: 12 })
      await page.mouse.up()
      await expect.poll(() => node.evaluate(element => element.style.transform)).not.toBe(originalPosition)
      const localPosition = await node.evaluate(element => element.style.transform)
      await expect.poll(() => savedNode?.position.x).toBeGreaterThan(120)
      await expect(page.getByRole('toolbar', { name: '画布操作' }).getByRole('status')).toHaveCount(0)
      assert.equal(nodeSaveCount, 1, '节点位置变化只保存一次卡片包')
      if (nodeKind === 'image') assert.equal(savedNode.inputs.prompt, '操作区草稿不自动保存', '后续结构编辑提交操作区草稿')
      assert.equal(metadataSaveCount, 0, '节点位置变化不写画布元数据')
      assert.equal(reads.flow, flowReadsBeforeDrag + 1, '每次节点保存成功后恰好回读一次画布')
      const writesBeforeZoom = { nodes: nodeSaveCount, metadata: metadataSaveCount }
      await page.getByRole('toolbar', { name: '画布视图操作' }).getByRole('button', { name: '放大', exact: true }).click()
      await page.waitForTimeout(800)
      assert.equal(nodeSaveCount, writesBeforeZoom.nodes, '缩放视角不保存节点')
      assert.equal(metadataSaveCount, writesBeforeZoom.metadata, '缩放视角不保存画布元数据')
      const viewport = await page.locator('.react-flow__viewport').evaluate(element => element.style.transform)
      const baseline = { ...reads }
      await nav.getByRole('button', { name: '重命名项目：卡片项目' }).click()
      await input.fill('取消的名称')
      await input.press('Escape')
      assert.equal(writes.length, 0)
      await nav.getByRole('button', { name: '重命名项目：卡片项目' }).click()
      await input.fill('   ')
      await input.press('Enter')
      await expect(page.getByText('项目名称不能为空', { exact: true })).toBeVisible()
      assert.equal(writes.length, 0)
      await input.fill(' 第一次改名 ')
      await input.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true })
      assert.equal(writes.length, 0, '输入法确认不得提交')
      await input.press('Enter')
      await expect(nav.getByRole('button', { name: '重命名项目：第一次改名' })).toBeVisible()
      await dismissToast(page, '项目名称不能为空')
      assert.equal(writes[0].version, 4, '直接进入以画布接口版本为准，不能使用列表中的零版本')
      assert.equal(reads.flow, baseline.flow + 2, '项目改名写入前后各回读一次')
      await nav.getByRole('button', { name: '重命名项目：第一次改名' }).click()
      await input.fill('第二次改名')
      await input.press('Tab')
      await expect(nav.getByRole('button', { name: '重命名项目：第二次改名' })).toBeVisible()
      assert.equal(writes[1].version, 11)
      failRename = true
      await nav.getByRole('button', { name: '重命名项目：第二次改名' }).click()
      await input.fill('失败后重试')
      await input.press('Enter')
      await expect(page.getByText('隔离改名失败', { exact: true })).toBeVisible()
      await expect(input).toHaveValue('失败后重试')
      assert.equal(reads.flow, baseline.flow + 5, 'PUT 失败只保留提交前的版本读取')
      failFlowReadAfter = 2
      await input.press('Enter')
      await expect(nav.getByRole('button', { name: '重命名项目：失败后重试' })).toBeVisible()
      await expect(page.getByText('项目已重命名，信息刷新失败；下次改名前将重新读取版本', { exact: true })).toBeVisible()
      await dismissToast(page, '项目已重命名，信息刷新失败')
      await dismissToast(page, '隔离改名失败')
      await nav.getByRole('button', { name: '重命名项目：失败后重试' }).click()
      await input.fill('恢复后的名称')
      await input.press('Enter')
      await expect(nav.getByRole('button', { name: '重命名项目：恢复后的名称' })).toBeVisible()
      assert.equal(writes.at(-1).version, 25, '回读失败后必须重新读取版本才能再次写入')
      assert.equal(writes.length, 5, 'Enter 与失焦不得重复提交')
      assert.equal(reads.flow, baseline.flow + 9)
      assert.equal(reads.list, baseline.list, '改名全过程不刷新项目列表')
      assert.equal(reads.details, baseline.details, '改名不查询项目详情')
      assert.equal(await node.evaluate(element => element.style.transform), localPosition, '改名不改动已自动保存节点位置')
      assert.equal(await page.locator('.react-flow__viewport').evaluate(element => element.style.transform), viewport, '保留视口')
      await page.reload()
      await expect(nav.getByRole('button', { name: '重命名项目：恢复后的名称' })).toBeVisible()
      await expect(node).toBeVisible()
      assert.equal(await node.evaluate(element => element.style.transform), localPosition, '浏览器重新加载后恢复自动保存位置')
      const nodeSavesBeforeDelete = nodeSaveCount
      const flowReadsBeforeDelete = reads.flow
      await node.click({ position: { x: 30, y: 50 } })
      await page.keyboard.press('Delete')
      await expect.poll(() => nodeDeleteCount).toBe(1)
      await expect(node).toHaveCount(0)
      await expect(canvasToolbar.getByRole('status')).toHaveCount(0)
      await page.waitForTimeout(700)
      assert.equal(nodeDeleteCount, 1, '删除完成后不重复发送 nodes/delete')
      assert.equal(nodeSaveCount, nodeSavesBeforeDelete, '删除节点不补发卡片包保存')
      assert.equal(reads.flow, flowReadsBeforeDelete, '删除成功后不回读画布')
      await page.reload()
      await expect(node).toHaveCount(0)
      await expect(page.locator('.react-flow__node[data-id="unchanged-node"]')).toBeVisible()
    }
    assert.equal(reads.preset, 0, '项目画布中的任务节点不得调用旧预设接口')
    assert.deepEqual(pageErrors, [])
    console.log(`PASS ${scenarioName}`, reads)
    await context.close()
  }
} finally {
  await browser.close()
}
