// 首页创作入口，复用画布编辑器、附件、Skill 标签和模式参数工具栏；会话控制由页面共享给 Skill 卡片。
import React from 'react'
import { IconArrowUp, IconPaperclip } from '@tabler/icons-react'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { ChatComposer, handleChatSubmitKey } from '@/page/canvaspage/chat/ChatComposer'
import { ChatComposerToolbar } from '@/page/canvaspage/chat/ChatComposerToolbar'
import { ChatReferenceEditor } from '@/page/canvaspage/chat/ChatReferenceEditor'
import { ChatUploadButton, ClearChatReferencesButton, ReferenceMediaStrip } from '@/page/canvaspage/chat/ChatAttachments'
import { HomeSkillPicker } from './HomeSkillPicker'
import { HomeEntityPicker } from './HomeEntityPicker'
import { HomeCreativeIntro } from './HomeCreativeIntro'
import type { useHomeChatComposer } from './useHomeChatComposer'
import '@/page/canvaspage/chat/aiChatEntry.less'
import './homeChatComposer.less'

// 首页组合创作入口，进入时不自动聚焦；正文斜杠与工具栏共用 Skill 面板，参数与选择浮层均优先向下。
export function HomeChatComposer({ chat, composerRef }: { chat: ReturnType<typeof useHomeChatComposer>; composerRef?: React.Ref<HTMLElement> }) {
  const fileInput = React.useRef<HTMLInputElement>(null)
  const [skillOpen, setSkillOpen] = React.useState(false)
  const runtime = chat.runtime
  const placeholder = {
    agent: '说说你想做什么，比如：给这款智能手表做一支 15s TikTok 广告，突出续航和运动监测',
    image: '描述你想生成的图片画面，输入 @ 引用 Entity',
    video: '描述你想生成的视频画面，输入 @ 引用 Entity',
  }[chat.mode]
  // 更新首页会话草稿，不复制到画布会话或持久化存储。
  const setDraft = (draft: string) => useAiChatRuntimeStore.getState().updateSessionRuntime(chat.tabId, current => ({ ...current, draft }))
  return <section ref={composerRef} className="home-chat-composer @container/chat-drawer mx-auto w-full max-w-[880px]" aria-label="开始创作">
    <HomeCreativeIntro />
    <input ref={fileInput} type="file" multiple hidden accept=".png,.jpg,.jpeg,.webp,.mp4,.mp3,.wav" onChange={event => {
      const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; void chat.upload(files)
    }} />
    <ChatComposer shellClassName="home-chat-composer__frame gap-0 p-0" placeholder={placeholder} draft={runtime?.draft ?? ''} onDraftChange={setDraft} disabled={chat.locked} onDropFiles={files => { void chat.upload(files) }}
      skillToken={null}
      attachments={<ReferenceMediaStrip card items={chat.attachments} disabled={chat.locked} onRemove={chat.remove}
        trailing={<ClearChatReferencesButton disabled={chat.locked} onClear={chat.clearReferences} />} />}
      editor={runtime && <ChatReferenceEditor sessionId={chat.tabId} materials={chat.materials} disabled={chat.locked} autoFocus={false} belowCaret mode={chat.mode}
        placeholder={placeholder} onPickSkill={chat.pickSkill} onOpenSkillPicker={() => setSkillOpen(true)} onInputKeyDown={event => handleChatSubmitKey(event, () => {
          if (chat.canSend) void chat.send()
        })} />}
      toolbar={<ChatComposerToolbar uploadButton={<ChatUploadButton icon={<IconPaperclip size={16} aria-hidden />} disabled={chat.locked} onChooseFiles={() => fileInput.current?.click()} />}
        parametersSide="bottom"
        sendIcon={<IconArrowUp className="size-[18px]" size={18} aria-hidden />}
        mode={chat.mode} onModeChange={chat.setMode} modeDisabled={chat.locked} model={chat.selection.modelId} models={chat.models.models} materialCounts={chat.models.materialCounts}
        modelsLoading={chat.models.loading} onModelChange={chat.models.selectModel} capabilityKey={chat.selection.capabilityKey} onCapabilityChange={chat.models.selectCapability}
        parameterValues={chat.selection.values} onParameterChange={chat.models.selectParameter} sending={false} stopping={false} canSend={chat.canSend} sendLoading={chat.submitting}
        sendDisabledReason={chat.busy || (chat.uploads.some(item => item.item.uploadStatus === 'failed') ? '请移除上传失败的素材' : chat.uploadingCount ? '请等待素材上传完成' : chat.preparingEntities ? '请等待 Entity 准备完成' : chat.materialLimitReason)} onSend={() => void chat.send()} onStop={() => {}}
        afterModeActions={<><HomeEntityPicker disabled={chat.locked} onSelect={item => void chat.addEntity(item)} />
          <HomeSkillPicker open={skillOpen} onOpenChange={setSkillOpen} mode={chat.mode} selected={runtime?.selectedSkills} disabled={chat.locked} onPick={chat.pickSkill} /></>} />}
    />
    {chat.error && <p role="alert" className="mt-2 text-sm text-destructive">{chat.error}</p>}
    {chat.uncertain && <button type="button" className="mt-2 text-sm text-primary underline" disabled={Boolean(chat.busy)} onClick={() => void chat.send(true)}>重试原请求</button>}
  </section>
}
