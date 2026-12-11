# chessForAll

Plataforma de xadrez 100% gratuita e open source: jogar online, análise de partidas com Stockfish no navegador, aulas ao vivo com professores voluntários e conteúdo para aprender.

> Cole este arquivo no começo de toda conversa com uma IA (Claude ou ChatGPT). Mantenha-o com no máximo uma página; detalhes vão para `docs/`.

## Documentos

- [docs/plano.md](docs/plano.md): visão, escopo, arquitetura, hospedagem e roadmap
- [docs/guia-time-de-ias.md](docs/guia-time-de-ias.md): papéis das IAs, fluxo Git, templates de prompt e revisão
- [docs/tarefas.md](docs/tarefas.md): lista de tarefas por fase, com dono (Claude ou ChatGPT) e status
- [docs/prompt-chatgpt.md](docs/prompt-chatgpt.md): prompt inicial e prompts de tarefa para o ChatGPT
- [docs/api-contract.md](docs/api-contract.md): contrato da API HTTP e dos eventos do WebSocket (só o Claude altera)

## Stack

- Monorepo TypeScript com pnpm workspaces
- Frontend: React + Vite + Tailwind CSS, i18next, chess.js, Stockfish WASM em Web Worker
- Backend: Node.js + Fastify (HTTP) + Socket.IO (tempo real); o servidor é a autoridade sobre as partidas
- Banco: PostgreSQL (Prisma ou Drizzle) e Redis
- Aulas ao vivo: LiveKit
- Testes e CI: Vitest, Playwright, GitHub Actions

## Pastas

- `apps/web` -> frontend (Claude)
- `apps/server` -> backend (Claude principal, ChatGPT apoio)
- `packages/shared` -> tipos e contrato da API (só o Claude altera)
- `docs/` -> documentação

## Convenções

- Código e nomes em inglês; textos da interface em pt-BR com i18n
- Commits no padrão Conventional Commits (`feat:`, `fix:`, `docs:`)
- Uma branch por tarefa (`claude/...` ou `gpt/...`) e um PR revisado antes do merge
- Todo endpoint novo precisa de teste
- Toda resposta de IA termina com a nota de passagem (modelo no guia)

## Estado atual

- Feito: repositório criado; README, PROJECT.md, plano e guia em `docs/`; fundação do frontend em `apps/web` (layout, tema, i18n, páginas provisórias)
- Em andamento: Fase 0 (Fundação)
- Próximo: monorepo na raiz, contrato inicial (tipos e eventos do WebSocket), servidor, CI e tabuleiro na tela (ver [docs/tarefas.md](docs/tarefas.md))
- Time: o Kimi está fora por enquanto; o Claude faz frontend e backend, o ChatGPT faz tarefas curtas
