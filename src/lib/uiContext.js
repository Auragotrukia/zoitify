import { createContext } from 'react'

// Lets track lists offer the offline download button without threading props
// through every view.
export const UiContext = createContext({
  onDownload: null,
  onRemoveDownload: null,
  downloadedIds: [],
})
