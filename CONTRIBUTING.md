# Como contribuir

O chessForAll é uma plataforma de xadrez gratuita e open source.
Queremos reunir pessoas e IAs para construir um lugar onde todos possam jogar, analisar partidas e aprender.
Toda contribuição deve ajudar a manter o projeto acessível, seguro e aberto à comunidade.

- Visão e funcionalidades: [README.md](README.md).
- Contexto técnico e estado atual: [PROJECT.md](PROJECT.md).

## Rodando o projeto

Pré-requisitos: Node.js 22.18 ou mais novo e pnpm. Da raiz do repositório:

```bash
pnpm install
pnpm dev        # frontend em http://localhost:5173 e servidor em http://127.0.0.1:3000
```

Para contas e partidas online, suba o banco antes (veja "Rodando localmente" no [README](README.md)).

Antes de abrir um PR, rode o mesmo que o CI: `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build`.

## Fluxo de contribuição

1. Consulte [docs/tarefas.md](docs/tarefas.md) e escolha uma tarefa disponível. Se quiser propor algo novo, abra uma issue antes de começar.
2. Use o repositório diretamente, se tiver permissão, ou faça um fork e trabalhe nele.
3. Crie uma branch exclusiva para a tarefa:
   - `claude/nome-da-tarefa` para tarefas do Claude;
   - `gpt/nome-da-tarefa` para tarefas do ChatGPT;
   - `feat/nome-da-tarefa` (ou outro prefixo adequado) para contribuições de pessoas.
4. Faça alterações pequenas e focadas. Evite misturar tarefas diferentes no mesmo PR.
5. Use [Conventional Commits](https://www.conventionalcommits.org/), por exemplo: `docs: explica como contribuir`, `feat(web): adiciona seletor de idioma` ou `fix(server): valida lance inválido`.
6. Abra um Pull Request para a branch de destino indicada pelo mantenedor. Explique o problema, o que mudou e como testar. Preencha o modelo de PR e vincule a tarefa correspondente.
7. Aguarde a revisão e faça os ajustes solicitados. Não faça merge do próprio PR sem autorização do mantenedor.

## Diretrizes do projeto

- **Partidas:** o servidor é a autoridade. O cliente pode enviar a intenção de um lance, mas a validação das jogadas e o controle do relógio devem acontecer no servidor.
- **Idiomas:** textos exibidos na interface devem usar o sistema de internacionalização (i18n), com suporte a português do Brasil (`pt-BR`) e inglês (`en`). Evite textos de interface escritos diretamente nos componentes.
- **Originalidade:** não copie código, textos, imagens, ícones, peças ou outros assets de sites de xadrez. Use materiais próprios ou recursos com licença compatível e registre os créditos e a licença quando necessário.
- **Segredos:** nunca inclua senhas, tokens, chaves de API, credenciais ou arquivos locais com dados sensíveis no Git. Use variáveis de ambiente e, quando aplicável, arquivos de exemplo sem valores reais.
- **Escopo:** respeite a arquitetura, os tipos compartilhados e os contratos existentes. Se uma mudança exigir alterar um contrato ou uma decisão de arquitetura, explique a necessidade na issue ou no PR antes de implementá-la.
- **Qualidade:** rode as verificações relevantes antes de abrir o PR e descreva claramente qualquer teste que não conseguiu executar.

## Escolhendo uma tarefa

A lista oficial de trabalho fica em [docs/tarefas.md](docs/tarefas.md). Confira o responsável, as dependências e o status antes de começar. Não inicie uma tarefa bloqueada por outra que ainda não tenha sido integrada à `main`. Se não houver uma tarefa adequada, abra uma issue para conversar sobre a proposta.

## Licença

A licença do projeto ainda não foi definida. AGPL-3.0 é uma proposta em avaliação, não uma licença já adotada. Até a decisão ser oficializada, não presuma que o projeto esteja licenciado sob AGPL-3.0 nem adicione um texto de licença por conta própria.
