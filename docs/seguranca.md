# Segurança

Como o chessForAll protege contas, banco de dados e segredos, e o checklist para repetir **antes de cada publicação**. Problemas de segurança encontrados por alguém de fora: abra uma issue sem detalhes e peça um contato privado.

## Segredos e `.env`

- Nenhum segredo vai para o Git: `.env` e `deploy/.env` estão no `.gitignore`. Os arquivos `*.env.example` só têm valores de exemplo.
- Em produção (`NODE_ENV=production`) o servidor **se recusa a iniciar** e lista o que está errado quando encontra:
  - `BETTER_AUTH_SECRET` de desenvolvimento ou com cara de exemplo (`change-me`, `secret`...);
  - `DATABASE_URL` faltando, com senha curta (menos de 16 caracteres) ou óbvia, ou com o usuário `postgres`/`root`;
  - `REDIS_URL` sem senha forte;
  - `PUBLIC_URL` ou `CORS_ORIGINS` sem `https` (ou `CORS_ORIGINS=*`);
  - `LIVEKIT_API_SECRET` com menos de 32 caracteres ou com cara de exemplo (o `secret` do modo de desenvolvimento), ou `LIVEKIT_PUBLIC_URL` sem `wss://`.
- Gere cada senha com `openssl rand -hex 24`, todas diferentes, e deixe o arquivo só para o dono: `chmod 600 deploy/.env`.
- Desenvolvimento usa senhas fracas de propósito (`chessforall`), mas o `docker-compose.yml` publica o Postgres e o Redis só em `127.0.0.1`: ninguém da rede alcança.

## Voz e vídeo (LiveKit)

- O LiveKit roda na mesma máquina (`deploy/compose.yml`). A sinalização passa pelo Caddy em `/rtc` (HTTPS); só as portas de mídia ficam abertas: 7881/tcp e 7882/udp. A API dele (7880) não é publicada: só o servidor e o Caddy chegam nela, pela rede interna do Docker.
- O servidor assina tokens curtos (4 h, uma aula) com as permissões mínimas; as regras com menores estão em `docs/aulas-seguranca.md`.
- Em desenvolvimento o `docker-compose.yml` roda o LiveKit em modo `--dev` (chave `devkey`/`secret`) com as portas só em `127.0.0.1`.

## Banco de dados (PostgreSQL)

- O app conecta com o papel `chessforall`, **sem** superusuário, sem `CREATEDB`/`CREATEROLE`, dono só do banco `chessforall`. O superusuário `postgres` fica para manutenção e backup. Quem cria o papel é `deploy/postgres-init.sh`, na primeira vez que o volume do banco nasce.
- `PUBLIC` não conecta em nenhum banco nem cria objetos no schema `public`.
- Postgres e Redis ficam numa rede interna do Docker (`internal: true`): sem porta publicada e sem saída para a internet.
- Todas as consultas passam pelo Drizzle, que manda os valores como parâmetros. Não monte SQL concatenando texto; o único `sql\`...\`` cru do servidor é uma constante.
- Senhas de conta ficam só como hash (Better Auth, scrypt); o teste `never stores the plain password` garante isso.
- Backup: `docker compose exec postgres pg_dump -U postgres chessforall` (ver `docs/publicacao.md`). Guarde o arquivo fora do servidor e com acesso restrito.

## Redis

- Exige senha (`--requirepass`); sem ela responde `NOAUTH`.
- Não grava em disco: só guarda as filas de pareamento, que podem se perder num reinício.

## Contas e sessão

- Cookie de sessão `HttpOnly` (scripts da página não leem), `SameSite=Lax` (outro site não manda num POST) e, em produção, `Secure` com prefixo `__Secure-` (só por HTTPS).
- Senha de 8 a 128 caracteres; nome de usuário validado pelo mesmo esquema do formulário.
- Origens aceitas pelo login e pelo WebSocket: só as de `CORS_ORIGINS`.

## Limites contra abuso

Ligados sempre em produção; em desenvolvimento com `RATE_LIMIT=on`. Contados por IP (atrás do Caddy, com `TRUST_PROXY=true`; o Caddy ignora `X-Forwarded-For` vindo do cliente).

| O quê | Limite | Resposta |
| --- | --- | --- |
| Qualquer rota `/api/*` | 300 por minuto por IP | 429 `rate_limited` com `Retry-After` |
| Entrar, criar conta, trocar senha | 10 por minuto por IP (o Better Auth ainda aplica os dele, mais rígidos) | 429 |
| Corpo de requisição HTTP | 64 KB | 413 |
| Mensagem do WebSocket | 16 KB | conexão fechada |
| Eventos do WebSocket | 50 a cada 10 s por conexão | evento descartado; quem espera resposta recebe `rate_limited` |
| Chat | 5 mensagens a cada 10 s | `rate_limited` |
| Denúncias | 10 por dia por membro | 429 |

O código fica em `apps/server/src/security/rateLimit.ts`.

## Navegador (cabeçalhos do Caddy)

`deploy/Caddyfile` manda em todas as respostas:

- `Content-Security-Policy`: só scripts, estilos, workers e conexões do próprio site; `'wasm-unsafe-eval'` existe só para o Stockfish (WebAssembly). Por isso não há script inline no `index.html` (o tema fica em `public/theme.js`). Se um recurso novo for bloqueado, ajuste a CSP no mesmo PR.
- `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (câmera e microfone só para o próprio site, por causa das aulas; o navegador ainda pede licença à pessoa) e `Cross-Origin-Opener-Policy`.

## Containers

- Servidor sem nenhuma capability do Linux (`cap_drop: ALL`) e com `no-new-privileges`; roda como usuário `node`, não root.
- Só o Caddy (80 e 443) e as portas de mídia do LiveKit (7881/tcp e 7882/udp) ficam publicados. O LiveKit também roda sem capabilities e com `no-new-privileges`.

## Dependências

- `pnpm audit --prod` em cada fase de segurança. Correções em dependências indiretas vão em `overrides` no `pnpm-workspace.yaml` (hoje: `ws >= 8.23`).
- Aceito por enquanto: alerta moderado do `esbuild 0.18` dentro do `drizzle-kit`, que é ferramenta de desenvolvimento e não vai para a imagem de produção.
- `minimumReleaseAge` de 1 dia protege contra pacotes recém-publicados e maliciosos; `allowBuilds` limita quem roda script de instalação.

## Passadas feitas

- **S1 e S2** (Fase 1): segredos, banco, Redis, limites, cookies e cabeçalhos (acima).
- **S4** (fim da Fase 3, 13/12/2026), sobre as aulas ao vivo e os menores de idade:
  - Voz e vídeo: permissões no token assinado pelo servidor, aluno nunca manda vídeo, em aula aberta aluno não fala, a API do LiveKit (7880) e o `/twirp` não passam pelo Caddy, só o `/rtc`. Detalhes em `docs/aulas-seguranca.md`.
  - **Corrigido:** o chat da partida era uma conversa a dois, ou seja, mensagem privada. Agora fica desligado quando um dos jogadores tem menos de 18 anos (`canChatPrivately`), como diz `docs/aulas-seguranca.md`.
  - Conferido: rotas e eventos novos da Fase 3 exigem conta e checam quem pode (professor, presente na sala, convidado, idade); sem SQL montado à mão (Drizzle); avaliações e inscrições não mostram o nome dos alunos; textos livres (apresentação, comentário, chat) passam pelo filtro e o React escapa tudo.
  - `pnpm audit --prod`: só o alerta já aceito do `esbuild` (acima).
  - Pendências conhecidas, para a Fase 5: limpeza automática do registro das aulas depois de 180 dias; painel de moderação; aulas que ninguém encerra ficam "ao vivo" na lista; sem servidor TURN, quem está atrás de rede muito fechada pode não conseguir áudio (a porta 7881/tcp resolve a maioria dos casos). Quem não informou o ano de nascimento é tratado como adulto no chat da partida (não há como saber); as aulas pedem o ano antes de entrar.

## Checklist antes de publicar

Repita a cada publicação (tarefa S de cada fase em `docs/tarefas.md`):

- [ ] `deploy/.env` com `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `REDIS_PASSWORD` e `LIVEKIT_API_SECRET` novos e diferentes; `chmod 600`.
- [ ] O servidor sobe em produção sem a mensagem `Unsafe production settings`.
- [ ] `docker compose ps`: só o Caddy (80, 443) e o LiveKit (7881, 7882/udp) com portas publicadas; `curl http://IP:7880` de fora não responde.
- [ ] `curl -I https://SEU_SITE/` mostra `content-security-policy` e `strict-transport-security`.
- [ ] Abrir o site e conferir no console do navegador que nada foi bloqueado pela CSP (jogar contra o computador, partida online, puzzles, uma aula com áudio e vídeo).
- [ ] `pnpm audit --prod`: nada alto ou crítico sem explicação aqui.
- [ ] Backup do banco testado (gerar e restaurar num banco de teste).
- [ ] Revisar este arquivo com o que mudou desde a última vez.
