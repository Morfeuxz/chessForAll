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

## Variáveis de ambiente

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP e WebSocket |
| `HOST` | `127.0.0.1` (`0.0.0.0` em produção) | Interface de rede |
| `CORS_ORIGINS` | `http://localhost:5173` | Origens do frontend permitidas, separadas por vírgula |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error`, `silent` |
| `LOG_PRETTY` | `true` fora de produção | `false` para logs em JSON |
| `DATABASE_URL` | – | PostgreSQL, ex.: `postgres://chessforall:chessforall@localhost:5432/chessforall` |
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
- `src/db/`: esquema, cliente e script de migrations
- `src/socket/games.ts`: eventos de partida (por enquanto respondem `not_found`; a lógica entra na C1.5)
