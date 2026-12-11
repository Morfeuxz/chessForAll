# Stockfish (motor de xadrez)

Arquivos copiados sem alteração do pacote npm [`stockfish`](https://www.npmjs.com/package/stockfish) versão 19.0.2 ([stockfish.js](https://github.com/nmrugg/stockfish.js), de Nathan Rugg, a partir do [Stockfish](https://github.com/official-stockfish/Stockfish)).

- `stockfish-19-lite-single.js` e `.wasm`: versão "lite" de uma thread, que não exige cabeçalhos de isolamento de origem e pesa cerca de 1,9 MB.
- Licença: GPL-3.0, texto completo em `COPYING.txt`. O código-fonte está nos links acima.

O motor roda num Web Worker no navegador de quem joga (`src/features/engine`). Para atualizar, troque os dois arquivos pela versão nova e ajuste o caminho em `src/features/engine/stockfish.ts`.
