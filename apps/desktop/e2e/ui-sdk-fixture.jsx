// Test-only renderer. Vite's production input does not include this file.
import '../src/styles.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, Checkbox, ConfirmDialog, Input, Menu, MenuItem, Modal, Select, Tip, Toggle } from '../src/aro/ui'
import { Select as SharedSelect, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../src/components/ui/select'

function Fixture() {
  const [enabled, setEnabled] = useState(false)
  const [checked, setChecked] = useState(false)
  const [value, setValue] = useState('first')
  const [modal, setModal] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [confirmed, setConfirmed] = useState(0)
  const [action, setAction] = useState('None')
  const choices = [{ value: 'first', label: 'First' }, { value: 'disabled', label: 'Unavailable', disabled: true }, { value: 'last', label: 'Last' }]
  const mode = next => {
    document.documentElement.dataset.hermesMode = next
    document.documentElement.classList.toggle('dark', next === 'dark')
  }
  return <main className="flex min-h-screen flex-col gap-5 bg-aro-bg p-6 font-aro-sans text-aro-ink">
    <h1 className="font-aro-display text-aro-xl">OLYQA primitive interaction fixture</h1>
    <p>Test fixture for native keyboard and focus behavior. This page is excluded from the production build.</p>
    <div className="flex gap-2"><Button onClick={() => mode('light')}>Light theme</Button><Button onClick={() => mode('dark')}>Dark theme</Button></div>
    <label className="flex items-center gap-3">Preference<Toggle aria-label="Preference" checked={enabled} onChange={setEnabled} /></label>
    <Toggle aria-label="Locked preference" checked disabled onChange={() => {}} />
    <Checkbox checked={checked} label="Include changes" onChange={setChecked} />
    <Select aria-label="Choice" onChange={setValue} options={choices} value={value} />
    <Menu trigger={() => <Button>Actions</Button>}>{() => <><MenuItem label="Rename" onClick={() => setAction('Rename')} /><MenuItem disabled label="Unavailable action" /><MenuItem label="Archive" onClick={() => setAction('Archive')} /></>}</Menu>
    <p role="status">Last action: {action}</p>
    <div><Tip label="Keyboard hint"><Button>Hint</Button></Tip></div>
    <div className="flex gap-2"><Button onClick={() => setModal(true)}>Open preferences</Button><Button onClick={() => setConfirm(true)}>Remove item</Button></div>
    <p role="status">Confirmed: {confirmed}</p>
    <Modal onClose={() => setModal(false)} open={modal} sub="A focused task" title="Preferences">
      <div className="flex flex-col gap-4 p-4">
        <label>Name<Input aria-label="Name" /></label>
        <Select aria-label="Dialog choice" onChange={setValue} options={choices} value={value} />
        <SharedSelect defaultValue="first">
          <SelectTrigger aria-label="Shared dialog choice"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="first">Shared first</SelectItem><SelectItem value="last">Shared last</SelectItem></SelectContent>
        </SharedSelect>
        <Button onClick={() => setModal(false)}>Done</Button>
      </div>
    </Modal>
    <ConfirmDialog cancelLabel="Keep item" confirmLabel="Remove permanently" danger description="This test changes only fixture state." onClose={() => setConfirm(false)} onConfirm={() => setConfirmed(n => n + 1)} open={confirm} title="Remove item?" />
  </main>
}
createRoot(document.getElementById('root')).render(<Fixture />)
