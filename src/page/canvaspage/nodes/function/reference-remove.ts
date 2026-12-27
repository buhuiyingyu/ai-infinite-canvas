import React from 'react'

export type UseRemoveUpstreamReferenceOptions = {
  deleteEdge: (id: string) => void
}

export function useRemoveUpstreamReference(options: UseRemoveUpstreamReferenceOptions) {
  const { deleteEdge } = options
  return React.useCallback((edgeId: string) => {
    deleteEdge(edgeId)
  }, [deleteEdge])
}
