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
- PostgreSQL: pelo Docker (Docker Desktop no Windows) ou instalado direto na máquina
- Redis é opcional: sem ele, as filas de pareamento ficam na memória do servidor

### Inicialização com Docker

Na raiz do repositório (no Windows, troque `cp` por `copy`):

```bash
cp .env.example .env
docker compose up -d
pnpm install
pnpm dev
```

Se o Docker reclamar de `port is already allocated`, outra coisa na máquina já usa a porta (por exemplo, um PostgreSQL instalado). Mude `POSTGRES_PORT` (ou `REDIS_PORT`) no `.env`, por exemplo para 5433, ajuste a porta no `DATABASE_URL` (ou `REDIS_URL`) e rode `docker compose up -d` de novo. O Redis e o LiveKit (voz e vídeo das aulas) são opcionais: `docker compose up -d postgres` sobe só o banco.

O servidor aplica as migrations do banco sozinho ao subir. Também dá para rodar à mão com `pnpm --filter @chessforall/server db:migrate`.

### Inicialização sem Docker (PostgreSQL instalado na máquina)

1. Abra o `psql` como o usuário administrador (no Windows: menu Iniciar → "SQL Shell (psql)", aperte Enter nos campos e digite a senha do usuário `postgres` definida na instalação).
2. Crie o usuário e o banco do projeto:

   ```sql
   CREATE ROLE chessforall WITH LOGIN PASSWORD 'chessforall';
   CREATE DATABASE chessforall OWNER chessforall;
   ```

3. Na raiz do repositório: `copy .env.example .env` (ou `cp` no Linux e no macOS), depois `pnpm install` e `pnpm dev`.

Se o seu PostgreSQL usa outra porta, usuário ou senha, ajuste o `DATABASE_URL` no `.env`.

### Conferindo

O frontend fica em http://localhost:5173 e o endpoint de saúde do servidor em http://127.0.0.1:3000/health. No terminal do `pnpm dev`, o servidor não deve mostrar "Could not use the database". Se mostrar, a mensagem diz o motivo (por exemplo, `role "chessforall" does not exist` quer dizer que falta o passo 2 acima) e o servidor sobe sem contas e sem partidas online; o resto funciona.

O servidor lê o `.env` da raiz sozinho. Os dados do PostgreSQL do Docker ficam no volume `postgres_data`.

Os puzzles iniciais (11 xeques-mates feitos para o chessForAll) entram sozinhos quando o servidor sobe. Para importar a base aberta de puzzles do Lichess (licença CC0), rode `pnpm --filter @chessforall/server db:puzzles --lichess`: baixa uns 300 MB e guarda os 100 mil puzzles mais bem avaliados (`--limit 0` importa todos, uns 5 milhões; `--file arquivo.csv.zst` usa um arquivo já baixado).

Para ter usuários e partidas de exemplo, rode `pnpm --filter @chessforall/server db:seed` (só apaga e recria os dados com id `seed-`). As partidas ficam em `/jogar/seed-game-1` a `/jogar/seed-game-10`.

Para encerrar os serviços do Docker, execute `docker compose down`. Para apagar também os dados locais do banco, use `docker compose down -v`.

As credenciais do `.env.example` são exclusivamente para desenvolvimento local. Não as reutilize em produção.

## Publicação

Para colocar o site no ar numa máquina com Docker (por exemplo, a VM grátis da Oracle Cloud), veja [docs/publicacao.md](docs/publicacao.md).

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
