export type ProjectCanvasOwnerType = 'project' | 'chapter' | 'shot'

export type ProjectCanvasProjectRecord = {
  id: string
  name: string
}

export type ProjectCanvasCurrentProjectSnapshot = {
  id?: string | null
  name?: string | null
}

function normalizeId(value: string | null | undefined): string {
  return String(value || '').trim()
}

function normalizeProjectRecord(project: ProjectCanvasProjectRecord): ProjectCanvasProjectRecord | null {
  const id = normalizeId(project.id)
  const name = String(project.name || '')
  if (!id || !name.trim()) return null
  return id === project.id && name === project.name ? project : { id, name }
}

export function normalizeProjectCanvasOwnerType(
  value: unknown,
): ProjectCanvasOwnerType | null {
  const normalized = typeof value === 'string' ? value.trim() : ''
  return normalized === 'chapter' || normalized === 'shot' || normalized === 'project' ? normalized : null
}

export function resolveStudioProjectSelection(input: {
  projects: readonly ProjectCanvasProjectRecord[]
  requestedProjectId?: string | null
  existingProject?: ProjectCanvasCurrentProjectSnapshot | null
}): ProjectCanvasProjectRecord | null {
  const projects = input.projects
    .map((project) => normalizeProjectRecord(project))
    .filter((project): project is ProjectCanvasProjectRecord => project !== null)
  const requestedProjectId = normalizeId(input.requestedProjectId)
  if (requestedProjectId) {
    const requestedProject = projects.find((project) => project.id === requestedProjectId)
    if (requestedProject) return requestedProject
  }

  const existingProjectId = normalizeId(input.existingProject?.id)
  if (existingProjectId) {
    const existingProject = projects.find((project) => project.id === existingProjectId)
    if (existingProject) return existingProject
  }

  return projects[0] || null
}
