# Treinador

Como o treinador da Fase 4 decide o que falar. Tudo roda no navegador, com o Stockfish e frases prontas: nenhum serviço pago, nenhuma IA de texto.

## De onde vem o comentário

1. **Qualidade do lance** (`packages/shared/src/moveQuality.ts`, C4.1): a avaliação antes e depois do lance dá a perda em centipeões e a classificação: brilhante, melhor, bom, imprecisão, erro, erro grave. A precisão de cada lance (0 a 100) vem da queda na chance de vitória.
2. **Motivos no tabuleiro** (`packages/shared/src/coachMotifs.ts`, C4.2): xeque, captura, garfo, cravada, sacrifício, peça sem defesa, captura que ficou para trás, mate achado, perdido ou permitido. São checagens simples do tabuleiro, sem busca do motor.
3. **Escolha das falas** (`packages/shared/src/coachComment.ts`, C4.3): uma frase pela qualidade, depois o motivo mais importante e, depois de um lance ruim, o melhor lance.

## Onde ficam as frases

Em `apps/web/src/locales/pt-BR.json` e `en.json`, na seção `coach`:

| Chave | Quando aparece |
| --- | --- |
| `coach.lines.quality.<qualidade>` | sempre, abre o comentário (`brilliant`, `best`, `good`, `inaccuracy`, `mistake`, `blunder`) |
| `coach.lines.reason.<motivo>` | o motivo principal, quando há um |
| `coach.lines.better` | depois de imprecisão, erro ou erro grave |
| `coach.lines.hint.<tema>` | a dica antes do lance (`mate`, `capture`, `check`, `calm`) e `hint.piece` com a peça |
| `coach.pieces.<peça>` | o nome da peça: `name` (cavalo), `your` (seu cavalo), `the` (o cavalo) |

Cada chave de fala é uma **lista de variantes**: o treinador escolhe uma diferente a cada lance. Para acrescentar frases, é só pôr mais itens na lista, nas duas línguas (não precisam ter o mesmo número de variantes).

Motivos: `checkmate`, `mateFound`, `mateMissed`, `mateAllowed`, `pieceLost` (a peça movida pode ser tomada), `hangingPiece` (outra peça ficou sem defesa), `missedCapture`, `sacrifice` (só em lance brilhante), `fork`, `pin`, `promotion`, `castle`, `check`, `capture`.

## Variáveis

| Variável | Exemplo pt-BR | Exemplo en |
| --- | --- | --- |
| `{{piece}}` | cavalo | knight |
| `{{yourPiece}}` | seu cavalo | your knight |
| `{{thePiece}}` | o cavalo | the knight |
| `{{square}}` | f3 | f3 |
| `{{best}}` | Cf3 | Nf3 |
| `{{moves}}` | 3 (em "mate em 3") | 3 |
| `{{targets}}` | rei e torre | king and rook |

Regras para as frases:

- Curtas (até umas 15 palavras), tom de treinador gentil: nunca zombar de quem errou.
- Em `pin`, a peça é a do adversário que ficou cravada; em `missedCapture`, a peça do adversário que dava para ganhar; em `pieceLost` e `hangingPiece`, a sua.
- Evite concordância que dependa da peça ("capturado/capturada"): prefira "o adversário pode tomar {{yourPiece}}".
- O teste `apps/web/src/features/coach/lines.test.ts` confere que todo tema tem frase e que só se usam as variáveis acima.

## A tela /treinador

- `apps/web/src/pages/CoachPage.tsx` e `apps/web/src/features/coach/`: o bot joga com o `useBot` e o treinador analisa com outro Stockfish (`useCoach`, profundidade 12, até 0,5 s por posição), cada posição uma vez só.
- Os treinadores ficam em `features/coach/characters.ts`; nome, estilo e saudação em `coach.characters.<id>` nas traduções. Cada um sugere um nível do bot.
- A dica diz o tema (mate, captura, xeque ou calma) e a peça, e marca a casa dela no tabuleiro, sem dizer o lance.
- Depois de imprecisão, erro ou erro grave, uma seta verde mostra o melhor lance.

## Relatório da partida

`apps/web/src/features/coach/report.ts` e `GameReportPanel.tsx`, mostrados no /analisar quando a análise termina: vale para partidas contra o computador, com treinador, locais, online (/analisar/:id) e PGN importado. Mostra a precisão de cada lado, a contagem por tipo de lance, o gráfico da chance de vitória das Brancas (clicar leva à posição) e até 3 momentos decisivos (os erros e erros graves com a maior queda), com o melhor lance.
