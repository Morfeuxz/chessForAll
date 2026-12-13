# Tarefas: Claude e ChatGPT

_Atualizado em 11/12/2026. Kimi fora por enquanto: o Claude cuida do frontend e do backend._

Cada linha vira uma branch e um Pull Request. O Morfeu revisa e faz o merge. Ao terminar uma tarefa, marque `[x]` aqui no mesmo PR.

- **Claude** (Claude Code, escreve direto no repositório): arquitetura, contrato da API, frontend, backend, tempo real, segurança, revisão dos PRs do ChatGPT.
- **ChatGPT** (gratuito, pelo chat): tarefas curtas e fechadas, sempre em cima de código ou contrato que já existe: testes, scripts, documentação, traduções, funções pequenas.

Regra: uma tarefa do ChatGPT só começa quando a tarefa do Claude de que ela depende (coluna "Depende de") estiver no `main`.

## Fase 0: Fundação

Portão: esqueleto rodando localmente, tabuleiro na tela e CI verde.

| # | Dono | Tarefa | Depende de | Status |
| --- | --- | --- | --- | --- |
| C0.1 | Claude | Fundação do frontend em `apps/web` (layout, tema, i18n) | – | [x] |
| C0.2 | Claude | Lista de tarefas (este arquivo), prompts do ChatGPT e docs sem o Kimi | – | [x] |
| C0.3 | Claude | Monorepo pnpm na raiz: `apps/web`, `apps/server`, `packages/shared`, scripts `dev`, `build`, `lint`, `typecheck`, `test` | C0.1 | [x] |
| C0.4 | Claude | `packages/shared`: tipos iniciais (usuário, partida, lance, ritmo) e eventos do Socket.IO; `docs/api-contract.md` v0.1 | C0.3 | [x] |
| C0.5 | Claude | `apps/server`: Fastify + Socket.IO, rota `/health`, configuração por variáveis de ambiente, Vitest | C0.4 | [x] |
| C0.6 | Claude | CI no GitHub Actions (lint, typecheck, testes, build) e `CLAUDE.md` | C0.5 | [x] |
| C0.7 | Claude | Tabuleiro na tela com chess.js: jogo local de dois jogadores no mesmo aparelho | C0.3 | [x] |
| G0.1 | ChatGPT | `CONTRIBUTING.md` e modelo de PR em `.github/pull_request_template.md` | – | [x] |
| G0.2 | ChatGPT | `docker-compose.yml` com PostgreSQL e Redis, `.env.example` e seção "Rodando localmente" no README | C0.5 | [x] |
| G0.3 | ChatGPT | Testes das regras com chess.js (roque, en passant, promoção, xeque-mate, afogamento, três repetições) | C0.7 | [x] |

## Fase 1: MVP

Portão: MVP publicado e usado por alguém.

| # | Dono | Tarefa | Depende de | Status |
| --- | --- | --- | --- | --- |
| C1.1 | Claude | Jogar contra o computador: Stockfish WASM num Web Worker, níveis 1 a 8 | C0.7 | [x] |
| C1.2 | Claude | Esquema do banco (PostgreSQL + Drizzle) e migrations: usuários, partidas, lances, ratings | C0.5 | [x] |
| C1.3 | Claude | Contas: cadastro por e-mail e GitHub/Google com biblioteca pronta, sessão, jogar como convidado | C1.2 | [x] |
| C1.4 | Claude | Telas de login, cadastro e perfil | C1.3 | [x] |
| C1.5 | Claude | Partida online por link: servidor valida lances, relógio no servidor, reconexão | C1.2 | [x] |
| C1.6 | Claude | Tela da partida online: lobby, relógio, avisos de desconexão | C1.5 | [x] |
| C1.7 | Claude | Pareamento por ritmo (bullet, blitz, rápida) com Redis | C1.5 | [x] |
| C1.8 | Claude | Rating Glicko-2 por ritmo, atualizado ao fim da partida | C1.5 | [x] |
| C1.9 | Claude | Análise pós-partida: avaliação por lance no navegador, barra de vantagem, lista de lances com marcações, melhor lance | C1.1, G1.3 | [x] |
| C1.10 | Claude | Histórico de partidas, exportar e importar PGN (API e telas) | C1.5 | [x] |
| C1.11 | Claude | Publicação: kit pronto (Docker de produção, Caddy e guia em `docs/publicacao.md`); publicar de fato está adiado até a escolha do serviço e da conta | C1.3 a C1.10 | [ ] |
| G1.1 | ChatGPT | Script de seed do banco com usuários e partidas de exemplo | C1.2 | [x] |
| G1.2 | ChatGPT | Esquemas de validação dos formulários de conta (zod) e testes | C1.3 | [x] |
| G1.3 | ChatGPT | Função que classifica cada lance (imprecisão, erro, capivarada) pela perda de centipeões, com testes. Assinatura definida pelo Claude no C1.1 | C1.1 | [x] |
| G1.4 | ChatGPT | Testes do Glicko-2 com os exemplos do artigo de Glickman | C1.8 | [ ] |
| G1.5 | ChatGPT | Testes de importar e exportar PGN (cabeçalhos, comentários, variantes, PGN inválido) | C1.10 | [ ] |
| G1.6 | ChatGPT | Revisar e completar as traduções `pt-BR.json` e `en.json` | C1.6 | [ ] |
| G1.7 | ChatGPT | Notas da versão do MVP e atualização do README | C1.11 | [ ] |

## Fase 2: Comunidade

Portão: puzzles, chat e amigos funcionando. O plano previa começar só com o MVP publicado; o Morfeu decidiu seguir antes e publicar depois.

| # | Dono | Tarefa | Depende de | Status |
| --- | --- | --- | --- | --- |
| C2.1 | Claude | Puzzles no servidor: importação da base aberta do Lichess (CC0) e 11 puzzles iniciais, API e rating de puzzles | C1.8 | [x] |
| C2.2 | Claude | Tela de puzzles em /puzzles: resolver no tabuleiro, dica, solução e rating de puzzles no perfil | C2.1 | [x] |
| C2.3 | Claude | Chat na partida, com filtro de palavrões e limite de mensagens | C1.6 | [x] |
| C2.4 | Claude | Perfil público em /@/:usuario, com ratings e partidas recentes | C1.10 | [x] |
| C2.5 | Claude | Amigos: pedir e aceitar amizade, lista com quem está online, desafiar um amigo | C2.4 | [x] |
| C2.6 | Claude | Bloquear e denunciar: o bloqueio corta chat, desafios e pareamento; denúncias guardadas para moderação (ver `docs/moderacao.md`) | C2.3, C2.5 | [x] |
| G2.1 | ChatGPT | Testes extras de `parseLichessLine` e `puzzleVerdict` (promoção, linha quebrada, mate alternativo) | C2.1 | [ ] |
| G2.2 | ChatGPT | Lista de palavras do filtro do chat (pt-BR e inglês) e testes da função de filtro | C2.3 | [ ] |
| G2.3 | ChatGPT | Código de conduta (`CODE_OF_CONDUCT.md`) | – | [ ] |
| G2.4 | ChatGPT | Revisar as traduções das telas da Fase 2 (inclui nomes dos temas de puzzle, hoje em inglês) | C2.2 a C2.6 | [ ] |

## Fase 3: Aprender

Portão: lições e explorador de aberturas no ar; aulas ao vivo só abrem ao público depois da C3.5 (segurança das aulas), do código de conduta (G2.3) e da passada de segurança S4.

| # | Dono | Tarefa | Depende de | Status |
| --- | --- | --- | --- | --- |
| C3.1 | Claude | Explorador de aberturas: árvore de lances das partidas da plataforma (contagem e resultados por posição), nomes das aberturas da base aberta `lichess-org/chess-openings` (CC0), API e tela em /aberturas, também no /analisar | C1.10 | [x] |
| C3.2 | Claude | Lições: formato das lições (passos com texto, posição e lances esperados), progresso por conta, API | C1.3 | [x] |
| C3.3 | Claude | Tela /aprender: trilhas iniciante, intermediário e avançado, exercícios no tabuleiro, progresso; primeira trilha de iniciante | C3.2 | [x] |
| C3.4 | Claude | Professores voluntários: pedido para ser professor, aprovação pela moderação (linha de comando por enquanto), selo no perfil | C2.4 | [x] |
| C3.5 | Claude | Segurança das aulas: ano de nascimento na conta, menores de 13 fora das aulas ao vivo, de 13 a 17 só em aulas abertas (qualquer membro pode assistir), só adultos dão aula, sem mensagem privada; regras em `docs/aulas-seguranca.md`, com a lista do que a sala (C3.6) precisa cumprir: registro da aula, denúncia na sala, filtro do chat | C3.4, C2.6 | [x] |
| C3.6 | Claude | Sala de aula em tempo real: tabuleiro compartilhado (professor move, monta posição, desenha setas), alunos assistindo, chat com filtro, professor pode passar a vez a um aluno | C3.5 | [x] |
| C3.7 | Claude | Agenda: professor marca aulas, alunos se inscrevem, lista em /aulas, horas dadas e avaliação dos alunos no perfil do professor | C3.6 | [x] |
| C3.8 | Claude | Voz e vídeo nas aulas com LiveKit (open source). **Antes:** o Morfeu escolhe entre hospedar o LiveKit no próprio servidor ou criar conta no LiveKit Cloud (plano grátis). Escolha: LiveKit no próprio servidor | C3.6 | [x] |
| C3.9 | Claude | Sons no tabuleiro: lance, captura, roque, promoção, xeque, início e fim de partida, pouco tempo no relógio; feitos no navegador com Web Audio (sem arquivos de áudio de terceiros); botão de som no topo | C1.4 | [x] |
| G3.1 | ChatGPT | Textos da trilha de iniciante (pt-BR e inglês) no formato da C3.2: como cada peça anda, xeque, mate, roque, en passant, promoção | C3.2 | [ ] |
| G3.2 | ChatGPT | Testes da árvore de aberturas (posições iguais por ordens diferentes de lances, contagem de resultados, nome da abertura mais específica) | C3.1 | [ ] |
| G3.3 | ChatGPT | Guia do professor voluntário (`docs/guia-professor.md`): como dar aula, regras com menores, como denunciar | C3.5 | [ ] |
| G3.4 | ChatGPT | Revisar as traduções das telas da Fase 3 | C3.3 a C3.7 | [ ] |

## Fase 4: Treinador

Portão: começa só quando o Morfeu der o sinal. Antes de abrir ao público, os comentários do treinador revisados nas duas línguas (G4.1, G4.3).

| # | Dono | Tarefa | Depende de | Status |
| --- | --- | --- | --- | --- |
| C4.1 | Claude | Classificação dos lances em `packages/shared`: melhor, bom, imprecisão, erro, erro grave, brilhante, a partir da avaliação antes e depois (reaproveita a lógica do /analisar) e precisão de 0 a 100 por lado | C1.9 | [x] |
| C4.2 | Claude | Motivos no tabuleiro para o comentário: peça deixada sem defesa, material perdido ou ganho, mate perdido ou encontrado, garfo, cravada, xeque | C4.1 | [x] |
| C4.3 | Claude | Formato das falas do treinador: frases prontas por tipo de lance e motivo, com variáveis (peça, casa, melhor lance), em pt-BR e inglês | C4.2 | [x] |
| C4.4 | Claude | Tela "Jogar com treinador" em /treinador: partida contra o computador, balão do treinador a cada lance, dica antes de jogar, desfazer o último lance, escolha de personagem e nível | C4.3 | [ ] |
| C4.5 | Claude | Relatório no fim da partida: precisão, contagem por tipo de lance, momentos decisivos com o melhor lance, gráfico da avaliação, abrir no /analisar; também para partidas online já jogadas | C4.1 | [ ] |
| C4.6 | Claude | Lições com treinador: os passos das lições de /aprender podem ter falas do treinador e exercícios contra ele | C4.4, C3.3 | [ ] |
| G4.1 | ChatGPT | Escrever as frases do treinador (pelo menos 5 por tipo de lance e motivo) em pt-BR e inglês, no formato da C4.3 | C4.3 | [ ] |
| G4.2 | ChatGPT | Testes da classificação e da precisão com posições conhecidas | C4.1 | [ ] |
| G4.3 | ChatGPT | Revisar as traduções das telas da Fase 4 | C4.4, C4.5 | [ ] |

## Fase 5: Escala

Torneios (arena e suíço), antitrapaça, painel de moderação e PWA. As tarefas são detalhadas quando a Fase 4 acabar.

## Segurança (S): repetir antes de cada publicação

Uma passada de segurança no fim de cada fase e antes de publicar, seguindo o checklist de [`docs/seguranca.md`](seguranca.md).

| # | Dono | Tarefa | Depende de | Status |
| --- | --- | --- | --- | --- |
| S1 | Claude | Segredos e banco: servidor recusa valores de exemplo em produção, papel do banco sem superusuário, Redis com senha, rede interna, portas de dev só em 127.0.0.1, `pnpm audit` | C1.11 | [x] |
| S2 | Claude | Aplicação: limites por IP e por conexão, tamanho máximo de corpo e de mensagem, cookies seguros, cabeçalhos de segurança e CSP no Caddy, `docs/seguranca.md` | S1 | [x] |
| S3 | Claude | Passada antes de publicar o MVP: checklist completo de `docs/seguranca.md` no servidor de verdade | C1.11 | [ ] |
| S4 | Claude | Passada no fim da Fase 3 (aulas ao vivo: vídeo, menores de idade, permissões de câmera e microfone) | Fase 3 | [x] |
| S5 | Claude | Passada no fim da Fase 4 | Fase 4 | [ ] |

## Revisões

- Cada PR do ChatGPT é revisado pelo Claude antes do merge.
- Cada PR do Claude pode receber uma primeira leitura do ChatGPT com o prompt de revisão do [guia](guia-time-de-ias.md#ciclo-de-revisão).
