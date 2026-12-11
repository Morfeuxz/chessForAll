# ♟️ chessForAll

**Xadrez para todos: jogar, analisar, aprender e ter aula com professores, tudo de graça e com código aberto.**

O chessForAll é uma plataforma web de xadrez livre e de código aberto. A ideia é oferecer o que as grandes plataformas oferecem (partidas online, análise com engine, aulas e conteúdo para aprender) sem paywall: nenhum recurso essencial fica atrás de assinatura.

> 🚧 **Status:** projeto no começo (Fase 0, fundação). Já dá para jogar uma partida local em `/jogar`; o resto deste README descreve a visão, a arquitetura e o roteiro.

---

## ✨ O que a plataforma vai ter

| Recurso | Descrição |
|---|---|
| **Jogar online** | Partidas em tempo real com vários ritmos (bullet, blitz, rápidas, clássicas), rating e histórico de partidas. |
| **Jogar contra o computador** | Bot com níveis de dificuldade ajustáveis. |
| **Análise grátis** | Stockfish rodando no próprio navegador (WebAssembly): análise ilimitada, sem custo de servidor e sem limite diário. |
| **Professores ao vivo, de graça** | Aulas em tempo real com tabuleiro compartilhado, voz e vídeo, dadas por professores voluntários. |
| **Aprender** | Puzzles, lições interativas e trilhas de estudo do iniciante ao avançado. |
| **Comunidade** | Perfis, amigos, chat e clubes. |

## 🧱 Stack proposta

Tudo em **TypeScript**, organizado como monorepo com **pnpm workspaces**:

```
chessforall/
├── apps/
│   ├── web/        # Front-end: React + Vite + Tailwind
│   └── server/     # Back-end: Node.js + Fastify + Socket.IO
└── packages/
    └── shared/     # Tipos, regras e utilitários comuns (front e back)
```

- **Front-end:** React, Vite, Tailwind CSS
- **Back-end:** Node.js, Fastify, Socket.IO. O servidor é a autoridade sobre as partidas (valida lances e controla o relógio), para evitar trapaça.
- **Banco de dados:** PostgreSQL (dados permanentes) e Redis (partidas em andamento, filas de pareamento, cache)
- **Engine:** Stockfish compilado para WebAssembly, executado no navegador
- **Aulas ao vivo:** LiveKit (áudio e vídeo em tempo real, open source)
- **Hospedagem pensada para custo zero:** Cloudflare Pages no front; Fly.io ou uma VM Always Free da Oracle no back

> A stack ainda é uma proposta e pode mudar conforme o projeto avança.

## 🗺️ Roteiro

| Fase | Nome | Entregas principais |
|---|---|---|
| **0** | Fundação | Monorepo, ferramentas (lint, testes, CI), tabuleiro na tela, regras de xadrez compartilhadas |
| **1** | MVP | Contas, partidas online, jogar contra o bot, rating, análise com Stockfish |
| **2** | Comunidade | Puzzles, perfis, amigos, chat, clubes |
| **3** | Aprender | Professores ao vivo, salas de aula, lições e trilhas de estudo |
| **4** | Escala | Desempenho, moderação, anti-trapaça, apps mobile |

## 🤖 Como o projeto é construído: um time de IAs

O chessForAll também é um experimento de como coordenar várias IAs como um time de desenvolvimento, cada uma com seu papel:

| IA | Papel |
|---|---|
| **Claude** (Pro) | Arquitetura, front-end, back-end e revisão de código |
| **ChatGPT** (gratuito) | Back-end e tarefas mais simples (testes, scripts, documentação) |

Cada tarefa vira uma branch e um Pull Request. Nada entra na `main` sem revisão.

📋 Lista de tarefas por fase: [docs/tarefas.md](docs/tarefas.md)

📘 Guia completo do fluxo de trabalho: [docs/guia-time-de-ias.md](docs/guia-time-de-ias.md)

📄 Plano completo da plataforma: [docs/plano.md](docs/plano.md)

🧭 Resumo de uma página para colar em toda conversa com uma IA: [PROJECT.md](PROJECT.md)

## Rodando localmente

### Pré-requisitos

- Node.js 22.18 ou mais recente
- pnpm
- Docker com Docker Compose

### Inicialização

Na raiz do repositório:

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm --filter @chessforall/server db:migrate
pnpm dev
```

O frontend fica em http://localhost:5173 e o endpoint de saúde do servidor em http://127.0.0.1:3000/health.

O Docker Compose inicia apenas PostgreSQL e Redis; o frontend e o servidor rodam diretamente na máquina com pnpm. Os dados do PostgreSQL ficam no volume nomeado `postgres_data`.

O servidor lê o `.env` da raiz sozinho em `pnpm dev`. Rode o `db:migrate` de novo sempre que puxar mudanças no banco (pasta `apps/server/drizzle`). Sem o `DATABASE_URL`, o servidor sobe sem contas e sem partidas online, e o resto funciona. Sem Redis, as filas de pareamento ficam na memória do servidor, o que basta para desenvolver.

Para ter usuários e partidas de exemplo, rode `pnpm --filter @chessforall/server db:seed` (só apaga e recria os dados com id `seed-`). As partidas ficam em `/jogar/seed-game-1` a `/jogar/seed-game-10`.

Para encerrar os serviços de dados, execute `docker compose down`. Para apagar também os dados locais do banco, use `docker compose down -v`.

As credenciais do `.env.example` são exclusivamente para desenvolvimento local. Não as reutilize em produção. O servidor ainda não consome `REDIS_URL`; a variável fica documentada para a integração futura.

## 🤝 Como contribuir

Contribuições são bem-vindas, de pessoas e de IAs!

1. Faça um fork do repositório
2. Crie uma branch para a sua tarefa: `git checkout -b feat/minha-feature`
3. Faça commits pequenos e com mensagens claras
4. Abra um Pull Request explicando o que mudou e por quê

## 📜 Licença

A licença proposta é a **AGPL-3.0**, que garante que o projeto, e qualquer versão dele oferecida como serviço online, continue aberto. A escolha ainda não foi oficializada; o arquivo `LICENSE` será adicionado em breve.

---

Feito com ♟️ para que qualquer pessoa possa aprender e jogar xadrez, de graça.
