import { useEffect, useState } from 'react'
import { loadSettings, saveSettings } from './settings'

export function useSettings() {
  const [settings, setSettings] = useState(loadSettings)
  useEffect(() => { saveSettings(settings) }, [settings])
  return [settings, setSettings] as const
}
