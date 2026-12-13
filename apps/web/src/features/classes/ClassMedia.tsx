import type { Ack, ClassMediaAccess } from '@chessforall/shared'
import type { RemoteTrack, Room } from 'livekit-client'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui'

type AckResult<T> = Parameters<Ack<T>>[0]

type MediaStatus = 'idle' | 'connecting' | 'on' | 'unavailable' | 'failed'

/** The LiveKit address: the one the server gave, or this site (Caddy and Vite proxy /rtc). */
function serverUrl(access: ClassMediaAccess) {
  if (access.url) return access.url
  return `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}`
}

/**
 * Voice and video of a class (LiveKit). The teacher shows the camera and talks;
 * students listen, and in closed classes talk while they hold the turn. Students never send
 * video, and in open classes (minors allowed) they only listen (docs/aulas-seguranca.md). The library loads only when someone joins.
 */
export function ClassMedia({
  requestMedia,
  open,
  canSpeakNow,
}: {
  requestMedia: () => Promise<AckResult<ClassMediaAccess>>
  /** Open class (minors allowed): students only listen and write in the chat. */
  open: boolean
  /** Teacher, or the student holding the turn in a closed class (the server enforces it too). */
  canSpeakNow: boolean
}) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<MediaStatus>('idle')
  const [access, setAccess] = useState<ClassMediaAccess | null>(null)
  const [mic, setMic] = useState(false)
  const [camera, setCamera] = useState(false)
  const [teacherVideo, setTeacherVideo] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const roomRef = useRef<Room | null>(null)
  const videoRef = useRef<HTMLDivElement>(null)
  const audioRef = useRef<HTMLDivElement>(null)

  useEffect(
    () => () => {
      void roomRef.current?.disconnect()
      roomRef.current = null
    },
    [],
  )

  // Losing the turn turns the microphone off (LiveKit also stops it on the server's order).
  useEffect(() => {
    if (!canSpeakNow && mic) {
      void Promise.resolve(roomRef.current?.localParticipant.setMicrophoneEnabled(false))
        .catch(() => undefined)
        .then(() => setMic(false))
    }
  }, [canSpeakNow, mic])

  async function join() {
    setStatus('connecting')
    const answer = await requestMedia()
    if (!answer.ok) return setStatus(answer.error.code === 'media_unavailable' ? 'unavailable' : 'failed')
    try {
      const { Room, RoomEvent, Track } = await import('livekit-client')
      const room = new Room({ adaptiveStream: true, dynacast: true })
      const attach = (track: RemoteTrack) => {
        const element = track.attach()
        element.dataset.track = track.sid ?? ''
        if (track.kind === Track.Kind.Video) {
          element.className = 'h-full w-full object-contain'
          videoRef.current?.replaceChildren(element)
          setTeacherVideo(true)
        } else audioRef.current?.append(element)
      }
      room
        .on(RoomEvent.TrackSubscribed, (track) => attach(track))
        .on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach().forEach((element) => element.remove())
          for (const holder of [videoRef.current, audioRef.current]) {
            holder?.querySelectorAll(`[data-track="${CSS.escape(track.sid ?? '')}"]`).forEach((element) => element.remove())
          }
          if (track.kind === Track.Kind.Video) setTeacherVideo(false)
        })
        .on(RoomEvent.AudioPlaybackStatusChanged, () => setBlocked(!room.canPlaybackAudio))
        .on(RoomEvent.Disconnected, () => {
          setStatus('idle')
          setMic(false)
          setCamera(false)
          setTeacherVideo(false)
          videoRef.current?.replaceChildren()
          audioRef.current?.replaceChildren()
        })
      await room.connect(serverUrl(answer.data), answer.data.token)
      roomRef.current = room
      setAccess(answer.data)
      setStatus('on')
      setBlocked(!room.canPlaybackAudio)
    } catch {
      setStatus('failed')
    }
  }

  async function toggleMic() {
    const room = roomRef.current
    if (!room) return
    try {
      await room.localParticipant.setMicrophoneEnabled(!mic)
      setMic(!mic)
    } catch {
      setStatus('failed')
    }
  }

  async function toggleCamera() {
    const room = roomRef.current
    if (!room) return
    try {
      const publication = await room.localParticipant.setCameraEnabled(!camera)
      setCamera(!camera)
      const track = publication?.track
      if (!camera && track) {
        const element = track.attach()
        element.className = 'h-full w-full object-contain -scale-x-100'
        videoRef.current?.replaceChildren(element)
        setTeacherVideo(true)
      } else {
        videoRef.current?.replaceChildren()
        setTeacherVideo(false)
      }
    } catch {
      setStatus('failed')
    }
  }

  if (status === 'unavailable') return <p className="text-xs text-text-muted">{t('classes.media.unavailable')}</p>

  return (
    <section aria-label={t('classes.media.title')} className="flex flex-col gap-2 text-sm">
      <div
        ref={videoRef}
        className={`aspect-video w-full overflow-hidden rounded-lg bg-black ${status === 'on' && teacherVideo ? '' : 'hidden'}`}
      />
      <div ref={audioRef} hidden />
      {status !== 'on' && (
        <div className="flex flex-col gap-1">
          <Button size="sm" variant="secondary" disabled={status === 'connecting'} onClick={() => void join()}>
            🎧 {status === 'connecting' ? t('classes.media.connecting') : t('classes.media.join')}
          </Button>
          {status === 'failed' && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {t('classes.media.failed')}
            </p>
          )}
        </div>
      )}
      {status === 'on' && access && (
        <div className="flex flex-wrap items-center gap-2">
          {blocked && (
            <Button size="sm" onClick={() => void roomRef.current?.startAudio().then(() => setBlocked(false))}>
              🔊 {t('classes.media.enableSound')}
            </Button>
          )}
          {access.canCamera && (
            <Button size="sm" variant={camera ? 'primary' : 'secondary'} onClick={() => void toggleCamera()}>
              {camera ? t('classes.media.cameraOff') : t('classes.media.cameraOn')}
            </Button>
          )}
          {canSpeakNow && (
            <Button size="sm" variant={mic ? 'primary' : 'secondary'} onClick={() => void toggleMic()}>
              {mic ? t('classes.media.micOff') : t('classes.media.micOn')}
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => void roomRef.current?.disconnect()}>
            {t('classes.media.leave')}
          </Button>
          {!access.canCamera && <p className="w-full text-xs text-text-muted">{canSpeakNow ? t('classes.media.youMaySpeak') : open ? t('classes.media.listeningOpen') : t('classes.media.listening')}</p>}
        </div>
      )}
    </section>
  )
}
