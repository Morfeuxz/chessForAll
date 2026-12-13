import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk'

/** What a participant may send. Students never send video (docs/aulas-seguranca.md). */
export interface MediaRights {
  camera: boolean
  speak: boolean
}

/** Voice and video of the classes, on a LiveKit server (self-hosted, open source). */
export interface MediaGateway {
  /** WebSocket URL for browsers; empty means the site's own address (Caddy and Vite proxy /rtc). */
  publicUrl: string
  token(room: string, identity: string, name: string, rights: MediaRights): Promise<string>
  /** Changes what someone already connected may send. */
  setRights(room: string, identity: string, rights: MediaRights): Promise<void>
  /** Takes someone out and refuses their old tokens. */
  remove(room: string, identity: string): Promise<void>
  /** Ends the call for everyone. */
  close(room: string): Promise<void>
}

export interface LiveKitConfig {
  /** Address the server uses to reach LiveKit's API, e.g. http://livekit:7880. */
  url: string
  publicUrl: string
  apiKey: string
  apiSecret: string
}

/** A token lasts the longest class (3 h) plus a margin. */
const TOKEN_TTL = '4h'

export const mediaRoom = (classId: string) => `class-${classId}`

function sources(rights: MediaRights): TrackSource[] {
  return [...(rights.speak ? [TrackSource.MICROPHONE] : []), ...(rights.camera ? [TrackSource.CAMERA] : [])]
}

export function liveKitGateway(config: LiveKitConfig): MediaGateway {
  const rooms = new RoomServiceClient(config.url, config.apiKey, config.apiSecret)
  return {
    publicUrl: config.publicUrl,
    async token(room, identity, name, rights) {
      const token = new AccessToken(config.apiKey, config.apiSecret, { identity, name, ttl: TOKEN_TTL })
      const canPublishSources = sources(rights)
      token.addGrant({
        room,
        roomJoin: true,
        canSubscribe: true,
        canPublish: canPublishSources.length > 0,
        canPublishSources,
        canPublishData: false,
        canUpdateOwnMetadata: false,
      })
      return token.toJwt()
    },
    async setRights(room, identity, rights) {
      const canPublishSources = sources(rights)
      await rooms.updateParticipant(room, identity, {
        permission: { canSubscribe: true, canPublish: canPublishSources.length > 0, canPublishSources, canPublishData: false },
      })
    },
    async remove(room, identity) {
      await rooms.removeParticipant(room, identity)
    },
    async close(room) {
      await rooms.deleteRoom(room)
    },
  }
}
