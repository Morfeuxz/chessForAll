import { createBrowserRouter } from 'react-router'
import { Layout } from './components/layout/Layout'
import { ComingSoonPage } from './pages/ComingSoonPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PlayPage } from './pages/PlayPage'

// Rotas do site. Todas usam o Layout (cabeçalho + rodapé).
export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'jogar', element: <PlayPage /> },
      { path: 'analisar', element: <ComingSoonPage titleKey="pages.analyze.title" /> },
      { path: 'aprender', element: <ComingSoonPage titleKey="pages.learn.title" /> },
      { path: 'puzzles', element: <ComingSoonPage titleKey="pages.puzzles.title" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
