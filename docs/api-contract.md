# Contrato da API (v0.22)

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
| `GET /api/config` | `ConfigResponse`: `{ accounts: { enabled, providers } }` | v0.3 |
| `GET /api/me` | `MeResponse`: `{ user: SessionUser \| null }` | v0.2 |
| `GET /api/me/ratings` | `RatingsResponse`: `{ ratings: RatingInfo[], puzzle: PuzzleRatingInfo \| null }`, um por ritmo já jogado e o rating de puzzles (null antes do primeiro); 401 sem sessão | v0.9 |
| `POST /api/games` | corpo `CreateGameRequest` `{ timeControl, color }` → 201 `{ id }`; precisa de sessão (convidado serve) | v0.4 |
| `GET /api/games/:id` | `GameState` ou 404 | v0.4 |
| `GET /api/games/:id/pgn` | PGN da partida (`application/x-chess-pgn`, para baixar) ou 404 | v0.8 |
| `GET /api/users/:username` | `PublicProfileResponse`: `{ user: { id, username, createdAt }, ratings, puzzle, stats: { games, wins, losses, draws }, friendship, blocked }`, perfil público de um membro (nome em qualquer caixa); 404 para nome desconhecido ou convidado; sem e-mail | v0.11 |
| `GET /api/users/:username/games?before=&limit=` | `GamesResponse` com as partidas terminadas do membro, como `/api/me/games`; 404 como acima | v0.11 |
| `GET /api/friends` | `FriendsResponse`: `{ friends, incoming, outgoing }`; amigos com `online` (online primeiro), pedidos recebidos e enviados; 401 sem conta (convidado também) | v0.12 |
| `POST /api/friends/:username` | pede amizade, ou aceita se o outro já pediu → `{ status }` (`outgoing` ou `friends`); 400 para si mesmo, 404 nome desconhecido, 401 sem conta | v0.12 |
| `DELETE /api/friends/:username` | desfaz a amizade, cancela ou recusa o pedido → `{ status: "none" }` | v0.12 |
| `POST /api/friends/:username/challenge` | corpo `ChallengeRequest` `{ timeControl, color }` → 201 `{ id }` da partida criada; o amigo recebe `friend:challenge`; 403 `not_friends` se não forem amigos | v0.12 |
| `GET /api/blocks` | `BlocksResponse`: `{ blocked: BlockedUser[] }`, quem o membro bloqueou; 401 sem conta | v0.13 |
| `POST /api/blocks/:username` / `DELETE /api/blocks/:username` | bloqueia ou desbloqueia → `{ blocked }`. Bloquear desfaz a amizade, desliga o chat entre os dois (envio recusado, histórico vazio), recusa pedidos de amizade do bloqueado (404) e o pareamento não junta os dois | v0.13 |
| `POST /api/reports` | corpo `ReportRequest` `{ username, reason, gameId?, classId?, details? }` (`classId` desde a v0.19: a pessoa denunciada precisa ter estado na aula) → 201 `{ id }`. `reason` é um de `REPORT_REASONS`; `details` tem até 500 caracteres; `gameId` precisa ser uma partida do denunciado. A mesma denúncia aberta devolve o mesmo id. 429 `rate_limited` depois de 10 denúncias em 24 h | v0.13 |
| `GET /api/openings?fen=` | `ExplorerResponse`: `{ position, opening, white, draws, black, moves }`. `position` é `positionKey(fen)` (sem os contadores de lance); `opening` é o nome mais específico (`{ eco, name }`, base CC0 lichess-org/chess-openings) ou null; `moves` são até 20 lances (`ExplorerMove`: `{ uci, san, white, draws, black, opening }`), os mais jogados primeiro, das partidas terminadas da plataforma a partir da posição inicial, só nos primeiros 30 lances (`EXPLORER_MAX_PLIES`). Sem `fen`, a posição inicial; 400 `bad_request` para FEN inválida. Cache de 60 s | v0.15 |
| `GET /api/lessons/progress` | `LessonProgressResponse`: `{ progress: LessonProgress[] }` (`{ lessonId, step, completed }`) das lições começadas; convidado também tem; 401 sem sessão | v0.16 |
| `PUT /api/lessons/:id/progress` | corpo `LessonProgressRequest` `{ step }` (passos terminados, de 0 ao total) → `LessonProgress`. Nunca volta: guarda o maior passo e a conclusão. 404 lição desconhecida, 400 passo fora do intervalo, 401 sem sessão. O progresso de convidado passa para a conta criada | v0.16 |
| `GET /api/me/age` | `AgeResponse`: `{ birthYear, ageGroup }` (`unknown`, `child`, `minor`, `adult`; ver `docs/aulas-seguranca.md`); 401 sem conta ou convidado | v0.18 |
| `PUT /api/me/age` | corpo `AgeRequest` `{ birthYear }` → `AgeResponse`. Só uma vez: 409 `already_set` depois; 400 ano fora de 1900 até hoje; 401 sem conta | v0.18 |
| `GET /api/classes` | `ClassesResponse`: `{ classes: ClassInfo[] }` (`{ id, title, teacher, visibility, status, createdAt, present, startsAt, durationMinutes, signups, signedUp }`): as aulas ao vivo e as marcadas (`status: 'scheduled'`, de 6 h atrás em diante), abertas ou fechadas de que a pessoa é professora ou convidada. `signedUp` diz se quem pede está inscrito | v0.20 |
| `POST /api/classes` | corpo `CreateClassRequest` `{ title, visibility, invited?, startsAt?, durationMinutes? }` → 201 `{ id }`. Só professor aprovado (403 `forbidden`); título de 3 a 80 caracteres; `invited` (aula fechada) até 30 nomes de membros, 404 se algum não existe. Com `startsAt` (ISO 8601, no futuro, até `CLASS_MAX_DAYS_AHEAD` = 60 dias) a aula fica marcada; `durationMinutes` de 15 a 180 (padrão 60). Sem `startsAt` a sala abre na hora | v0.20 |
| `POST /api/classes/:id/signup` | inscreve o membro numa aula marcada ou ao vivo → 204. Segue as regras de idade da sala (403 `needs_birth_year`, `too_young`, `open_only`, `not_invited`, `removed`); 400 se for o próprio professor; 404 aula inexistente ou encerrada | v0.20 |
| `DELETE /api/classes/:id/signup` | cancela a inscrição → 204 | v0.20 |
| `POST /api/classes/:id/start` | o professor abre a sala de uma aula marcada → 204. 403 `forbidden` para outra pessoa, 400 se a aula não está marcada. Antes disso, `class:join` responde `not_started` | v0.20 |
| `POST /api/classes/:id/review` | corpo `ClassReviewRequest` `{ rating, comment? }` → 204. Só depois que a aula acaba, só quem esteve na sala, nunca o professor (403); `rating` de 1 a 5, `comment` até 300 caracteres, passa pelo filtro do chat. Uma por aluno e aula (a nova substitui a antiga) | v0.20 |
| `GET /api/teachers` | `TeachersResponse`: `{ teachers: TeacherInfo[] }` (`{ username, bio, languages, since, stats }`), professores aprovados, mais antigos primeiro. `stats` é `TeacherStats` `{ classes, hours, rating, reviews }`: aulas encerradas, horas dadas (no máximo 4 h por aula), média das avaliações (ou null) e quantas são. `PublicProfileResponse.teacher` traz o mesmo `stats` | v0.20 |
| `GET /api/teachers/:username/reviews` | `ClassReviewsResponse`: `{ reviews: ClassReview[] }` (`{ rating, comment, createdAt, classTitle }`), as mais novas primeiro; 404 membro inexistente | v0.20 |
| `GET /api/teachers/application` | `TeacherApplicationResponse`: `{ application }` do próprio membro (`{ status, bio, languages, createdAt, decidedAt, note }`) ou null; 401 sem conta ou convidado | v0.17 |
| `POST /api/teachers/application` | corpo `TeacherApplicationRequest` `{ bio, languages }` (bio de 30 a 500 caracteres, `languages` sem repetir, de `TEACHER_LANGUAGES`) → `{ application }`. Pedido novo ou recusado vira `pending`; professor aprovado que edita continua `approved`. 400 dados inválidos, 401 sem conta, 403 `needs_birth_year` ou `adult_only` (só adultos dão aula). A moderação decide com `pnpm db:teachers` | v0.17 |
| `GET /api/puzzles/next` | `PuzzleResponse`: `{ puzzle, rating }`, um puzzle perto do rating de puzzles do usuário (1500 sem sessão) que ele ainda não tentou; `rating` é null para convidado e visitante; 404 `no_puzzles` se o banco não tem puzzles | v0.9 |
| `GET /api/puzzles/:id` | `PuzzleResponse` ou 404 | v0.9 |
| `POST /api/puzzles/:id/attempt` | corpo `PuzzleAttemptRequest` `{ moves }` (lances do solucionador em UCI, até o primeiro errado, no máximo 32) → `PuzzleAttemptResponse` `{ solved, rating, ratingDiff }`; só a primeira tentativa de um membro mexe no rating; convidado tem a tentativa guardada sem rating; visitante sem sessão só recebe o veredito | v0.9 |
| `GET /api/me/games?before=&limit=` | `GamesResponse`: `{ games: GameSummary[], next }`, partidas terminadas do usuário (sem as abortadas), mais novas primeiro; `limit` de 1 a 50 (padrão 20); passe `next` como `before` para a próxima página; 401 sem sessão | v0.8 |
| `GET /api/games/:id/pgn` | PGN em texto | planejado (C1.10) |

## Contas (`/api/auth/*`)

As rotas de conta são do [Better Auth](https://www.better-auth.com/docs) e respondem JSON. A sessão vai num cookie `HttpOnly`; o frontend usa o cliente `better-auth/react` em vez de chamar as rotas na mão. As principais:

| Rota | Corpo | Para quê |
| --- | --- | --- |
| `POST /api/auth/sign-up/email` | `{ email, password, name, username }` | Cria conta (senha de 8 a 128 caracteres, username de 3 a 20). Se houver sessão de convidado, as partidas dele passam para a conta nova |
| `POST /api/auth/sign-in/email` | `{ email, password }` | Entra com e-mail |
| `POST /api/auth/sign-in/username` | `{ username, password }` | Entra com username |
| `POST /api/auth/sign-in/anonymous` | `{}` | Entra como convidado (nome `GuestNNNN`) |
| `POST /api/auth/sign-in/social` | `{ provider: "github" \| "google", callbackURL }` | Login com GitHub ou Google, só quando as chaves estão configuradas |
| `POST /api/auth/sign-out` | `{}` | Sai |

`SessionUser`: `{ id, username, displayName, isGuest }`. Para convidados, `username` é `null` e `displayName` é o nome `GuestNNNN`.

Sem `DATABASE_URL` o servidor sobe sem contas: `/api/auth/*` e `/api/me` respondem 404 e `/api/config` traz `enabled: false`.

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
| `seek:start` | `{ pool }` | nada | Entra na fila de um ritmo de `SEEK_POOLS` (ex.: `"3+2"`), saindo de outra fila; precisa de sessão (convidado serve) |
| `seek:cancel` | `{}` | nada | Sai da fila |

### Servidor para cliente

| Evento | Payload | Quando |
| --- | --- | --- |
| `game:state` | `GameState` | Mudança que não é um lance (adversário entrou, partida começou) |
| `game:move` | `{ gameId, uci, san, fen, ply, clock }` | Depois de cada lance aceito |
| `game:draw-offer` | `{ gameId, by }` | Um jogador ofereceu empate |
| `game:over` | `{ gameId, status, result, winner }` | Fim da partida |
| `seek:matched` | `{ pool, gameId }` | Pareamento feito; vai para todas as conexões dos dois jogadores |

### Regras da partida online

- Quem cria a partida escolhe a cor (`white`, `black` ou `random`) e compartilha o link `/jogar/:id`. A primeira pessoa com sessão que entra pelo link senta no lugar vago e a partida começa. Os demais assistem.
- O relógio só corre depois que cada lado fez o primeiro lance (`clock.running`). Até lá, qualquer jogador pode abortar.
- Cada lance desconta o tempo pensado e soma o incremento. Lance que chega depois de o tempo acabar não vale: a partida termina por tempo.
- Quem fica sem tempo perde, exceto se o adversário tiver só o rei: aí é empate.
- Oferecer empate quando o adversário já ofereceu é aceitar. Jogar um lance recusa a oferta do adversário.
- Fim pelo tabuleiro: xeque-mate, afogamento, material insuficiente, repetição tripla e regra dos 50 lances.
- Erros HTTP fora de `/api/auth` vêm como `ErrorResponse`: `{ error: { code, message } }`.
- Limites (produção, ver `docs/seguranca.md`): passou do limite por IP, qualquer rota `/api/*` responde 429 `rate_limited` com `Retry-After` em segundos; corpo acima de 64 KB responde 413. No WebSocket, eventos acima do limite são descartados e o `ack` recebe `{ ok: false, error: { code: 'rate_limited' } }`; mensagens acima de 16 KB fecham a conexão.

### Pareamento

- Ritmos fixos em `SEEK_POOLS` (`packages/shared/src/matchmaking.ts`): 1+0, 2+1, 3+0, 3+2, 5+0, 5+3, 10+0, 10+5, 15+10 e 30+0.
- Quem procura um ritmo é pareado com quem já espera nele, por ordem de chegada; as cores são sorteadas e a partida já nasce com `status: "started"`.
- Fechar todas as conexões tira o jogador da fila. Quem estava na fila sem conexão (queda do servidor) é ignorado no pareamento.
- As filas ficam no Redis quando `REDIS_URL` está definido, e na memória do processo quando não está. Por enquanto o servidor roda num processo só.
- O rating ainda não entra no pareamento; isso vem com o Glicko-2 (C1.8).

### Rating

- Glicko-2 por ritmo (bullet, blitz, rápida, clássica), atualizado ao fim de cada partida valendo rating. Começa em 1500, desvio 350, volatilidade 0,06; τ = 0,5; desvio entre 45 e 350.
- Vale rating a partida de pareamento entre dois usuários com conta (convidado não tem rating). Partida por link é amistosa por enquanto. Partida abortada não conta.
- `PlayerInfo.rating` é o rating arredondado (o do início, em partida valendo rating) e `provisional` indica desvio acima de 110 (mostrado com "?").
- Ao fim de uma partida valendo rating, o servidor manda um `game:state` com `ratingDiff: { white, black }`.

### Chat da partida (v0.10)

- `chat:send` `{ gameId, text }` → `ack`. Só os dois jogadores escrevem, e convidado não escreve (`unauthorized`). O texto é aparado e pode ter de 1 a 200 caracteres (`bad_request`). Cada jogador manda no máximo 5 mensagens a cada 10 s em cada partida (`rate_limited`). Palavrões da lista `BLOCKED_WORDS` viram asteriscos (`censorChat`). O texto original fica guardado só para moderação.
- `chat:history` `{ gameId }` → `ack` com `ChatMessage[]`: as últimas 50 mensagens, as mais antigas primeiro. Só para os jogadores.
- `friend:challenge` (`ChallengeEvent`: `{ gameId, from: { id, username }, timeControl }`) vai para todas as conexões do amigo desafiado; aceitar é abrir `/jogar/:gameId`. Enquanto um membro tem o site aberto, uma conexão fica aberta só para isso e para marcar que ele está online.
- O servidor manda `chat:message` (`ChatMessage`: `{ id, gameId, userId, username, text, at }`) para todas as conexões dos dois jogadores.

### Códigos de erro

`bad_request`, `unauthorized`, `not_found`, `not_your_turn`, `illegal_move`, `game_over`, `rate_limited`, `internal`.

## Tipos principais

- `TimeControl`: `{ initialSeconds, incrementSeconds }`. `speedOf(tc)` classifica em `bullet` (< 3 min), `blitz` (< 8 min), `rapid` (< 25 min) ou `classical`, pela duração estimada de 40 lances (tempo inicial + 40 × incremento).
- `GameStatus`: `waiting`, `started` e os finais `aborted`, `checkmate`, `resign`, `timeout`, `stalemate`, `draw`.
- `GameResult`: `1-0`, `0-1`, `1/2-1/2` ou `*` enquanto não acabou.
- `ClockState`: `{ whiteMs, blackMs, updatedAt, running, now }`. Com `running`, o tempo de quem joga é `ms - (now - updatedAt)` no momento em que a mensagem chegou; daí em diante o cliente desconta pelo próprio relógio, só para exibir.
- `GameState.drawOffer`: lado com oferta de empate pendente, ou `null`.
- `Puzzle`: `{ id, fen, moves, rating, themes, gameUrl }` no formato da base aberta do Lichess: `fen` é a posição antes do lance do adversário, `moves[0]` é esse lance e o solucionador joga `moves[1]`, `moves[3]`... `puzzleVerdict(puzzle, lancesJogados)` dá `solved`, `correct` (certo até aqui) ou `wrong`; um xeque-mate diferente do esperado também resolve. O cliente usa para responder na hora; o servidor usa a mesma função para valer o rating.
- `Lesson`: conteúdo em `packages/shared/src/lessonContent.ts`, formato explicado em `docs/licoes.md`. `lessonVerdict(passo, lancesJogados)` dá `correct`, `wrong` ou `done`; o cliente usa para responder na hora.
- `PuzzleRatingInfo`: `{ rating, deviation, attempts, provisional }`, Glicko-2 em que o puzzle é o adversário (resolver é vitória).

## Histórico

| Versão | Data | Mudança |
| --- | --- | --- |
| v0.1 | 11/12/2026 | Primeira versão: partida, relógio, eventos de partida e `/health` |
| v0.22 | 13/12/2026 | `canChatPrivately(a, b)` em `classSafety`: `chat:send` responde `unauthorized` e `chat:history` vem vazio quando um dos jogadores tem menos de 18 anos |
| v0.21 | 13/12/2026 | Voz e vídeo das aulas: evento `class:media` (`ClassIdPayload` → `ClassMediaAccess` `{ url, token, canCamera, canSpeak }`, um token do LiveKit só para quem está na sala; o professor manda câmera e microfone, o aluno só o microfone, só em aula fechada e só com a vez; em aula aberta os alunos só ouvem). Código de erro `media_unavailable` quando o servidor não tem LiveKit. `url` vazia quer dizer o próprio site (o proxy repassa `/rtc`) |
| v0.20 | 11/12/2026 | Agenda das aulas: `ClassStatus` ganha `scheduled`; `ClassInfo.startsAt`, `durationMinutes`, `signups`, `signedUp`; `CreateClassRequest.startsAt` e `durationMinutes`; rotas `signup`, `start`, `review` e `/api/teachers/:username/reviews`; `TeacherStats` em `TeacherInfo`; código de erro `not_started` |
| v0.19 | 11/12/2026 | Sala de aula: `ClassInfo`, `ClassroomState`, `ClassChatMessage`, `CreateClassRequest`, `cleanArrows`, rotas `/api/classes`, eventos `class:join`, `class:leave`, `class:move`, `class:position`, `class:arrows`, `class:turn`, `class:chat`, `class:kick`, `class:end`, `class:state`, `class:closed`; códigos de erro das aulas; `ReportRequest.classId` |
| v0.18 | 11/12/2026 | Segurança das aulas: `CLASS_MIN_AGE`, `ADULT_AGE`, `AgeGroup`, `ageGroup`, `classAccess`, `canTeach`, `ClassVisibility`, rotas `/api/me/age`; pedido de professor exige adulto |
| v0.17 | 11/12/2026 | Professores voluntários: `TeacherApplication`, `TeacherInfo`, `TEACHER_LANGUAGES`, `teacherApplicationError`, rotas `/api/teachers` e `/api/teachers/application`, `PublicProfileResponse.teacher` |
| v0.16 | 11/12/2026 | Lições: `Lesson`, `LessonStep`, `LessonGoal`, `LESSONS`, `findLesson`, `lessonVerdict`, `lessonReply`, `lessonHint`, `LessonProgress`, rotas `/api/lessons/progress` e `/api/lessons/:id/progress` |
| v0.15 | 11/12/2026 | Explorador de aberturas: `OpeningName`, `ExplorerMove`, `ExplorerResponse`, `positionKey`, `explorerTotal`, `EXPLORER_MAX_PLIES`, `EXPLORER_MAX_MOVES`, `GET /api/openings` |
| v0.14 | 11/12/2026 | Limites: 429 `rate_limited` em `/api/*` e nos eventos do WebSocket, 413 para corpo acima de 64 KB |
| v0.13 | 11/12/2026 | Bloquear e denunciar: `REPORT_REASONS`, `ReportRequest`, `BlockedUser`, `BlocksResponse`, rotas `/api/blocks` e `/api/reports`, `PublicProfileResponse.blocked` |
| v0.12 | 11/12/2026 | Amigos: `FriendshipStatus`, `FriendInfo`, `FriendRequestInfo`, `FriendsResponse`, `FriendshipResponse`, `ChallengeRequest`, `ChallengeEvent`, rotas `/api/friends`, evento `friend:challenge`, `PublicProfileResponse.friendship`. A procura no pareamento termina quando fecha a conexão que procurou |
| v0.11 | 11/12/2026 | Perfil público: `PublicProfileResponse`, `GET /api/users/:username`, `GET /api/users/:username/games` |
| v0.10 | 11/12/2026 | Chat da partida: `ChatMessage`, `ChatSendPayload`, `censorChat`, `cleanChatText`, `BLOCKED_WORDS`, eventos `chat:send`, `chat:history` e `chat:message`; erro `rate_limited` no chat |
| v0.9 | 11/12/2026 | Puzzles: `Puzzle`, `PuzzleResponse`, `PuzzleAttemptRequest`, `PuzzleAttemptResponse`, `PuzzleRatingInfo`, `puzzleVerdict`, `GET /api/puzzles/next`, `GET /api/puzzles/:id`, `POST /api/puzzles/:id/attempt`; `RatingsResponse.puzzle` |
| v0.8 | 11/12/2026 | Histórico e PGN: `GameSummary`, `GamesResponse`, `GET /api/me/games`, `GET /api/games/:id/pgn` |
| v0.7 | 11/12/2026 | Rating: `PlayerInfo.provisional`, `GameState.ratingDiff`, `RatingDiff`, `RatingInfo`, `GET /api/me/ratings` |
| v0.6 | 11/12/2026 | Pareamento: `SEEK_POOLS`, `findPool`, eventos `seek:start`, `seek:cancel` e `seek:matched` |
| v0.5 | 11/12/2026 | `ClockState.now` (hora do servidor no envio) |
| v0.4 | 11/12/2026 | Partida online por link: `POST /api/games`, `GET /api/games/:id`, `ClockState.running`, `GameState.drawOffer`, `ErrorResponse`, `isValidTimeControl` |
| v0.3 | 11/12/2026 | `GET /api/config` (contas ligadas e provedores de login) |
| v0.2 | 11/12/2026 | Contas com Better Auth em `/api/auth/*`, `GET /api/me`, tipos `SessionUser` e `MeResponse` |
| v0.1.1 | 11/12/2026 | Listas `COLORS`, `SPEEDS`, `GAME_STATUSES` e `GAME_RESULTS` exportadas (usadas pelos enums do banco); tipos iguais |
