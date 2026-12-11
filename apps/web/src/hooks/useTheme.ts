import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

// Chave usada no localStorage (a mesma do script em index.html)
const STORAGE_KEY = 'chessforall-theme'

// Lê o tema inicial: o salvo pelo usuário ou, se não houver, o do sistema
function getInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // localStorage pode estar bloqueado (modo privado); seguimos sem ele
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Hook do tema claro/escuro. Salva a escolha no localStorage. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)

  // Aplica o tema no <html>; as variáveis CSS em index.css fazem o resto
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  // Só salva quando o usuário escolhe; sem escolha, o site segue o sistema
  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark'
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // Ignora: o tema só não fica salvo
      }
      return next
    })
  }, [])

  return { theme, toggleTheme }
}
