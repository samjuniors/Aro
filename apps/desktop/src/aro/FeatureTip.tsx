import { useStore } from '@nanostores/react'
import { Popover as PopoverPrimitive } from 'radix-ui'
import { type ReactNode, useState } from 'react'

import { useI18n } from '@/i18n'
import { readKey, writeKey } from '@/lib/storage'
import { $firstRunSetupVisible } from '@/store/first-run'
import { $desktopOnboarding } from '@/store/onboarding'
import { $onboardingSurfaces } from '@/store/onboarding-presence'

const seenKey = (id: string) => `aro.featureTip.${id}`

/** A one-time "New" tip beside a control, like Claude's blue feature popovers.
 *  Stays until "Got it" or Esc (clicks elsewhere keep it, like Claude's), then never again. */
export function FeatureTip({
  id,
  title,
  text,
  children
}: {
  id: string
  title: string
  text: string
  children: ReactNode
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(() => readKey(seenKey(id)) !== '1')
  const firstRunSetup = useStore($firstRunSetupVisible)
  const onboarding = useStore($desktopOnboarding)
  const surfaces = useStore($onboardingSurfaces)

  // The sidebar mounts behind the setup and sign-in screens; never tip over them.
  const settled =
    !firstRunSetup &&
    (onboarding.configured === true || onboarding.firstRunSkipped) &&
    !onboarding.manual &&
    !onboarding.freeTierReady &&
    surfaces.size === 0

  const close = () => {
    writeKey(seenKey(id), '1')
    setOpen(false)
  }

  return (
    <PopoverPrimitive.Root onOpenChange={next => !next && close()} open={open && settled}>
      <PopoverPrimitive.Anchor asChild>{children}</PopoverPrimitive.Anchor>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          className="z-50 w-[17rem] rounded-panel bg-aro-tip p-4 text-aro-sm text-white shadow-aro-e2"
          collisionPadding={8}
          data-slot="feature-tip"
          onInteractOutside={event => event.preventDefault()}
          onOpenAutoFocus={event => event.preventDefault()}
          side="right"
          sideOffset={10}
        >
          <div className="flex items-start gap-3">
            <p className="flex-1 font-semibold leading-snug">{title}</p>
            <span className="rounded-control bg-white px-1.5 py-0.5 text-aro-xs font-medium text-aro-tip">
              {t.aroFeatureTip.badge}
            </span>
          </div>
          <p className="mt-2 leading-relaxed text-white/90">{text}</p>
          <div className="mt-3 flex justify-end">
            <button
              className="rounded-control px-2 py-1 font-medium text-white hover:bg-white/15"
              onClick={close}
              type="button"
            >
              {t.aroFeatureTip.gotIt}
            </button>
          </div>
          <PopoverPrimitive.Arrow className="fill-aro-tip" height={7} width={14} />
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
