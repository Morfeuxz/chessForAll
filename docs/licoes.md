# Como escrever uma lição

As lições de /aprender ficam em `packages/shared/src/lessonContent.ts` (formato em `packages/shared/src/lessons.ts`). O servidor só guarda o progresso de cada conta; o conteúdo é o mesmo arquivo para o site e para o servidor.

## Formato

```ts
{
  id: 'rook-moves',          // estável: o progresso fica guardado com ele
  level: 'beginner',         // beginner | intermediate | advanced
  order: 2,                  // posição dentro do nível, sem buracos (1, 2, 3...)
  title: { 'pt-BR': 'A torre', en: 'The rook' },
  summary: { 'pt-BR': '...', en: '...' },
  steps: [ /* um ou mais passos */ ],
}
```

Cada passo tem `fen` (a posição; quem joga é o aluno), `text` nas duas línguas, um `goal` e, se quiser, `highlights` (casas marcadas) e `arrows` (setas `[de, para]`).

| `goal` | O aluno precisa | Exemplo |
| --- | --- | --- |
| `{ kind: 'read' }` | só ler | apresentar uma ideia |
| `{ kind: 'mate' }` | dar xeque-mate em um lance (qualquer mate vale) | mate do corredor |
| `{ kind: 'line', lines: [['b5c7', 'e8d7', 'c7a8']] }` | jogar a linha: o aluno faz os lances 1, 3, 5...; o site responde com os lances 2, 4... Pode haver mais de uma linha certa; um mate diferente no último lance também vale | garfo de cavalo |
| `{ kind: 'beatCoach', level: 8 }` | jogar a posição até o fim contra o treinador (Stockfish no nível `level`, de 1 a 8) e dar xeque-mate. Um lance que afoga ou empata volta atrás. O passo precisa de `coach` | mate de dama contra o rei |
| `{ kind: 'reach', from: 'a1', targets: ['a5', 'h5'] }` | levar a peça de `from` a cada casa de `targets`, na ordem. Só o aluno joga (o outro lado passa), então a peça pode levar vários lances | como a torre anda |

Qualquer passo pode ter falas do treinador (a Nina, de /treinador) num balão acima do tabuleiro:

```ts
coach: {
  say: { 'pt-BR': '...', en: '...' },    // ao começar o passo
  right: { 'pt-BR': '...', en: '...' },  // opcional: ao acertar
  wrong: { 'pt-BR': '...', en: '...' },  // opcional: depois de um lance errado
}
```

Lances em UCI: casa de saída + casa de chegada (+ peça da promoção), como `e2e4` ou `e7e8q`.

## Regras

- Textos nossos, curtos, com "você". Nada copiado de outros sites ou livros.
- Nos passos `reach`, a peça não pode dar xeque no rei do outro lado (a posição ficaria ilegal).
- `pnpm --filter @chessforall/shared test` confere todas as lições: FEN válida, linhas que terminam certo, mate que existe, rota possível.
