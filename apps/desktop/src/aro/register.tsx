/**
 * ARO DESIGN SYSTEM — REGISTRATION (desktop port wiring)
 *
 * Side-effect module: mounts the OLYQA pages and the design-system
 * reference through the host's own contribution registry, exactly the
 * way first-party surfaces and the Kanban plugin register theirs —
 *
 *   · ROUTES_AREA        → a full page in the workspace pane at `data.path`
 *   · SIDEBAR_NAV_AREA   → a data row in the sidebar's top nav
 *
 * Imported once from src/main.tsx (`import './aro/register'`). Because
 * every page is a contributed route, the rest of the app needs zero
 * changes: the router reserves the path, the sidebar renders + highlights
 * the row, and nothing about existing screens is touched.
 *
 * Pages:
 *   /aro-doctor     — Diagnostics (quick checks + backend doctor)
 */

import { type RouteContribution, ROUTES_AREA, SIDEBAR_NAV_AREA, type SidebarNavContribution } from '@/app/routes'
import { APPEARANCE_AREAS } from '@/app/settings/appearance-contrib'
import { registry } from '@/contrib/registry'

import { AroAppearanceSettings } from './AroAppearanceSettings'
import { AroDoctorPage } from './OnboardingDoctorView'

/** Contributed routes (one segment each, reserved by the host router). */
export const ARO_DOCTOR_ROUTE = '/aro-doctor'

registry.registerMany([
  /* ── pages ─────────────────────────────────────────────────────── */
  {
    id: 'aro-doctor',
    area: ROUTES_AREA,
    title: 'OLYQA Doctor',
    data: { path: ARO_DOCTOR_ROUTE } satisfies RouteContribution,
    render: () => <AroDoctorPage />,
  },

  /* ── sidebar nav rows ──────────────────────────────────────────── */
  {
    id: 'aro-doctor',
    area: SIDEBAR_NAV_AREA,
    order: 56,
    data: { codicon: 'pulse', label: 'OLYQA Doctor', path: ARO_DOCTOR_ROUTE } satisfies SidebarNavContribution,
  },

  /* ── appearance settings extra slot ──────────────────────────── */
  {
    id: 'aro-appearance-settings',
    area: APPEARANCE_AREAS.extra,
    title: 'Appearance',
    order: 10,
    render: () => <AroAppearanceSettings />,
  },
])
