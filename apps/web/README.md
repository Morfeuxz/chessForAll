# apps/web (frontend do chessForAll)

React + TypeScript + Vite, Tailwind CSS v4, React Router e react-i18next.

## Comandos

Rode da raiz do repositório (monorepo pnpm):

```bash
pnpm install                          # instala tudo, uma vez
pnpm --filter @chessforall/web dev    # servidor local em http://localhost:5173
pnpm --filter @chessforall/web build  # checa os tipos e gera dist/
pnpm lint                             # oxlint em todos os pacotes
```

Ou, dentro de `apps/web`, os mesmos scripts sem o `--filter` (`pnpm dev`, `pnpm build`).

## Onde fica cada coisa

- `src/index.css`: todas as cores do tema claro e escuro (variáveis CSS)
- `src/locales/pt-BR.json` e `en.json`: todos os textos da interface (padrão pt-BR)
- `src/components/ui`: Button (com `to` para virar link), Card, Container
- `src/components/layout`: cabeçalho, rodapé, menu e botão de tema
- `src/pages`: páginas; `src/router.tsx`: rotas
- `src/hooks/useTheme.ts`: tema salvo no localStorage (`chessforall-theme`)
