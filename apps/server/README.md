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
| `NODE_ENV` | – | `production` em produção |

## Onde fica cada coisa

- `src/index.ts`: sobe o servidor
- `src/app.ts`: monta Fastify, CORS, `/health` e Socket.IO (usado também nos testes)
- `src/config.ts`: lê as variáveis de ambiente
- `src/socket/games.ts`: eventos de partida (por enquanto respondem `not_found`; a lógica entra na C1.5)
