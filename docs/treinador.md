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
