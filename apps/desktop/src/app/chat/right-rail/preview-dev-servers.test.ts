import { describe, expect, it } from 'vitest'

import { launchConfigServers, packageScriptServers } from './preview-dev-servers'

describe('dev server configs', () => {
  it('reads launch.json entries and drops ones that could run a second command line', () => {
    const configurations = [
      { name: 'web', port: 3000, runtimeArgs: ['run', 'my app'], runtimeExecutable: 'npm' },
      { name: 'sneaky', port: 3001, runtimeArgs: ['run\rwhoami'], runtimeExecutable: 'npm' },
      { name: 'no command' },
      null
    ]

    expect(launchConfigServers(JSON.stringify({ configurations }))).toEqual([
      { command: 'npm run "my app"', name: 'web', url: 'http://localhost:3000' }
    ])
  })

  it('offers only dev scripts, with a port when the script names one', () => {
    const scripts = { build: 'vite build', dev: 'vite --port 5174', start: 'node server.js' }

    expect(packageScriptServers(JSON.stringify({ scripts }), 'pnpm')).toEqual([
      { command: 'pnpm run dev', name: 'dev', url: 'http://localhost:5174' },
      { command: 'pnpm run start', name: 'start', url: null }
    ])
  })
})
