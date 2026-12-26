import { useStore } from '@nanostores/react'
import { useEffect } from 'react'

import { ReviewPane } from '@/app/right-sidebar/review'
import { $reviewLoading, $reviewScopeCwd, refreshReview, reviewRepoCwd } from '@/store/review'
import { $focusedWorkspaceCwd } from '@/store/session-states'

export function ChangesSection() {
  const cwd = useStore($focusedWorkspaceCwd)
  useEffect(() => {
    if (!cwd || reviewRepoCwd() !== cwd) {
      $reviewScopeCwd.set(cwd || null)
    }

    // Whoever opened this tab may be waiting on its own refresh to select a file; a second one would void it.
    if (!$reviewLoading.get()) {
      void refreshReview()
    }
  }, [cwd])

  return (
    <div
      aria-label={cwd ? `Changes in ${cwd}` : 'Changes without a project'}
      className="flex h-full min-h-0 flex-1 flex-col [&>aside]:h-full [&>aside]:w-full [&>aside]:border-0 [&>aside]:pt-0 [&>aside]:shadow-none"
      role="region"
    >
      <ReviewPane key={cwd || 'no-cwd'} />
    </div>
  )
}
