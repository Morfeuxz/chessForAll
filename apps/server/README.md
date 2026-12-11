# apps/server (backend do chessForAll)

Node.js + Fastify (HTTP) + Socket.IO (tempo real). O servidor é a autoridade sobre as partidas.

O TypeScript roda direto no Node (remoção de tipos nativa, Node 22.18 ou mais novo): não há etapa de build. Por isso os imports usam a extensão `.ts` e só sintaxe que pode ser apagada (nada de `enum` nem `namespace`).

## Comandos

Da raiz do repositório:

```bash
pnpm install
pnpm --filter @chessforall/server dev    # http://127.0.0.1:3000, reinicia ao salvar
pnpm --filter @chessforall/server test   # Vitest
```

Teste rápido: `curl http://127.0.0.1:3000/health`.

Sem `DATABASE_URL`, o servidor sobe sem contas. Com o banco: rode `db:migrate` uma vez e as rotas `/api/auth/*` e `/api/me` passam a existir. Em desenvolvimento o Vite repassa `/api` e `/socket.io` para o servidor, então o frontend e a API ficam na mesma origem (`http://localhost:5173`).

Login com GitHub: crie um OAuth App em GitHub > Settings > Developer settings, com callback `http://localhost:5173/api/auth/callback/github`. Google: crie credenciais OAuth no Google Cloud Console com callback `http://localhost:5173/api/auth/callback/google`. Os dois são gratuitos e opcionais.

## Variáveis de ambiente

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP e WebSocket |
| `HOST` | `127.0.0.1` (`0.0.0.0` em produção) | Interface de rede |
| `CORS_ORIGINS` | `http://localhost:5173` | Origens do frontend permitidas, separadas por vírgula |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error`, `silent` |
| `LOG_PRETTY` | `true` fora de produção | `false` para logs em JSON |
| `DATABASE_URL` | – | PostgreSQL, ex.: `postgres://chessforall:chessforall@localhost:5432/chessforall` |
| `PUBLIC_URL` | a primeira origem de `CORS_ORIGINS` | Endereço por onde o navegador chega na API (usado no retorno do login com GitHub/Google) |
| `BETTER_AUTH_SECRET` | um valor fixo só para desenvolvimento | Segredo das sessões, com 32 caracteres ou mais. Obrigatório em produção: `openssl rand -base64 32` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | – | Ativa o login com GitHub |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | – | Ativa o login com Google |
| `NODE_ENV` | – | `production` em produção |

## Banco de dados

PostgreSQL com [Drizzle ORM](https://orm.drizzle.team). O esquema fica em `src/db/schema.ts` e as migrations SQL em `drizzle/`.

```bash
pnpm --filter @chessforall/server db:generate   # cria uma migration depois de mudar schema.ts
pnpm --filter @chessforall/server db:migrate    # aplica as migrations no DATABASE_URL
pnpm --filter @chessforall/server db:studio     # navegador de dados do Drizzle
```

Os testes usam o PGlite (PostgreSQL em memória), então não precisam de Docker.

Tabelas: `user`, `session`, `account` e `verification` (formato do Better Auth, usado nas contas da C1.3; convidados são usuários anônimos), `game` (lances em UCI num array) e `rating` (Glicko-2 por ritmo). Os valores dos enums vêm de `packages/shared`.

## Onde fica cada coisa

- `src/index.ts`: sobe o servidor
- `src/app.ts`: monta Fastify, CORS, `/health` e Socket.IO (usado também nos testes)
- `src/config.ts`: lê as variáveis de ambiente
- `src/auth.ts`: contas com Better Auth (e-mail e senha, username, convidado, GitHub/Google)
- `src/db/`: esquema, cliente e script de migrations
- `src/games/live.ts`: regras e relógio de uma partida, sem I/O (fácil de testar)
- `src/games/service.ts`: partidas em andamento na memória, salvas no PostgreSQL a cada lance (sobrevivem a um reinício do servidor)
- `src/socket/games.ts`: eventos do Socket.IO; a sessão vem no cookie do handshake
