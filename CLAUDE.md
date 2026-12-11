# CLAUDE.md

Instruções para o Claude Code neste repositório. Contexto do projeto em [PROJECT.md](PROJECT.md); tarefas em [docs/tarefas.md](docs/tarefas.md).

## Comandos (da raiz)

- `pnpm install`: instala tudo (pnpm workspaces; `minimumReleaseAge` de 1 dia: não fixe versão publicada há menos de 24 h)
- `pnpm dev`: frontend (http://localhost:5173) e servidor (http://127.0.0.1:3000) juntos
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: o mesmo que o CI roda
- Um pacote só: `pnpm --filter @chessforall/server test`

## Estrutura

- `apps/web`: React 19 + Vite + Tailwind v4 + react-router + i18next
- `apps/server`: Fastify + Socket.IO; TypeScript roda direto no Node (sem build)
- `packages/shared`: tipos e eventos do contrato, importados como TypeScript fonte
- `docs/api-contract.md`: contrato explicado; o código em `packages/shared` é a fonte de verdade

## Regras

- O servidor é a autoridade: valida lances com chess.js e controla o relógio. Nunca confiar no cliente.
- Em `apps/server` e `packages/shared`: imports relativos com extensão `.ts`; nada de `enum`, `namespace` ou parameter properties (`erasableSyntaxOnly`).
- Mudou o contrato? Atualize `packages/shared`, `docs/api-contract.md` (tabela de histórico) e os dois lados no mesmo PR.
- Textos de interface sempre via i18n, em `apps/web/src/locales/pt-BR.json` e `en.json`.
- Código e nomes em inglês; docs e textos do projeto em pt-BR. Conventional Commits.
- Todo endpoint ou evento novo precisa de teste.
- Nada de serviço pago, nem assets ou textos copiados de outros sites de xadrez.
- Segurança: siga `docs/seguranca.md` (sem SQL concatenado, sem script inline por causa da CSP, segredos só no `.env`).
- Ao terminar uma tarefa, marque `[x]` em `docs/tarefas.md` e atualize "Estado atual" no `PROJECT.md`.
- Ao destravar uma tarefa do ChatGPT, escreva o prompt dela em `docs/prompt-chatgpt.md`.
