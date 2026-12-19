import { describe, expect, it } from 'vitest'

import { ROUTES_AREA, SIDEBAR_NAV_AREA } from '@/app/routes'
import { registry } from '@/contrib/registry'

import { ARO_DOCTOR_ROUTE } from './register'

describe('OLYQA Registration (register.tsx)', () => {
  it('registers all functional contributed routes in ROUTES_AREA', () => {
    const routeItems = registry.getArea(ROUTES_AREA)
    const paths = routeItems.map(item => (item.data as { path?: string })?.path)

    expect(paths).toContain(ARO_DOCTOR_ROUTE)
    // Prototype pages with demo data were removed.
    expect(paths).not.toContain('/aro-tasks')
  })

  it('registers all functional sidebar navigation rows in SIDEBAR_NAV_AREA with correct order', () => {
    const navItems = registry.getArea(SIDEBAR_NAV_AREA)

    const aroNavs = navItems.filter(item => {
      const path = (item.data as { path?: string })?.path

      return path === ARO_DOCTOR_ROUTE
    })

    expect(aroNavs.length).toBe(1)

    const doctorNav = navItems.find(item => (item.data as { path?: string })?.path === ARO_DOCTOR_ROUTE)
    expect(doctorNav?.order).toBe(56)
    expect((doctorNav?.data as { label?: string })?.label).toBe('OLYQA Doctor')
  })

  it('provides render functions for every contributed route', () => {
    const routeItems = registry.getArea(ROUTES_AREA)

    const aroRoutes = routeItems.filter(item => {
      const path = (item.data as { path?: string })?.path

      return path === ARO_DOCTOR_ROUTE
    })

    for (const route of aroRoutes) {
      expect(typeof route.render).toBe('function')
    }
  })

  it('registers AroAppearanceSettings in APPEARANCE_AREAS.extra with render function', () => {
    const extraItems = registry.getArea('appearance.extra')
    const aroAppearance = extraItems.find(item => item.id === 'aro-appearance-settings')

    expect(aroAppearance).toBeDefined()
    expect(aroAppearance?.title).toBe('Appearance')
    expect(aroAppearance?.order).toBe(10)
    expect(typeof aroAppearance?.render).toBe('function')
  })
})
