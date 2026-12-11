import type { TeacherInfo } from '@chessforall/shared'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button, Card, Container } from '../components/ui'
import { fetchTeachers } from '../features/teachers/api'
import { TeacherStatsLine } from '../features/teachers/TeacherStatsLine'

/** /professores: the approved volunteer teachers. */
export function TeachersPage() {
  const { t } = useTranslation()
  const [teachers, setTeachers] = useState<TeacherInfo[] | null | undefined>(undefined)

  useEffect(() => {
    document.title = `${t('teachers.title')} · chessForAll`
    let cancelled = false
    void fetchTeachers().then((list) => !cancelled && setTeachers(list))
    return () => {
      cancelled = true
      document.title = 'chessForAll'
    }
  }, [t])

  return (
    <Container className="flex flex-col gap-6 py-8 sm:py-12">
      <div>
        <h1 className="text-3xl font-extrabold">{t('teachers.title')}</h1>
        <p className="mt-2 max-w-2xl text-text-muted">{t('teachers.intro')}</p>
        <Button to="/aulas" size="sm" className="mt-3">
          {t('teachers.seeClasses')}
        </Button>
      </div>
      {teachers === undefined && <p className="text-text-muted">{t('online.loading')}</p>}
      {teachers === null && <p className="text-text-muted">{t('teachers.unavailable')}</p>}
      {teachers?.length === 0 && <p className="text-text-muted">{t('teachers.none')}</p>}
      {teachers && teachers.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {teachers.map((teacher) => (
            <li key={teacher.username}>
              <Link to={`/@/${teacher.username}`} className="block h-full rounded-xl">
                <Card className="flex h-full flex-col gap-2 hover:border-primary">
                  <h2 className="font-bold">{teacher.username}</h2>
                  <p className="flex-1 text-sm">{teacher.bio}</p>
                  <p className="text-xs text-text-muted">{teacher.languages.map((l) => t(`teachers.language.${l}`)).join(', ')}</p>
                  <TeacherStatsLine stats={teacher.stats} />
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Card className="flex flex-col items-start gap-2">
        <h2 className="font-bold">{t('teachers.becomeTitle')}</h2>
        <p className="text-sm text-text-muted">{t('teachers.becomeText')}</p>
        <Button to="/perfil" size="sm">
          {t('teachers.becomeButton')}
        </Button>
      </Card>
    </Container>
  )
}
