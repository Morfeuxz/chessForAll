# Contrato da API (v0.1)

_Dono: Claude. Os outros leem e seguem; mudanças passam por PR do Claude._

Os tipos de verdade ficam em [`packages/shared/src`](../packages/shared/src). Este arquivo explica o que eles significam; se os dois discordarem, vale o código.

## Princípios

- **O servidor é a autoridade.** O cliente só envia intenções (um lance, uma desistência). O servidor valida com chess.js, desconta o relógio e transmite o resultado para todos na sala da partida.
- **Lances em UCI** (`e2e4`, `e7e8q`) no fio; o servidor devolve também o SAN (`e4`, `e8=Q`) para exibir.
- **Tempo em milissegundos** e horários em epoch ms do relógio do servidor.
- **Respostas com `ack`:** todo pedido do cliente pelo WebSocket recebe `{ ok: true, data }` ou `{ ok: false, error: { code, message } }`.

## HTTP

| Método e rota | Resposta | Estado |
| --- | --- | --- |
| `GET /health` | `HealthResponse`: `{ status: "ok", version, uptimeSeconds }` | v0.1 |
| `POST /api/games` | cria um desafio por link | planejado (C1.5) |
| `GET /api/games/:id` | `GameState` | planejado (C1.5) |
| `GET /api/games/:id/pgn` | PGN em texto | planejado (C1.10) |

## WebSocket (Socket.IO)

Tipagem: `ClientToServerEvents` e `ServerToClientEvents` em `packages/shared/src/events.ts`.

### Cliente para servidor

| Evento | Payload | `ack` devolve | Observação |
| --- | --- | --- | --- |
| `game:join` | `{ gameId }` | `GameState` | Entra na sala como jogador ou espectador; usado também para reconectar |
| `game:move` | `{ gameId, uci, ply }` | nada | `ply` é o número de meios-lances já jogados; evita lance duplicado |
| `game:resign` | `{ gameId }` | nada | |
| `game:draw-offer` | `{ gameId }` | nada | Oferece empate, ou aceita a oferta pendente do adversário |
| `game:draw-decline` | `{ gameId }` | nada | |
| `game:abort` | `{ gameId }` | nada | Só antes de cada lado ter jogado |

### Servidor para cliente

| Evento | Payload | Quando |
| --- | --- | --- |
| `game:state` | `GameState` | Mudança que não é um lance (adversário entrou, partida começou) |
| `game:move` | `{ gameId, uci, san, fen, ply, clock }` | Depois de cada lance aceito |
| `game:draw-offer` | `{ gameId, by }` | Um jogador ofereceu empate |
| `game:over` | `{ gameId, status, result, winner }` | Fim da partida |

### Códigos de erro

`bad_request`, `unauthorized`, `not_found`, `not_your_turn`, `illegal_move`, `game_over`, `rate_limited`, `internal`.

## Tipos principais

- `TimeControl`: `{ initialSeconds, incrementSeconds }`. `speedOf(tc)` classifica em `bullet` (< 3 min), `blitz` (< 8 min), `rapid` (< 25 min) ou `classical`, pela duração estimada de 40 lances (tempo inicial + 40 × incremento).
- `GameStatus`: `waiting`, `started` e os finais `aborted`, `checkmate`, `resign`, `timeout`, `stalemate`, `draw`.
- `GameResult`: `1-0`, `0-1`, `1/2-1/2` ou `*` enquanto não acabou.
- `ClockState`: `{ whiteMs, blackMs, updatedAt }`. O cliente desconta localmente o tempo de quem joga a partir de `updatedAt`, só para exibir.

## Histórico

| Versão | Data | Mudança |
| --- | --- | --- |
| v0.1 | 11/12/2026 | Primeira versão: partida, relógio, eventos de partida e `/health` |
| v0.1.1 | 11/12/2026 | Listas `COLORS`, `SPEEDS`, `GAME_STATUSES` e `GAME_RESULTS` exportadas (usadas pelos enums do banco); tipos iguais |
