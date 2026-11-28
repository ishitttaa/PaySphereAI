import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'
const storageKey = 'paysphere-theme'

function savedTheme(): Theme | null {
  try {
    const saved = window.localStorage.getItem(storageKey)
    return saved === 'light' || saved === 'dark' ? saved : null
  } catch {
    return null
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => savedTheme()
    ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    try {
      window.localStorage.setItem(storageKey, next)
    } catch {
      // Keep the current preference for this visit.
    }
  }

  return { theme, toggleTheme }
}
