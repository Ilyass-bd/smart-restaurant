import config from '../site.config.json'

const palettes = { dark: config.colors, light: config.colorsLight }

/** The saved choice, or else what the phone is set to. */
export function startTheme() {
  try {
    const saved = localStorage.getItem('sn-theme')
    if (saved in palettes) return saved
  } catch { /* ignore */ }
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

/** Puts the colours from the settings file on the page. */
export function applyTheme(theme) {
  const root = document.documentElement
  for (const [name, value] of Object.entries(palettes[theme])) root.style.setProperty(`--${name}`, value)
  root.style.colorScheme = theme
  document.querySelector('meta[name="theme-color"]').content = palettes[theme].bg
}

export function saveTheme(theme) {
  try { localStorage.setItem('sn-theme', theme) } catch { /* ignore */ }
}
