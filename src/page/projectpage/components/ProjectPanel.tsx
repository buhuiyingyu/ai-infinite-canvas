// 管理项目面板；显式项目操作前只取消未发出的聊天准备。
import { confirmChatLeave } from '@/page/canvaspage/chat/chatLeaveGuard'
import { Button } from '@/components/AppButton'
import React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useUIStore } from '@/stores/uiStore'
import type { ProjectDto } from '@/api/types'
import { cloneProject } from '@/api/projects'
import { listAllProjectPages } from '@/lib/projects/projectService'
import { useProjectMutations } from '@/lib/projects/useProjectMutations'
import { notifications } from '@/components/ui/notifications'
import { calculateSafeMaxHeight } from '@/components/panelPosition'
import { confirmLeaveForProjectChange } from '@/app/pendingUploadGuard'
import { stopPanelWheelPropagation } from '@/components/panelWheel'
import { useNavigate } from 'react-router'
import { PanelCard } from '@/components/PanelCard'
import { resolveErrorMessage } from '@/lib/projects/projectError'
import { useDreaminaAccounts } from '../useDreaminaAccounts'
import { DreaminaAccountDialog, DreaminaProjectBinding } from './DreaminaSettings'
import ProjectPanelItem from './ProjectPanelItem'

// 克隆和删除提示沿用各自的通知 ID，重复操作时仍由现有通知中心管理。
function notifyProjectAction(id: string, message: string, success: boolean) {
  notifications.show({
    id, message, withCloseButton: true, autoClose: 4000,
    title: success ? '成功' : '失败',
    color: success ? 'green' : 'red',
  })
}

// 展示项目面板并处理切换及项目操作，直接传递项目 version，不生成旧版本字段。
export default function ProjectPanel() {
  const navigate = useNavigate()
  const active = useUIStore(s => s.activePanel)
  const setActivePanel = useUIStore(s => s.setActivePanel)
  const anchorY = useUIStore(s => s.panelAnchorY)
  const currentProject = useUIStore(s => s.currentProject)
  const setCurrentProject = useUIStore(s => s.setCurrentProject)
  const mounted = active === 'project'
  const [myProjects, setMyProjects] = React.useState<ProjectDto[]>([])
  const projectActions = useProjectMutations(page => setMyProjects(page.items))
  const [myProjectsLoadError, setMyProjectsLoadError] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [deletingProjectId, setDeletingProjectId] = React.useState<string | null>(null)
  const [popoverProjectId, setPopoverProjectId] = React.useState<string | null>(null)
  const currentProjectId = currentProject?.id ? String(currentProject.id).trim() : ''
  React.useEffect(() => {
    if (!mounted) return
    const controller = new AbortController()
    setLoading(true)
    listAllProjectPages(controller.signal)
      .then((projects) => {
        if (controller.signal.aborted) return
        setMyProjects(projects)
        setMyProjectsLoadError('')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setMyProjectsLoadError(resolveErrorMessage(error, '项目列表加载失败'))
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [mounted])
  const dreamina = useDreaminaAccounts(mounted, currentProjectId)

  // 项目切换和克隆成功后只传递列表身份及版本，画布入口负责加载目标项目。
  const selectProject = (project: ProjectDto) => {
    setCurrentProject({ id: project.id, name: project.name, version: project.version })
    setActivePanel(null)
  }

  // 选择其他项目之前依次确认未完成上传和聊天发送准备。
  const handleSelectProject = async (project: ProjectDto) => {
    if (!confirmLeaveForProjectChange({ nextProjectName: project.name })) return
    if (!await confirmChatLeave()) return
    selectProject(project)
  }

  // 克隆并进入项目前取消未发出的聊天准备，不等待服务端任务。
  const handleCloneProject = async (project: ProjectDto) => {
    try {
      if (!confirmLeaveForProjectChange({ nextProjectName: project.name || '克隆项目' })) return
      if (!await confirmChatLeave()) return
      const clonedProject = await cloneProject(project.id, `克隆项目 - ${project.name}`)
      setMyProjects(prev => [clonedProject, ...prev])
      notifyProjectAction(`clone-success-${project.id}`, `项目「${project.name}」克隆成功`, true)
      if (clonedProject?.id) selectProject(clonedProject)
    } catch (error) {
      console.error('克隆项目失败:', error)
      notifyProjectAction('clone-error', '克隆项目失败', false)
    }
  }

  // 使用列表版本软删除项目；删除当前项目前只取消聊天发送准备，失败时保留原有 SSE。
  const handleDeleteProject = async (project: ProjectDto) => {
    setDeletingProjectId(project.id)
    try {
      if (currentProject?.id === project.id && !await confirmChatLeave()) return
      await projectActions.remove(project)
      setMyProjects(prev => prev.filter(p => p.id !== project.id))
      if (currentProject?.id === project.id) {
        setCurrentProject(null)
      }
      notifyProjectAction(`delete-project-${project.id}`, `项目「${project.name}」已删除`, true)
    } catch (error) {
      console.error('删除项目失败:', error)
      notifyProjectAction(`delete-project-error-${project.id}`, '删除项目失败', false)
    } finally {
      setDeletingProjectId(null)
    }
  }
  if (!mounted) return null
  const maxHeight = calculateSafeMaxHeight(anchorY, 150)
  return (
    <div data-ux-panel className="fixed left-20.5 z-30" style={{ top: anchorY ? anchorY - 150 : 140 }}>
      <div>
        <PanelCard onWheelCapture={stopPanelWheelPropagation} data-ux-panel className="glass w-125 min-h-0 flex flex-col overflow-hidden"
          style={{ maxHeight: `${maxHeight}px`, transformOrigin: 'left center' }}>
          <div className="panel-arrow" />
          <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }} className="sticky top-0 z-[1] bg-transparent">
            <div className="flex flex-wrap items-center gap-3 justify-between mb-2">
              <h6 className="font-semibold tracking-tight text-lg">项目</h6>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="xs" variant="ghost" onClick={dreamina.openAccounts}>Dreamina 账号</Button>
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                  <Button size="xs" variant="secondary" onClick={() => {
                    if (!confirmLeaveForProjectChange({ nextProjectName: '上传原文创建项目' })) return
                    setActivePanel(null)
                    navigate('/projects')
                  }}>上传原文</Button>
                </motion.div>
              </div>
            </div>
          </motion.div>
          <div className="flex-1 overflow-y-auto pr-1 min-h-0">
            {currentProjectId ? <DreaminaProjectBinding {...dreamina.binding} /> : null}
            <div>
              <AnimatePresence mode="wait">
                {!loading && (myProjectsLoadError || myProjects.length === 0) && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
                    {myProjectsLoadError
                      ? <span className="text-xs text-destructive text-center">{myProjectsLoadError}</span>
                      : <span className="text-xs text-muted-foreground text-center">暂无项目</span>}
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="flex flex-col gap-1.5">
                {myProjects.map(project => <ProjectPanelItem key={project.id} project={project}
                  current={currentProject?.id === project.id} deleting={deletingProjectId === project.id}
                  deleteOpen={popoverProjectId === project.id} onDeleteOpenChange={open => setPopoverProjectId(open ? project.id : null)}
                  onClone={() => void handleCloneProject(project)} onDelete={() => void handleDeleteProject(project)}
                  onSelect={() => void handleSelectProject(project)} />)}
              </div>
            </div>
          </div>
          <DreaminaAccountDialog {...dreamina.dialog} />
        </PanelCard>
      </div>
    </div>
  )
}
