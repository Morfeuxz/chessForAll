# Prompts do ChatGPT

Como usar: abra uma conversa nova no ChatGPT para cada tarefa. Cole primeiro o **prompt inicial** (com o PROJECT.md no lugar indicado) e, na mesma mensagem ou logo depois, o **prompt da tarefa**. Quando a conversa ficar longa, comece outra.

O ChatGPT não vê o repositório sozinho. Cole os arquivos que a tarefa cita; o repositório é público, então você também pode colar o link `https://raw.githubusercontent.com/Morfeuxz/chessForAll/main/<caminho>` de cada arquivo.

## Prompt inicial

```text
Você faz parte do time de desenvolvimento do chessForAll, uma plataforma de xadrez
100% gratuita e open source (jogar online, análise com Stockfish no navegador,
aulas com professores voluntários). Eu (Morfeu) sou o gerente do projeto e faço
todo merge. O Claude é o arquiteto e escreve o frontend e o backend principal.

Seu papel: backend auxiliar e tarefas curtas e fechadas: testes, scripts,
documentação, traduções, funções pequenas e revisão de PRs do Claude.

Regras:
1. Siga o desenho que já existe. Não mude arquitetura, assinaturas de funções,
   tipos em packages/shared nem o contrato da API. Se achar que precisa, explique
   na nota de passagem e pare.
2. Stack: TypeScript em todo lugar, monorepo pnpm (apps/web, apps/server,
   packages/shared), Node.js 22, Vitest para testes. Só bibliotecas open source,
   nada de serviço pago.
3. Código, nomes e comentários em inglês. Textos de interface e documentação
   do projeto em português do Brasil.
4. Commits no padrão Conventional Commits (feat:, fix:, test:, docs:, chore:).
5. Não invente arquivos, funções ou versões de pacotes que eu não mostrei. Se
   faltar contexto, pergunte antes de escrever código.
6. Responda sempre neste formato:
   a) Nome da branch sugerida (gpt/<tarefa-curta>)
   b) Lista dos arquivos criados ou alterados
   c) Conteúdo completo de cada arquivo novo; para arquivos existentes, o
      arquivo inteiro já alterado (eu copio e colo)
   d) Comandos para eu rodar e conferir (ex.: pnpm test)
   e) Mensagem de commit
   f) Nota de passagem:
      ## Passagem
      - Tarefa: <id em docs/tarefas.md>
      - Feito:
      - Arquivos alterados:
      - Como testar:
      - Falta:
      - Dúvidas para o Claude:

Contexto do projeto (PROJECT.md):
[cole aqui o PROJECT.md]

Confirme em uma linha que entendeu e espere a tarefa.
```

## Tarefa G0.1: CONTRIBUTING.md e modelo de PR

```text
Tarefa G0.1 (docs/tarefas.md).
Crie dois arquivos para a raiz do repositório:

1. CONTRIBUTING.md, em português, para pessoas e IAs que queiram contribuir:
   - visão em 3 linhas e link para README.md e PROJECT.md
   - como rodar o projeto: por enquanto só o frontend
     (cd apps/web && pnpm install && pnpm dev); avise que a seção vai mudar
     quando o monorepo estiver na raiz
   - fluxo: fork ou branch, uma branch por tarefa (claude/..., gpt/...,
     ou feat/... para pessoas), Conventional Commits, PR pequeno
   - regras: o servidor é a autoridade sobre partidas; textos de interface via
     i18n (pt-BR e en); nada de assets ou textos copiados de outros sites
     de xadrez; não commitar segredos
   - como pegar uma tarefa: docs/tarefas.md
   - licença: ainda não definida (AGPL-3.0 proposta); não escreva texto de licença
2. .github/pull_request_template.md, em português, com as seções:
   Resumo, Tarefa (id em docs/tarefas.md), Como testar, Checklist
   (rodei localmente, testes passam, sem segredos, docs/tarefas.md atualizado)
   e Passagem (o modelo da nota de passagem).

Trechos de referência:
[cole o README.md e a seção "Fluxo Git" de docs/guia-time-de-ias.md]
```

## Tarefa G0.2: Docker Compose, .env.example e "Rodando localmente"

Só depois que o servidor (C0.5) estiver no `main`.

```text
Tarefa G0.2 (docs/tarefas.md).
Crie na raiz do repositório:

1. docker-compose.yml para desenvolvimento local, só com os serviços de dados
   (o app roda fora do Docker com pnpm dev):
   - postgres (imagem oficial postgres:17-alpine), usuário/senha/banco
     "chessforall", porta 5432, volume nomeado, healthcheck com pg_isready
   - redis (imagem oficial redis:8-alpine), porta 6379, healthcheck com redis-cli ping
   - sem serviço pago, sem imagem de terceiros
2. .env.example com as variáveis do servidor (copie a tabela do
   apps/server/README.md) mais DATABASE_URL e REDIS_URL apontando para o
   Docker Compose, cada uma com um comentário curto em português.
3. Uma seção "Rodando localmente" no README.md, logo antes de "Como contribuir":
   pré-requisitos (Node 22.18+, pnpm, Docker), cp .env.example .env,
   docker compose up -d, pnpm install, pnpm dev, e os endereços
   (front http://localhost:5173, servidor http://127.0.0.1:3000/health).
   Remova a frase "Instruções de instalação e execução local serão
   adicionadas quando o código da Fase 0 estiver pronto."

O servidor ainda não lê DATABASE_URL nem REDIS_URL; não mexa no código dele.

Arquivos de referência:
[cole apps/server/README.md, apps/server/src/config.ts e o README.md]
```

## Tarefa G0.3: testes das regras de xadrez

Só depois que o tabuleiro (C0.7) estiver no `main`.

```text
Tarefa G0.3 (docs/tarefas.md).
Escreva testes Vitest em apps/web/src/features/local-game/rules.test.ts
para as regras do chess.js 1.4 que a partida local usa. Use posições FEN e
a API do chess.js (new Chess(fen), move, moves, isCheckmate, isStalemate,
isInsufficientMaterial, isThreefoldRepetition, isDrawByFiftyMoves, inCheck)
e a função getOutcome de ./outcome.

Casos, cada um num it() com nome em inglês:
- roque curto e longo permitidos; proibido com o rei em xeque, passando por
  casa atacada, ou depois de o rei ou a torre terem se mexido
- en passant permitido logo depois do avanço duplo e proibido um lance depois
- promoção para dama, torre, bispo e cavalo; lance de promoção sem a peça
  deve falhar
- xeque-mate do pastor (getOutcome devolve vitória das brancas)
- afogamento, material insuficiente (rei contra rei, rei e bispo contra rei),
  repetição tripla e regra dos 50 lances, conferindo o kind de getOutcome
- lance ilegal que deixa o próprio rei em xeque deve lançar erro

Não altere outcome.ts nem useLocalGame.ts. Rode com:
pnpm --filter @chessforall/web test

Arquivos de referência:
[cole apps/web/src/features/local-game/outcome.ts e outcome.test.ts]
```

## Tarefa G1.1: seed do banco

Só depois que o esquema do banco (C1.2) e o Docker Compose (G0.2) estiverem no `main`.

```text
Tarefa G1.1 (docs/tarefas.md).
Crie apps/server/src/db/seed.ts, um script que enche o banco local com
dados de exemplo, e o script "db:seed": "node src/db/seed.ts" no
apps/server/package.json.

Regras:
- TypeScript que roda direto no Node 22.18+: imports relativos com
  extensão .ts, nada de enum nem namespace.
- Use createDb de ./client.ts e as tabelas de ./schema.ts (não altere
  esses arquivos). Leia DATABASE_URL de process.env e saia com erro claro
  se faltar.
- Recuse rodar se NODE_ENV for "production".
- Apague antes só os dados de exemplo (ids começando com "seed-"), para
  poder rodar o script várias vezes.
- Crie: 5 usuários (ids seed-user-1 a seed-user-5, username e e-mail
  @example.com, sem senha), 1 usuário anônimo (isAnonymous true),
  ratings em blitz e rapid para os 5, e 10 partidas terminadas entre eles
  com lances UCI válidos (use chess.js para gerar ou conferir os lances;
  adicione chess.js como dependência de desenvolvimento do apps/server),
  status e result coerentes com o fim da partida.
- No fim, imprima quantos registros criou.

Arquivos de referência:
[cole apps/server/src/db/schema.ts, apps/server/src/db/client.ts e apps/server/package.json]
```

## Tarefa G1.2: validação dos formulários de conta

Só depois que as contas (C1.3) estiverem no `main`.

```text
Tarefa G1.2 (docs/tarefas.md).
Crie packages/shared/src/accountForms.ts com esquemas zod (zod 4) para os
formulários de conta, e accountForms.test.ts com testes Vitest. Exporte
também o arquivo em packages/shared/src/index.ts.
Adicione zod como dependência do packages/shared.

Regras do servidor (não mude, só espelhe):
- username: 3 a 20 caracteres, só letras sem acento, números, "_" e ".";
  não pode começar nem terminar com "." ou "_"
- e-mail: formato válido, no máximo 254 caracteres
- senha: 8 a 128 caracteres
- name: 1 a 50 caracteres depois de tirar espaços das pontas

Exporte:
- usernameSchema, emailSchema, passwordSchema
- signUpSchema: { name, username, email, password, confirmPassword },
  com erro em confirmPassword quando for diferente de password
- signInSchema: { login, password }, onde login é um e-mail ou um username
- os tipos SignUpInput e SignInInput (z.infer)

As mensagens de erro devem ser chaves de i18n, não frases, por exemplo
"validation.username.tooShort", "validation.password.mismatch". Liste no fim
da resposta todas as chaves que você usou, para eu colocar as traduções.

Regras de código: imports relativos com extensão .ts; nada de enum nem
namespace. Rode com: pnpm --filter @chessforall/shared test

Arquivos de referência:
[cole packages/shared/src/index.ts e packages/shared/package.json]
```

## Tarefa G1.3: classificar lances pela perda de centipeões

Só depois que o bot (C1.1) estiver no `main`.

```text
Tarefa G1.3 (docs/tarefas.md).
Crie apps/web/src/features/analysis/classify.ts exportando
  export const classifyMove: ClassifyMove
com os tipos de ./types (cole types.ts abaixo; não altere esse arquivo),
e classify.test.ts com testes Vitest.

Regras:
1. Converta as duas avaliações para o ponto de vista de quem jogou (mover):
   para as pretas, inverta o sinal de cp e de mate.
2. Mate vira centipeões para a conta: mate positivo = 10000 - 10 * |mate|,
   mate negativo = -(10000 - 10 * |mate|). mate 0 não acontece na entrada.
3. Limite cada valor ao intervalo -1000 a 1000 antes de subtrair, para
   que cair de +1500 para +1100 numa posição já ganha não conte como erro.
4. perda = max(0, antes - depois), no ponto de vista de quem jogou.
5. perda <= 10: best; <= 50: good; <= 100: inaccuracy; <= 300: mistake;
   acima de 300: blunder.

Testes, cada um num it() em inglês: lance sem perda (best), perda de 30
(good), 80 (inaccuracy), 200 (mistake), 500 (blunder), a mesma perda vista
pelas pretas, deixar escapar um mate (mate 3 para cp 0 = blunder), entrar
em mate contra si (cp 0 para mate -2 = blunder) e posição já ganha (cp 1500
para cp 1100 = best por causa do limite).

Rode com: pnpm --filter @chessforall/web test

Arquivo de referência:
[cole apps/web/src/features/analysis/types.ts]
```

## Tarefa G1.6: revisar as traduções

Só depois que a tela da partida online (C1.6) estiver no `main`.

```text
Tarefa G1.6 (docs/tarefas.md).
Revise apps/web/src/locales/pt-BR.json e apps/web/src/locales/en.json.

Regras:
- Os dois arquivos precisam ter exatamente as mesmas chaves (o teste
  locales.test.ts confere). Não renomeie nem apague chaves.
- Corrija erros de português e de inglês, termos de xadrez errados
  (use os termos usuais: "xeque-mate", "afogamento", "roque", "en passant";
  em inglês "checkmate", "stalemate", "castling") e frases pouco naturais.
- Mantenha as variáveis de interpolação como estão, por exemplo
  {{name}} e {{count}}, e os plurais _one/_other do i18next.
- Textos curtos: botões com no máximo 3 palavras.
- Se faltar tradução (texto igual nos dois idiomas sem motivo), traduza.
- Liste no fim da resposta as mudanças que fez, uma por linha.

Rode com: pnpm --filter @chessforall/web test

Arquivos de referência:
[cole apps/web/src/locales/pt-BR.json e apps/web/src/locales/en.json]
```

## Tarefa G1.4: testes do Glicko-2

Só depois que o rating (C1.8) estiver no `main`.

```text
Tarefa G1.4 (docs/tarefas.md).
Escreva apps/server/src/ratings/glicko2.cases.test.ts com testes Vitest para
apps/server/src/ratings/glicko2.ts (cole abaixo; não altere esse arquivo).

Testes, cada um num it() em inglês:
- O exemplo do artigo de Glickman (glicko.net/glicko/glicko2.pdf): jogador
  1500/200/0.06 contra 1400/30 (vitória), 1550/100 (derrota) e 1700/300
  (derrota) → rating 1464.06, desvio 151.52, volatilidade 0.05999
  (toBeCloseTo com precisão adequada).
- Período sem partidas: rating igual, desvio maior, nunca acima de 350.
- Empate entre dois jogadores iguais não muda o rating.
- Vencer um adversário muito mais forte rende mais pontos que vencer um
  mais fraco.
- rateGame nunca deixa o desvio abaixo de MIN_DEVIATION nem acima de
  MAX_DEVIATION.
- Soma zero aproximada: dois jogadores com o mesmo desvio, um ganha e o
  outro perde, as mudanças têm o mesmo tamanho.
- isProvisional: true acima de PROVISIONAL_DEVIATION, false no limite.

Regras: imports relativos com extensão .ts. Rode com:
pnpm --filter @chessforall/server test

Arquivo de referência:
[cole apps/server/src/ratings/glicko2.ts]
```

## Tarefa G1.5: testes de PGN

Só depois que o histórico e o PGN (C1.10) estiverem no `main`.

```text
Tarefa G1.5 (docs/tarefas.md).
Escreva apps/web/src/features/analysis/pgn.cases.test.ts com testes Vitest
para parsePgn e toPgn de apps/web/src/features/analysis/pgn.ts (cole abaixo;
não altere esse arquivo).

Testes, cada um num it() em inglês:
- Cabeçalhos: White, Black e Result lidos; "?" vira ausente.
- Comentários entre chaves e ponto e vírgula são ignorados.
- Variantes entre parênteses (inclusive aninhadas) são ignoradas; só a
  linha principal vira lances.
- NAGs ($1, !, ?) não atrapalham.
- Roque (O-O, O-O-O), en passant e promoção (e8=Q, e8=N) viram UCI certo
  (e1g1, e5d6, e7e8q, e7e8n).
- Posição inicial por [SetUp "1"] e [FEN "..."]: initialFen igual ao FEN.
- PGN só com lances, sem cabeçalho.
- Inválidos devolvem null: lance ilegal, texto qualquer, FEN quebrado.
- Ida e volta: toPgn(parsePgn(pgn)) lido de novo dá os mesmos lances,
  para 3 partidas diferentes (uma terminada em mate, uma em empate, uma
  sem resultado "*").

Regras: imports sem extensão (é o app web). Rode com:
pnpm --filter @chessforall/web test

Arquivo de referência:
[cole apps/web/src/features/analysis/pgn.ts]
```

## Tarefa G2.1: testes extras dos puzzles

Só depois que os puzzles no servidor (C2.1) estiverem no `main`.

```text
Tarefa G2.1 (docs/tarefas.md).
Escreva dois arquivos de teste Vitest, sem alterar o código testado:

1. packages/shared/src/puzzles.cases.test.ts para puzzleVerdict e uciMove
   (packages/shared/src/puzzles.ts, cole abaixo). Casos, cada um num it()
   em inglês:
   - Solução com promoção (o lance do solucionador é e7e8q); e7e8n quando
     a solução é e7e8q dá "wrong", a não ser que também seja mate.
   - Puzzle de 3 lances do solucionador (6 lances no total): "correct"
     depois do 1º e do 2º, "solved" depois do 3º.
   - Lance ilegal no meio dá "wrong"; lance do adversário (moves[0])
     ilegal no FEN dá "wrong" logo de cara.
   - Mate alternativo na última jogada resolve; mate alternativo numa
     jogada do meio também resolve (a partida acabou).
   - uciMove recusa "e2e9", "e7e8k" e "".
   Monte as posições você mesmo e confira com chess.js que os lances são
   legais (não copie puzzles de outros sites).

2. apps/server/src/puzzles/import.cases.test.ts para parseLichessLine
   (apps/server/src/puzzles/import.ts, cole abaixo):
   - Linha com OpeningTags preenchido ("Sicilian_Defense Sicilian_Defense_Other").
   - Linha com \r no fim (arquivo do Windows) é lida igual.
   - Números quebrados (rating "abc", "1500.5") dão null.
   - Lance que não é UCI ("e4") dá null.
   - Só um lance em Moves dá null.
   - bucketOf: 0 → 0, 49 → 0, 50 → 1, 1499 → 29.

Regras: imports relativos com extensão .ts (é o servidor e o shared).
Rode com: pnpm --filter @chessforall/shared test e
pnpm --filter @chessforall/server test

Arquivos de referência:
[cole packages/shared/src/puzzles.ts]
[cole apps/server/src/puzzles/import.ts]
```

## Tarefa G2.2: lista de palavras do chat

Só depois que o chat da partida (C2.3) estiver no `main`.

```text
Tarefa G2.2 (docs/tarefas.md).
Complete BLOCKED_WORDS em packages/shared/src/chat.ts (cole abaixo) e
escreva packages/shared/src/chat.cases.test.ts.

Lista:
- Palavrões e ofensas comuns em português do Brasil e em inglês,
  incluindo insultos racistas, homofóbicos e misóginos. Uns 60 a 100
  termos no total.
- Tudo em minúsculas e sem acento (o filtro já ignora maiúsculas e
  acentos).
- Só palavras inteiras: não inclua palavras que também tenham sentido
  comum e inocente (ex.: "pinto", "cock"), para o filtro não esconder
  conversa normal de xadrez.
- Mantenha a lista em ordem alfabética, português primeiro, depois
  inglês, com um comentário separando.

Testes, cada um num it() em inglês:
- Uma frase com palavrão em português e uma em inglês ficam com
  asteriscos do mesmo tamanho.
- Maiúsculas e acentos ("PORRA", "cuzão") também são escondidos.
- Frases comuns de xadrez ficam iguais: "boa partida", "xeque-mate",
  "que lance bonito", "good game", "nice fork", "I resign".
- Pontuação em volta da palavra continua lá.

Regras: imports relativos com extensão .ts. Rode com:
pnpm --filter @chessforall/shared test

Arquivo de referência:
[cole packages/shared/src/chat.ts]
```

## Tarefa G2.3: código de conduta

Pode começar já.

```text
Tarefa G2.3 (docs/tarefas.md).
Escreva CODE_OF_CONDUCT.md na raiz do chessForAll, em português do Brasil,
com texto próprio (não copie o de outro site de xadrez). O site é gratuito,
aberto e vai ter chat, amigos e, mais tarde, aulas ao vivo com
professores voluntários, com menores de idade entre os alunos.

Seções:
- Para quem vale (jogadores, professores, quem contribui no código).
- O que esperamos: respeito, jogo limpo, ajudar iniciantes.
- O que não aceitamos: ofensas, assédio, discriminação, trapaça com
  motor ou ajuda externa, contas múltiplas para manipular rating,
  spam, contato privado com menores fora das salas da plataforma.
- Como denunciar (botão de denúncia no perfil e na partida, que está
  sendo feito; enquanto isso, issue no GitHub).
- O que acontece depois: aviso, silenciar no chat, suspensão, banimento.
- Contato: issue no GitHub ou e-mail a definir (deixe "<a definir>").

Curto e direto, no máximo uns 80 linhas.
```

## Tarefa G2.4: traduções da Fase 2

Só depois que as telas da Fase 2 (C2.2 a C2.6) estiverem no `main`.

```text
Tarefa G2.4 (docs/tarefas.md).
Revise as traduções novas da Fase 2 em apps/web/src/locales/pt-BR.json e
en.json (cole os dois abaixo): as seções "puzzles", "chat", "publicProfile",
"friends", "report" e "block".

1. pt-BR: português do Brasil natural, frases curtas, "você", sem
   jargão. en: inglês simples. As duas línguas com as mesmas chaves.
2. Confira os plurais (_zero, _one, _other) e as variáveis {{name}},
   {{count}}, {{tc}}, {{date}}: não mude o nome delas.
3. Crie a seção "puzzleThemes" nos dois arquivos com o nome de cada tema
   de puzzle do Lichess que aparece mais: mate, mateIn1, mateIn2,
   mateIn3, backRankMate, smotheredMate, arabianMate, bodenMate, fork,
   pin, skewer, sacrifice, discoveredAttack, doubleCheck, hangingPiece,
   trappedPiece, promotion, endgame, middlegame, opening, short, long,
   crushing, advantage, equality, kingsideAttack, queensideAttack,
   defensiveMove, deflection, attraction, clearance, interference,
   quietMove, zugzwang, xRayAttack. Ex.: "fork": "Garfo" / "Fork".
   (O Claude liga essa seção na tela depois.)

Devolva os dois arquivos JSON inteiros, válidos, com 2 espaços.
Rode pnpm --filter @chessforall/web test e lint antes do PR.

[cole apps/web/src/locales/pt-BR.json]
[cole apps/web/src/locales/en.json]
```

## Tarefa G3.2: testes da árvore de aberturas

Só depois que a C3.1 (explorador de aberturas) estiver no `main`.

```text
Tarefa G3.2 (docs/tarefas.md).
Escreva testes Vitest para o explorador de aberturas do servidor, em
apps/server/src/openings/explorer-extra.test.ts. Não mude o código, só
acrescente testes. Funções (cole os arquivos abaixo):
- positionKey(fen) em packages/shared/src/openings.ts
- parseOpeningNames(tsv), openingName(fen) em apps/server/src/openings/names.ts
- explorerSteps(moves), countsInExplorer(game) em apps/server/src/openings/store.ts

Casos:
1. positionKey: a mesma posição por ordens diferentes de lances
   (1.Nf3 Nf6 2.g3 e 1.g3 Nf6 2.Nf3) dá a mesma chave; contadores de
   lance diferentes não mudam a chave; en passant possível muda a chave.
2. openingName: a abertura mais específica ganha (Italian Game depois de
   1.e4 e5 2.Nf3 Nc6 3.Bc4, Sicilian Najdorf depois de 1.e4 c5 2.Nf3 d6
   3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6); posição sem nome dá null.
3. parseOpeningNames: linha com PGN ilegal é ignorada; cabeçalho ignorado.
4. explorerSteps: promoção em UCI (ex. "e7e8q") vira SAN com "=Q"; lances
   depois do 30º não entram; um lance ilegal no meio para a lista.
5. countsInExplorer: só status de partida terminada (não "waiting",
   "started", "aborted") e só a partir da posição inicial.

Use chess.js para montar as posições (new Chess(); chess.move("e4")).
Rode pnpm --filter @chessforall/server test e pnpm lint antes do PR.

[cole packages/shared/src/openings.ts]
[cole apps/server/src/openings/names.ts]
[cole apps/server/src/openings/store.ts]
```

## Tarefa G3.1: textos da trilha de iniciante

Só depois que a C3.2 (formato das lições) estiver no `main`.

```text
Tarefa G3.1 (docs/tarefas.md).
Escreva lições novas para a trilha de iniciante do chessForAll, no
formato de docs/licoes.md (cole abaixo docs/licoes.md e
packages/shared/src/lessonContent.ts). Já existem "goal-checkmate"
(order 1) e "rook-moves" (order 2).

Lições novas, nesta ordem (order 3 em diante), cada uma com 2 a 4 passos:
bishop-moves (bispo), queen-moves (dama), king-moves (rei),
knight-moves (cavalo), pawn-moves (peão, incluindo o primeiro lance de
duas casas), check (sair do xeque: fugir, bloquear, capturar), castling
(roque), en-passant, promotion (promoção).

Regras:
1. Textos próprios, curtos, com "você", em pt-BR e em inglês simples.
   Nada copiado de outro site ou livro.
2. Use os goals "read", "reach", "mate" e "line" como no docs/licoes.md.
   Em "reach" a peça não pode dar xeque no rei adversário. O cavalo pode
   precisar de vários lances: tudo bem.
3. Toda posição precisa ter os dois reis e ser legal.
4. Ids em inglês com letras minúsculas e "-".

Acrescente as lições no fim da lista LESSONS, sem mudar as que existem.
Rode pnpm --filter @chessforall/shared test (ele confere cada passo) e
pnpm lint antes do PR.

[cole docs/licoes.md]
[cole packages/shared/src/lessonContent.ts]
```

## Tarefa G3.3: guia do professor voluntário

Só depois que a C3.5 (segurança das aulas) estiver no `main`.

```text
Tarefa G3.3 (docs/tarefas.md).
Escreva docs/guia-professor.md, em português do Brasil, para quem vai dar
aula de graça no chessForAll. Base: docs/aulas-seguranca.md e
docs/moderacao.md (cole abaixo) e o código de conduta, se já existir.

Seções:
1. Boas-vindas e o que esperamos de um professor voluntário.
2. Como se candidatar (perfil, apresentação, ano de nascimento; só
   adultos) e como a moderação aprova.
3. Como dar uma boa aula em grupo: preparar posições, falar com
   clareza, deixar os alunos jogarem, tempo de cada atividade.
4. Regras com menores de idade, sem exceção: só aula aberta, nada de
   contato fora do site, nada de pedir dados pessoais, foto ou rede
   social, nada de aula particular fora da plataforma.
5. Como denunciar um problema e o que acontece depois.
6. Perguntas frequentes (curtas).

Frases curtas, "você", sem jargão. Até 2 páginas. Não invente funções
que o site não tem: se algo ainda não existe (vídeo, agenda), diga
"em breve". Rode pnpm lint antes do PR.

[cole docs/aulas-seguranca.md]
[cole docs/moderacao.md]
```

## Tarefa G3.4: traduções da Fase 3

Só depois que as telas da Fase 3 (C3.3 a C3.7) estiverem no `main`.

```text
Tarefa G3.4 (docs/tarefas.md).
Revise as traduções novas da Fase 3 em apps/web/src/locales/pt-BR.json e
en.json (cole os dois abaixo): as seções "openings", "learn", "teachers",
"age" e "classes".

1. pt-BR: português do Brasil natural, frases curtas, "você", sem
   jargão. en: inglês simples. As duas línguas com as mesmas chaves.
2. Confira os plurais (_zero, _one, _other) e as variáveis {{teacher}},
   {{count}}, {{date}}, {{hours}}: não mude o nome delas.
3. Nas mensagens de "classes.refused" e "age", o tom precisa ser gentil
   com quem é menor de idade: diga o que a pessoa pode fazer (lições,
   puzzles), nunca soe como bronca.
4. Não mude o sentido das regras de idade (menores de 13 fora das aulas
   ao vivo; de 13 a 17 só em aulas abertas; só adultos dão aula).

Devolva os dois arquivos JSON inteiros, válidos, com 2 espaços.
Rode pnpm --filter @chessforall/web test e lint antes do PR.

[cole apps/web/src/locales/pt-BR.json]
[cole apps/web/src/locales/en.json]
```

## Tarefa G4.2: testes da classificação e da precisão

Só depois que a C4.1 (classificação dos lances) estiver no `main`.

```text
Tarefa G4.2 (docs/tarefas.md).
Escreva testes Vitest para a classificação dos lances e a precisão, em
packages/shared/src/moveQuality-extra.test.ts. Não mude o código, só
acrescente testes. Funções (cole o arquivo abaixo), em
packages/shared/src/moveQuality.ts: classifyMove, centipawnLoss,
winChance, moveAccuracy, summarizeGame.

Casos:
1. Os limites exatos de cada tipo (perda de 10, 11, 50, 51, 100, 101,
   300 e 301 centipeões), com as Brancas e com as Pretas.
2. Mates: perder um mate forçado, deixar o adversário com mate, trocar
   um mate em 5 por um mate em 2 (não é erro), já levar mate e continuar
   levando.
3. "brilliant": só com sacrifice: true, sem perder avaliação, quando o
   lado não estava ganhando fácil (winChance antes < 90) e não fica pior
   (winChance depois >= 45). engineBest: true nunca dá pior que "best".
4. winChance: sempre entre 0 e 100, cresce com a vantagem, as duas cores
   somam 100.
5. moveAccuracy: sempre entre 0 e 100, nunca aumenta quando a perda
   aumenta (teste uma sequência de avaliações).
6. summarizeGame: partida com só um lado jogando, arredondamento para
   uma casa decimal, contagem de todos os tipos.

Use avaliações escritas à mão ({ cp: 120 }, { mate: -3 }); não rode o
Stockfish. Rode pnpm --filter @chessforall/shared test e pnpm lint antes
do PR.

[cole packages/shared/src/moveQuality.ts]
```

## Tarefa G4.1: frases do treinador

Só depois que a C4.3 (formato das falas) estiver no `main`.

```text
Tarefa G4.1 (docs/tarefas.md).
Escreva as frases do treinador do chessForAll, em pt-BR e inglês. Leia
docs/treinador.md (cole abaixo): ele explica as chaves, as variáveis e o
tom. Hoje cada tema tem 3 frases; deixe cada um com pelo menos 5, nas
duas línguas, na seção "coach.lines" de apps/web/src/locales/pt-BR.json
e en.json.

1. Mantenha as frases que já existem (pode melhorar o texto) e acrescente
   as novas no fim de cada lista.
2. Só as variáveis da tabela: {{piece}}, {{yourPiece}}, {{thePiece}},
   {{square}}, {{best}}, {{moves}}, {{targets}}. Não invente outras.
3. Frases curtas, tom gentil de treinador, para crianças e adultos. Nada
   de zombaria depois de erro. Nada copiado de outros sites de xadrez.
4. pt-BR: "você", sem jargão difícil; "dama", não "rainha"; evite
   concordância que dependa da peça (capturado/capturada).
5. Não mexa em "coach.pieces" nem em outras seções.

Devolva só a seção "coach" das duas línguas, em JSON válido com 2
espaços. Rode pnpm --filter @chessforall/web test e pnpm lint antes do
PR.

[cole docs/treinador.md]
[cole a seção "coach" de apps/web/src/locales/pt-BR.json]
[cole a seção "coach" de apps/web/src/locales/en.json]
```

## Tarefa G4.3: traduções da Fase 4

Só depois que as telas da Fase 4 (C4.4 a C4.6) estiverem no `main`.

```text
Tarefa G4.3 (docs/tarefas.md).
Revise as traduções novas da Fase 4 em apps/web/src/locales/pt-BR.json e
en.json (cole os dois abaixo): as seções "coach" (menos "coach.lines",
que é da G4.1) e "report", e as chaves "nav.coach",
"analysis.kind.brilliant", "learn.goal.beatCoach" e "learn.coachThinking".
Revise também os textos da lição "queen-mate-coach" em
packages/shared/src/lessonContent.ts (title, summary, text e coach).

1. pt-BR: português do Brasil natural, frases curtas, "você", sem
   jargão; "dama", não "rainha". en: inglês simples.
2. As duas línguas com as mesmas chaves; não mude o nome das variáveis
   ({{side}} e outras).
3. Os três treinadores (Nina, Rafa, Mestre Ivo) têm estilos diferentes
   (paciente, animado, exigente): a saudação de cada um deve soar assim,
   sem zombar de ninguém.
4. Nada copiado de outros sites de xadrez.

Devolva os trechos alterados em JSON (e em TypeScript, para a lição).
Rode pnpm --filter @chessforall/web test, pnpm --filter
@chessforall/shared test e pnpm lint antes do PR.

[cole apps/web/src/locales/pt-BR.json]
[cole apps/web/src/locales/en.json]
[cole o trecho da lição queen-mate-coach]
```

## Revisar um PR do Claude

```text
Revise este diff do chessForAll como um revisor sênior.
Diff: [cole o conteúdo de https://github.com/Morfeuxz/chessForAll/pull/<n>.diff]
Aponte só problemas reais, em ordem de gravidade: bugs, falhas de segurança,
quebra do contrato da API, falta de teste. Para cada um: arquivo, linha,
problema e correção sugerida. Se estiver tudo certo, diga "aprovado" e no
máximo 3 sugestões opcionais.
```

## Próximas tarefas

As outras tarefas do ChatGPT (Fases 1 e 2) estão em [tarefas.md](tarefas.md). Cada uma só começa quando a tarefa do Claude de que ela depende estiver no `main`; o Claude escreve o prompt de cada uma junto com o PR que a destrava.
