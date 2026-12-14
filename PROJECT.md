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

- Feito: docs e lista de tarefas; monorepo pnpm; frontend em `apps/web` (layout, tema, i18n, partida local e contra o computador em /jogar, com Stockfish no navegador; entrar, criar conta e perfil); `packages/shared` com o contrato v0.22; servidor em `apps/server` (`/health`, Socket.IO, esquema do banco com Drizzle, contas com Better Auth, partida online por link ou por pareamento automático, com relógio no servidor e tela em /jogar/:id; filas no Redis; rating Glicko-2 por ritmo); análise pós-partida em /analisar com Stockfish no navegador; histórico em /partidas; exportar e importar PGN; kit de publicação (Docker de produção, Caddy, guia em `docs/publicacao.md`); puzzles em /puzzles (base aberta do Lichess e 11 iniciais, dica, solução, rating de puzzles no perfil); chat entre os jogadores na partida, com filtro de palavrões; perfil público em /@/:usuario; amigos em /amigos (pedidos, quem está online, desafios); bloquear e denunciar (`docs/moderacao.md`); explorador de aberturas em /aberturas e no /analisar (partidas da plataforma, nomes da base aberta lichess-org/chess-openings); lições em /aprender (trilhas por nível, exercícios no tabuleiro, progresso no navegador e na conta; formato em `docs/licoes.md`); professores voluntários (pedido no perfil, aprovação com `pnpm db:teachers`, selo no perfil público, lista em /professores); regras de segurança das aulas (ano de nascimento, idades, só adultos dão aula; `docs/aulas-seguranca.md`); aulas ao vivo em /aulas (tabuleiro do professor, vez do aluno, setas, chat com registro, remover aluno, denúncia na sala; agenda com inscrição, horas dadas e avaliações no perfil do professor; voz e vídeo com LiveKit no próprio servidor); sons no tabuleiro (lance, captura, roque, promoção, xeque, início e fim, pouco tempo) com botão de som no topo; reforço de segurança S1 e S2 (servidor recusa segredos fracos em produção, banco com papel restrito, Redis com senha, limites de requisição, CSP; ver `docs/seguranca.md`); CI
- Em andamento: Fase 3 (Aprender): as tarefas do Claude (C3.1 a C3.9) e a passada de segurança S4 estão prontas; faltam as do ChatGPT (G3.1 a G3.4) e, da Fase 2, G2.1 a G2.4. Fase 4 (Treinador) começou: classificação dos lances (com "brilhante") e precisão de 0 a 100 em `packages/shared` (C4.1) e motivos no tabuleiro para os comentários: garfo, cravada, sacrifício, peça sem defesa, mate achado, perdido ou permitido (C4.2); falas do treinador em pt-BR e inglês, com variantes e variáveis (C4.3, `docs/treinador.md`); tela "Jogar com treinador" em /treinador, com três treinadores (Nina, Rafa, Mestre Ivo), comentário a cada lance, dica, desfazer e seta do melhor lance (C4.4); relatório da partida no /analisar, para qualquer partida (precisão, lances por tipo, gráfico da vantagem, momentos decisivos; C4.5); próximo: lições com treinador (C4.6). Faltam as do ChatGPT: G4.1 a G4.3
- Adiado: publicar o MVP (C1.11); o kit está pronto, falta escolher o serviço e criar a conta
- Time: o Kimi está fora por enquanto; o Claude faz frontend e backend, o ChatGPT faz tarefas curtas
