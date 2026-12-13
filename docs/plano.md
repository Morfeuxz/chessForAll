# Plano: plataforma de xadrez gratuita e open source

_Versão de 11/12/2026, copiada do documento original do projeto._

## Visão e princípios

Uma plataforma web de xadrez onde jogar, analisar e aprender é 100% gratuito, sem anúncios e sem plano pago, com todo o código aberto. A proposta é parecida em funcionalidades com os grandes sites de xadrez, mas com nome, identidade visual e design próprios.

- **Gratuito de verdade:** nenhuma funcionalidade atrás de paywall. O custo é sustentado por doações (estilo Open Collective / GitHub Sponsors), nunca por anúncios ou venda de dados.
- **Open source:** código sob licença AGPL-3.0, que obriga quem hospedar uma versão modificada a publicar o código também.
- **Análise no navegador:** o motor (Stockfish em WebAssembly) roda no computador do jogador, então análise ilimitada não custa servidor.
- **Aprender é central:** lições, puzzles e professores voluntários ao vivo são tão importantes quanto jogar.
- **Marca própria:** nome, logo, peças e tabuleiro originais. Não copiar layout, textos nem assets de chess.com ou outros sites.
- **Começar pequeno:** um MVP que funciona bem vale mais que dez funcionalidades pela metade.

## Escopo: MVP e depois

O MVP é jogar online contra pessoas e contra o computador, com análise grátis da partida depois. Todo o resto entra em fases.

| Funcionalidade | Fase | O que inclui |
| --- | --- | --- |
| Tabuleiro e regras | MVP | Movimentos legais, xeque-mate, empate, promoção, roque, en passant |
| Jogar contra o computador | MVP | Stockfish no navegador, níveis 1 a 8 |
| Contas | MVP | Cadastro por e-mail ou GitHub/Google, perfil simples, jogar como convidado |
| Partida online em tempo real | MVP | Pareamento por ritmo (bullet, blitz, rápida), relógio no servidor, desafio por link |
| Rating | MVP | Glicko-2 por ritmo |
| Análise pós-partida | MVP | Avaliação por lance, barra de vantagem, marcação de erros e imprecisões, melhor lance |
| Histórico e PGN | MVP | Lista de partidas, exportar e importar PGN |
| Puzzles | Fase 2 | Base aberta de puzzles do Lichess (licença CC0), rating de puzzles |
| Chat e amigos | Fase 2 | Chat na partida com filtro, lista de amigos, bloquear e denunciar |
| Professores ao vivo | Fase 3 | Salas de aula com tabuleiro compartilhado, voz/vídeo, agenda de voluntários |
| Lições interativas | Fase 3 | Trilhas para iniciante, intermediário e avançado, com exercícios |
| Explorador de aberturas | Fase 3 | Árvore de aberturas a partir das partidas da própria plataforma |
| Treinador nas partidas | Fase 4 | Partida contra o computador com um treinador que comenta cada lance (bom, imprecisão, erro grave, melhor lance), dica antes de jogar e relatório no fim (precisão, erros, lances brilhantes, momentos decisivos) |
| Torneios | Fase 5 | Arena e sistema suíço |
| Antitrapaça | Fase 5 | Comparação de lances com o motor, tempo por lance, revisão humana |
| App mobile | Fase 5 | PWA primeiro; app nativo só se fizer falta |
| Tradução | Contínuo | Português e inglês desde o início, i18n aberto à comunidade |

## Treinador nas partidas (Fase 4)

A ideia é parecida com as aulas com bot de outros sites, mas grátis e sem IA paga:

- O Stockfish roda no navegador (o mesmo do /analisar) e avalia cada lance do aluno logo depois que ele joga.
- A diferença de avaliação classifica o lance (melhor, bom, imprecisão, erro, erro grave, brilhante) com as regras que o /analisar já usa.
- O treinador "fala" com frases prontas, escritas por nós em pt-BR e inglês, escolhidas pelo tipo do lance e pelo motivo encontrado no tabuleiro (peça deixada sem defesa, mate perdido, garfo, ganho de material). Nada de modelo de linguagem: custo zero e nada de texto inventado.
- No fim sai um relatório: precisão de cada lado (0 a 100, a partir da perda média de avaliação), contagem por tipo de lance, os 3 momentos decisivos com o melhor lance, gráfico da avaliação e um link para revisar no /analisar.
- Personagens de treinador com nome e avatar próprios (desenhos nossos, nada copiado de outro site), com níveis de força diferentes.

## Arquitetura e stack

A recomendação é TypeScript de ponta a ponta, num monorepo: front em React, back em Node.js com WebSocket, PostgreSQL e Redis. Uma linguagem só facilita o trabalho de várias IAs diferentes e de quem for contribuir depois.

```
Navegador (React + Vite)                    Servidor (Node.js)
 ├─ Tabuleiro + chess.js       ── HTTP ──▶   Fastify (API REST)
 ├─ Stockfish WASM (Web Worker) ─ WebSocket ▶ Socket.IO (partidas ao vivo)
 └─ Sala de aula ── voz/vídeo ──▶ LiveKit           │
                                                    ├─ PostgreSQL (usuários, partidas, ratings)
                                                    └─ Redis (pareamento, relógios, presença)
```

| Camada | Escolha | Por quê |
| --- | --- | --- |
| Monorepo | pnpm workspaces com `apps/web`, `apps/server` e `packages/shared` | Tipos e regras do jogo compartilhados entre front e back |
| Front | React + TypeScript + Vite, Tailwind CSS, i18next | Stack popular, muito material de referência, fácil para IA gerar |
| Tabuleiro | [chessground](https://github.com/lichess-org/chessground) (GPL-3.0) ou react-chessboard (MIT) | Tabuleiro pronto, arrastar e soltar, setas e destaques |
| Regras | [chess.js](https://github.com/jhlywa/chess.js) no front e no back | Valida lances, gera PGN e FEN |
| Motor | [Stockfish WASM](https://github.com/nmrugg/stockfish.js) rodando num Web Worker | Análise e bot de graça, sem custo de servidor |
| Back | Node.js + Fastify (HTTP) + Socket.IO (tempo real) | Simples, rápido de aprender, bom para partidas ao vivo |
| Banco | PostgreSQL com Prisma ou Drizzle | Usuários, partidas, ratings, puzzles |
| Cache e filas | Redis | Fila de pareamento, relógios, presença online, rate limit |
| Autenticação | Biblioteca pronta com OAuth (GitHub, Google) e e-mail | Não escrever criptografia de senha na mão |
| Aulas ao vivo | [LiveKit](https://github.com/livekit/livekit) (Apache-2.0) para voz e vídeo | Open source, dá para hospedar ou usar o plano grátis |
| Testes e CI | Vitest, Playwright, GitHub Actions | CI grátis para repositório público |

Regra de ouro do tempo real: **o servidor é a autoridade**. O cliente só envia a intenção de lance; o servidor valida com chess.js, desconta o relógio e transmite para os dois jogadores. Isso evita trapaça básica e dessincronização.

## Professores ao vivo e de graça

Professor humano gratuito só escala com voluntários, então a plataforma precisa tornar o voluntariado fácil e reconhecido. A IA entra como apoio, não como substituta.

1. **Professores voluntários:** jogadores com rating alto ou título se cadastram, passam por uma verificação simples e abrem horários numa agenda.
2. **Salas de aula:** tabuleiro compartilhado em tempo real (o professor move, desenha setas, monta posições), chat, e voz/vídeo via LiveKit. Aulas em grupo rendem mais por hora de voluntário que aulas individuais.
3. **Reconhecimento:** selo de professor no perfil, contagem de horas dadas, avaliações dos alunos. É o que mantém voluntários ativos.
4. **Segurança:** aulas com menores só em salas abertas ou gravadas, botão de denúncia, código de conduta e moderação. Isso precisa estar pronto antes de abrir a função ao público.
5. **Treinador automático (apoio):** explicação em linguagem natural dos erros da análise, usando o Stockfish para a avaliação e um modelo de IA para o texto. Como chamadas de IA custam dinheiro, deixar opcional e com limite diário, ou usar um modelo aberto hospedado pela própria comunidade.

## Referências open source

O Lichess já prova que um site de xadrez grande, gratuito e open source funciona, e é a melhor fonte de estudo. Vale ler o código como inspiração de arquitetura, respeitando as licenças.

| Projeto | O que aproveitar | Licença |
| --- | --- | --- |
| [lila](https://github.com/lichess-org/lila) (servidor do Lichess) | Como organizam partidas, pareamento, torneios e antitrapaça. É em Scala, então serve como estudo, não para copiar | AGPL-3.0 |
| [chessground](https://github.com/lichess-org/chessground) | Tabuleiro pronto para usar | GPL-3.0 |
| [Banco de dados do Lichess](https://database.lichess.org/) | Puzzles com tema e rating, partidas para explorador de aberturas | Puzzles CC0 |
| [Stockfish](https://github.com/official-stockfish/Stockfish) e [stockfish.js](https://github.com/nmrugg/stockfish.js) | Motor de análise e bot | GPL-3.0 |
| [chess.js](https://github.com/jhlywa/chess.js) | Regras, FEN, PGN | BSD-2 |
| [LiveKit](https://github.com/livekit/livekit) | Voz e vídeo nas aulas | Apache-2.0 |

Como o projeto usará peças GPL, a licença do projeto deve ser compatível: AGPL-3.0 resolve. Uma alternativa a considerar com honestidade: contribuir com o próprio Lichess (por exemplo, com tradução ou um módulo de aulas ao vivo) pode ter mais impacto que começar do zero. Como projeto de aprendizado, construir o seu continua valendo muito.

## Hospedagem com custo zero ou baixo

Dá para lançar o MVP por US$ 0 a 5 por mês: front estático de graça e um único servidor pequeno sempre ligado para o tempo real. O ponto crítico é que partidas ao vivo precisam de um servidor que não "dorme".

| Peça | Opção | Limite grátis | Observação |
| --- | --- | --- | --- |
| Front (site estático) | Cloudflare Pages | Requisições estáticas ilimitadas, 500 builds/mês | Melhor opção para o front |
| Servidor + WebSocket | Fly.io | Crédito de US$ 5/mês (exige cartão), até 3 máquinas pequenas | Mantém um app pequeno ligado o mês todo; cobre também um Postgres gerenciado de US$ 4 |
| Servidor + WebSocket | Oracle Cloud Always Free | VM ARM gratuita (limites de memória generosos; confirmar no cadastro) | Roda Node, Postgres e Redis juntos via Docker Compose; exige mais configuração |
| Servidor (só demo) | Render Free | 512 MB, dorme após 15 min sem tráfego, \~1 min para acordar | Ruim para partidas ao vivo; o Postgres grátis expira em 30 dias |
| Postgres | Neon ou Supabase (planos grátis) | Pequeno, suficiente para o MVP | Limites não verificados aqui; conferir no site |
| Redis | Upstash (plano grátis) ou Redis no mesmo servidor | Pequeno | No começo, Redis no mesmo servidor é mais simples |
| Voz e vídeo | LiveKit Cloud (plano grátis) ou LiveKit próprio | Limitado por minutos | Só necessário na Fase 3 |

Recomendação: desenvolver tudo localmente com Docker Compose; no lançamento, Cloudflare Pages para o front e Fly.io (ou uma VM Oracle grátis) para servidor, Postgres e Redis. Quando houver usuários, abrir doações para cobrir o crescimento. Limites de Cloudflare, Fly.io e Render conferidos em [flaviocopes.com](https://flaviocopes.com/hosting-free-tiers.md) (set/2026); os demais são aproximados.

## Roadmap em fases

O MVP fica no ar em cerca de 2 a 3 meses; aulas ao vivo chegam na Fase 3, depois que a comunidade e a moderação existirem.

| Fase | Nome | Entregas | Portão para avançar |
| --- | --- | --- | --- |
| 0 | Fundação | Monorepo, CI, Docker Compose, contrato inicial, tabuleiro na tela | Esqueleto rodando localmente e CI verde |
| 1 | MVP | Contas, jogar contra o computador, partida online, rating, análise, PGN | MVP publicado e usado por alguém |
| 2 | Comunidade | Puzzles, chat, amigos, denúncia | Comunidade ativa e moderação funcionando |
| 3 | Aprender | Professores ao vivo, lições, explorador de aberturas | Código de conduta e segurança de menores prontos |
| 4 | Treinador | Partidas e lições com treinador que comenta os lances, relatório detalhado no fim | Comentários revisados nas duas línguas |
| 5 | Escala | Torneios, antitrapaça, PWA | – |

Segurança não é uma fase só: ao fim de cada fase, e sempre antes de publicar, há uma passada de segurança (tarefas S em `docs/tarefas.md`) com o checklist de `docs/seguranca.md`.

As durações são estimativas para uma pessoa trabalhando meio período com as IAs, e os portões são sugestões: ajuste à sua disponibilidade.

## Divisão de tarefas entre as IAs

Cada IA recebe tarefas pequenas e fechadas, sempre a partir de um contrato escrito (tipos em `packages/shared` e a lista de eventos do WebSocket). Você revisa e faz o merge; nenhuma IA mexe na área da outra sem passar por você. O fluxo de trabalho da equipe está em [guia-time-de-ias.md](guia-time-de-ias.md).

> Atualização de 11/12/2026: o Kimi saiu do time por enquanto. O Claude assumiu o frontend além do backend, e a lista de tarefas detalhada fica em [tarefas.md](tarefas.md).

| Área | Claude Pro (front, back e arquitetura) | ChatGPT Free (back e tarefas simples) |
| --- | --- | --- |
| Fundação | Monorepo, layout, tema, i18n, contratos de API e WebSocket, servidor, CI | Docker Compose, `.env.example`, CONTRIBUTING, modelo de PR |
| Jogar contra o computador | Tela do jogo, tabuleiro, Web Worker do Stockfish, níveis | Testes das regras com chess.js |
| Contas | Autenticação, sessões, OAuth, telas de login e perfil | Validação de formulários e testes |
| Partida online | Pareamento, relógio no servidor, servidor como autoridade, reconexão, lobby | Testes de carga simples, logs |
| Rating | Glicko-2, atualização após a partida, gráfico no perfil | Testes com casos conhecidos |
| Análise | Barra de vantagem, lista de lances, setas, API de PGN | Classificação de erros por perda de centipeões |
| Puzzles | Tela de puzzle, rating de puzzles, seleção por tema | Script de importação do CSV do Lichess |
| Professores | Sala de aula, salas, permissões, LiveKit, moderação | Notificações, textos do código de conduta |
| Qualidade | Revisão de segurança e de PRs, testes Playwright | Testes unitários, documentação, traduções |

Por que essa divisão: o Claude fica com o que é difícil de acertar e caro de errar (tempo real, autenticação, consistência de dados) e, sem o Kimi, também com as telas, para manter front e back coerentes. O ChatGPT Free fica com tarefas curtas e bem definidas, sempre em cima de código ou contrato que já existe.

## Riscos e próximos passos

O maior risco é o escopo: um site completo como os grandes levou anos e muitas pessoas. Foco total no MVP até ele estar no ar.

| Risco | Como reduzir |
| --- | --- |
| Escopo grande demais | Só começar a Fase 2 com o MVP publicado e usado por alguém |
| Código inconsistente entre IAs | Contratos em `packages/shared`, lint e testes no CI, você revisa todo merge |
| Trapaça com motor | Servidor como autoridade desde o início; antitrapaça de verdade na Fase 5 |
| Segurança de menores nas aulas | Código de conduta, salas abertas ou gravadas, denúncia, antes de lançar professores |
| Custo crescer com usuários | Análise no navegador, doações, servidor único bem dimensionado |
| Problemas de marca ou licença | Nome e assets próprios; licença AGPL-3.0; créditos aos projetos usados |

Próximos passos:

- [x] Escolher o nome do projeto (chessForAll); falta checar o domínio
- [x] Criar o repositório no GitHub
- [x] Fundação do frontend em `apps/web`
- [ ] Seguir a lista de tarefas em [tarefas.md](tarefas.md): monorepo, contrato inicial, servidor, CI, tabuleiro na tela
