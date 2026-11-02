import { useStore } from '@nanostores/react'
import { useEffect } from 'react'

import { ReviewPane } from '@/app/right-sidebar/review'
import { $reviewScopeCwd, refreshReview } from '@/store/review'
import { $focusedWorkspaceCwd } from '@/store/session-states'

export function ChangesSection() {
  const cwd = useStore($focusedWorkspaceCwd)
  useEffect(() => {
    $reviewScopeCwd.set(cwd || null)
    void refreshReview()
  }, [cwd])

  return (
    <div aria-label={cwd ? `Changes in ${cwd}` : 'Changes without a project'} className="flex h-full min-h-0 flex-1 flex-col [&>aside]:h-full [&>aside]:w-full [&>aside]:border-0 [&>aside]:pt-0 [&>aside]:shadow-none" role="region">
      <ReviewPane key={cwd || 'no-cwd'} />
    </div>
  )
}
