import { createBrowserRouter } from 'react-router'
import { Layout } from './components/layout/Layout'
import { OpeningsPage } from './pages/OpeningsPage'
import { LearnPage } from './pages/LearnPage'
import { LessonPage } from './pages/LessonPage'
import { TeachersPage } from './pages/TeachersPage'
import { ClassesPage } from './pages/ClassesPage'
import { ClassroomPage } from './pages/ClassroomPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { AnalysisPage } from './pages/AnalysisPage'
import { FriendsPage } from './pages/FriendsPage'
import { GamesPage } from './pages/GamesPage'
import { OnlineGamePage } from './pages/OnlineGamePage'
import { PlayPage } from './pages/PlayPage'
import { CoachPage } from './pages/CoachPage'
import { ProfilePage } from './pages/ProfilePage'
import { PublicProfilePage } from './pages/PublicProfilePage'
import { PuzzlePage } from './pages/PuzzlePage'
import { SignInPage } from './pages/SignInPage'
import { SignUpPage } from './pages/SignUpPage'

// Rotas do site. Todas usam o Layout (cabeçalho + rodapé).
export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'jogar', element: <PlayPage /> },
      { path: 'jogar/:id', element: <OnlineGamePage /> },
      { path: 'treinador', element: <CoachPage /> },
      { path: 'analisar', element: <AnalysisPage /> },
      { path: 'analisar/:id', element: <AnalysisPage /> },
      { path: 'partidas', element: <GamesPage /> },
      { path: 'aprender', element: <LearnPage /> },
      { path: 'aprender/:id', element: <LessonPage /> },
      { path: 'professores', element: <TeachersPage /> },
      { path: 'aulas', element: <ClassesPage /> },
      { path: 'aulas/:id', element: <ClassroomPage /> },
      { path: 'aberturas', element: <OpeningsPage /> },
      { path: 'puzzles', element: <PuzzlePage /> },
      { path: 'puzzles/:id', element: <PuzzlePage /> },
      { path: 'entrar', element: <SignInPage /> },
      { path: 'cadastro', element: <SignUpPage /> },
      { path: 'perfil', element: <ProfilePage /> },
      { path: '@/:username', element: <PublicProfilePage /> },
      { path: 'amigos', element: <FriendsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
