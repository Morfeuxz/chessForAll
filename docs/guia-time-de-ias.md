# Guia: equipe de IAs no chessForAll

_Versão de 11/12/2026, copiada do documento original do projeto._

## Papéis da equipe

Você é o gerente do projeto e o único que faz merge. As três IAs não conversam entre si: elas trocam trabalho por meio do repositório Git e de arquivos de contexto que você cola em cada conversa.

| Membro | Papel | Faz | Não faz |
| --- | --- | --- | --- |
| Você | Gerente e revisor final | Define prioridades, quebra tarefas, roda o código, faz merge | Aceitar código que não rodou na sua máquina |
| Claude Pro | Arquiteto e backend principal | Arquitetura, API, banco, WebSocket, integração do Stockfish, revisão de PRs | Tarefas repetitivas que gastam limite à toa |
| Kimi (grátis) | Frontend | Telas em React, tabuleiro, componentes, CSS, responsividade | Decidir formato da API (ele segue o contrato) |
| ChatGPT (grátis) | Backend auxiliar e tarefas simples | Testes, endpoints simples, scripts, docs, traduções, mensagens de commit, dúvidas rápidas | Mudanças grandes de arquitetura |

A regra que faz isso funcionar: **o Claude escreve o contrato (API e tipos) antes, e o Kimi e o ChatGPT trabalham em cima dele.** Assim o frontend e o backend podem andar em paralelo sem se quebrar.

Use o Claude onde o erro custa caro (desenho do sistema, segurança, lógica de partidas ao vivo) e as ferramentas gratuitas onde o volume é grande e o risco é baixo.

## Limites de uso e como economizar

O recurso mais escasso é o Claude Pro: o limite dele é dividido entre o chat e o Claude Code. Por isso, as tarefas de alto volume vão para o ChatGPT e o Kimi.

| Ferramenta | Limite atual (dez/2026) | Como economizar |
| --- | --- | --- |
| [Claude Pro](https://support.claude.com/en/articles/8324991-about-claude-s-pro-plan-usage) | Sessão que reinicia a cada 5 horas (cerca de 45 mensagens curtas, menos com arquivos grandes) e limite semanal. O mesmo saldo serve para o chat e o [Claude Code](https://support.claude.com/en/articles/15910845-claude-code-may-july-2026-weekly-limits-promotion), cujo limite semanal ficou 25% maior desde 14/09/2026 | Use um Projeto com o PROJECT.md anexado (conteúdo em cache conta menos). Junte várias perguntas numa mensagem. Comece conversa nova a cada tarefa |
| [ChatGPT Free](https://help.openai.com/en/articles/9275245-what-is-chatgpt) | Mensagens de texto ilimitadas com o GPT-5.6 Luna desde [agosto de 2026](https://www.pcworld.com/article/3208588/openai-is-finally-killing-chatgpt-text-chat-limits-for-free-users.html). Uploads de arquivos e imagens têm limite próprio. Cada conversa tem janela de contexto limitada | Cole só os arquivos relevantes em vez de subir o projeto. Use o botão "Think" só em problemas difíceis. Abra conversa nova quando ela ficar longa |
| [Kimi Free](https://macaron.im/en/blog/is-kimi-ai-free) | Chat sem teto fixo publicado, mas o modelo K2.6, o modo agente e o Kimi Code consomem um saldo de créditos. Guias citam [30 a 50 mensagens por dia](https://dev.to/preecha/how-to-use-kimi-k26-for-free-23h1) com o K2.6 | Peça um componente por vez. Evite o modo agente para tarefas pequenas. Mande o contrato da API e o guia de estilo, não o repositório inteiro |

Os números do Kimi vêm de sites de terceiros e mudam com frequência. Confira o aviso de limite dentro de cada ferramenta antes de planejar a semana.

Três regras de economia valem para todas:

1. **Uma conversa por tarefa.** Conversas longas reenviam todo o histórico e gastam limite mais rápido.
2. **Contexto curto e fixo.** Cole o PROJECT.md e só os arquivos que a tarefa toca.
3. **Peça diffs, não arquivos inteiros**, quando a mudança for pequena.

## Arquivos de contexto compartilhado

Como nenhuma IA lembra o que a outra fez, a memória da equipe mora no repositório. Crie estes arquivos na raiz no primeiro dia e cole o PROJECT.md no começo de toda conversa.

| Arquivo | Para que serve | Quem atualiza |
| --- | --- | --- |
| `PROJECT.md` | Resumo de uma página: missão, stack, estrutura de pastas, convenções, estado atual | Você, com ajuda do Claude |
| `CLAUDE.md` | Instruções que o Claude Code lê sozinho ao abrir o projeto (comandos de build e teste, regras) | Claude |
| `docs/api-contract.md` ou `openapi.yaml` | Contrato entre frontend e backend: rotas, eventos WebSocket, formatos JSON | Só o Claude altera; os outros leem |
| `shared/types.ts` | Tipos TypeScript compartilhados (Partida, Jogada, Usuário) | Claude |
| `docs/style-guide.md` | Cores, fontes, componentes, tom de voz da interface | Kimi propõe, você aprova |
| `TASKS.md` | Lista de tarefas com dono e status | Você |
| `docs/decisions.md` | Registro curto de decisões (data, decisão, motivo) | Quem decidiu |

O [PROJECT.md](../PROJECT.md) na raiz do repositório já foi criado a partir deste modelo:

```markdown
# chessForAll
Plataforma de xadrez 100% gratuita e open source: jogar online,
análise de partidas com Stockfish, aulas ao vivo com professores.

## Stack
- Frontend: (definido pelo plano de arquitetura)
- Backend: (definido pelo plano de arquitetura)
- Banco: ...

## Pastas
- /frontend  -> Kimi
- /backend   -> Claude (principal) e ChatGPT (apoio)
- /shared    -> tipos e contrato da API (só Claude altera)
- /docs      -> documentação

## Convenções
- Código e nomes em inglês; textos da interface em pt-BR com i18n
- Commits no padrão Conventional Commits (feat:, fix:, docs:)
- Todo endpoint novo precisa de teste

## Estado atual
- Feito: ...
- Em andamento: ...
- Próximo: ...
```

Mantenha o PROJECT.md abaixo de uma página. Se ele crescer, mova detalhes para `/docs` e deixe só o link. O stack está no [plano da plataforma](plano.md).

## Fluxo Git: uma branch por tarefa

Cada tarefa vira uma branch e um Pull Request no GitHub, e nada entra na `main` sem você rodar e aprovar. Isso impede que uma IA apague o trabalho da outra.

Nomes de branch dizem quem fez e o quê:

- `back/claude/websocket-partidas`
- `back/gpt/testes-elo`
- `front/kimi/tabuleiro`
- `docs/gpt/readme-contribuir`

O ciclo de cada tarefa:

1. Atualize a main: `git checkout main && git pull`
2. Crie a branch: `git checkout -b front/kimi/tabuleiro`
3. Peça o código para a IA (templates abaixo) e cole nos arquivos, ou deixe o Claude Code escrever direto.
4. Rode localmente: o app sobe? os testes passam?
5. Commit pequeno e descritivo: `git commit -m "feat(front): tabuleiro arrastável"`
6. `git push -u origin front/kimi/tabuleiro` e abra o PR no GitHub, com a descrição gerada pelo ChatGPT.
7. Revisão (seção de revisão abaixo) e merge feito por você.

Configurações que valem o esforço no GitHub (todas gratuitas para repositório público):

- **Proteção da main**: exigir PR e checks verdes antes do merge.
- **GitHub Actions** rodando lint e testes em todo PR. Peça ao Claude o arquivo `.github/workflows/ci.yml` uma vez.
- **Issues com etiquetas** `frontend`, `backend`, `simples` para saber qual IA pega cada uma.
- **Licença open source** (por exemplo AGPL-3.0, que exige que versões hospedadas também publiquem o código) e um `CONTRIBUTING.md` para atrair colaboradores humanos.

O Claude Code, incluído no Pro, roda no seu terminal e faz os passos 2 a 6 sozinho no backend. O Kimi e o ChatGPT gratuitos trabalham pelo chat: você copia o código para os arquivos e faz o commit.

## Passagem de tarefas entre as IAs

Toda tarefa passa por você e sai com uma nota de passagem escrita. A nota é o que permite que a próxima IA continue sem perguntar nada.

Exemplo de uma funcionalidade completa, "jogar contra um amigo por link":

1. **Claude** desenha a funcionalidade: atualiza `api-contract.md` e `shared/types.ts` com as rotas e eventos WebSocket (`game:move`, `game:over`). Você aprova e faz merge só do contrato.
2. **Kimi** e **Claude** trabalham em paralelo, cada um na sua branch: Kimi faz a tela da partida usando dados falsos que seguem o contrato; Claude implementa o servidor.
3. **ChatGPT** escreve os testes do backend e a documentação da rota, a partir do contrato e do código do Claude.
4. **Você** troca os dados falsos do frontend pela API real e testa as duas pontas juntas.
5. **Claude** revisa os PRs do Kimi e do ChatGPT antes do merge (seção de revisão).

Modelo de nota de passagem. Peça para cada IA terminar a resposta com ela e cole no PR:

```markdown
## Passagem
- Tarefa: tela de partida por link (TASKS.md #12)
- Feito: componente GameBoard, rota /play/:id, dados falsos em mocks/game.ts
- Arquivos alterados: frontend/src/pages/Play.tsx, frontend/src/components/GameBoard.tsx
- Contrato usado: api-contract.md v0.3 (evento game:move)
- Falta: conectar ao WebSocket real; tratar desconexão
- Dúvidas para o backend: o evento game:move envia o FEN completo ou só a jogada?
```

Quando uma IA tem dúvida sobre a parte de outra, a pergunta vai na nota, e você leva até a outra IA. Se a resposta mudar o contrato, quem altera é sempre o Claude.

## Templates de prompt por papel

Cada template tem a mesma estrutura: papel, contexto, tarefa, restrições e formato da resposta. Troque o que está entre colchetes.

### Claude Pro: arquiteto e backend

Crie um **Projeto** no claude.ai chamado chessForAll e anexe o PROJECT.md, o contrato e os tipos. Eles ficam em cache e gastam menos limite. No terminal, o Claude Code lê o CLAUDE.md sozinho.

```text
Você é o arquiteto e dev backend principal do chessForAll (contexto no PROJECT.md anexado).
Tarefa: [ex.: implementar partidas em tempo real via WebSocket].
Antes de codar:
1. Proponha as mudanças no api-contract.md e em shared/types.ts.
2. Liste os arquivos que vai criar ou alterar.
Depois de eu aprovar, escreva o código com testes.
Restrições: só bibliotecas open source; nada de serviço pago; validação de jogadas no servidor.
Termine com a nota de passagem (modelo no PROJECT.md).
```

### Kimi: frontend

```text
Você é o desenvolvedor frontend do chessForAll, uma plataforma de xadrez gratuita e open source.
Contexto: [cole PROJECT.md]
Guia de estilo: [cole docs/style-guide.md]
Contrato da API (não altere, apenas consuma): [cole o trecho relevante e os tipos]
Tarefa: [ex.: tela de análise de partida com tabuleiro, barra de avaliação e lista de jogadas].
Requisitos: responsivo (celular primeiro), acessível (teclado e leitor de tela), textos em pt-BR via i18n.
Use dados falsos em mocks/ que sigam exatamente os tipos do contrato.
Responda com: árvore de arquivos, código completo de cada arquivo, e a nota de passagem.
```

### ChatGPT: backend auxiliar e tarefas simples

```text
Você ajuda no backend do chessForAll. O arquiteto já definiu o design; siga-o sem mudar a estrutura.
Contexto: [cole PROJECT.md]
Código existente: [cole só o arquivo ou função envolvida]
Tarefa: [ex.: escrever testes para o cálculo de rating Elo cobrindo vitória, empate e derrota].
Não altere assinaturas de funções nem o contrato da API. Se achar que precisa, explique na nota de passagem.
Responda com o código e a nota de passagem.
```

Tarefas que combinam com o ChatGPT gratuito, já que o texto dele não tem limite: testes unitários, scripts de seed do banco, descrições de PR, mensagens de commit, README, traduções da interface, explicação de erros e regex.

## Ciclo de revisão

Nenhuma IA revisa o próprio código: quem escreveu não é quem aprova. A revisão cruzada pega erros que o autor não enxerga.

| Autor do PR | Quem revisa | O que olhar |
| --- | --- | --- |
| Kimi (frontend) | Claude, depois você no navegador | Segue o contrato? Trata erro e carregamento? Funciona no celular? |
| ChatGPT (backend simples) | Claude | Testes cobrem casos de borda? Mudou algo que não devia? |
| Claude (backend principal) | ChatGPT faz a primeira leitura; você roda os testes | Código legível? Falta teste? Há segredo ou senha no código? |

Prompt de revisão (use com o diff do PR, que o GitHub mostra em `https://github.com/<usuario>/<repo>/pull/<n>.diff`):

```text
Revise este diff do chessForAll como um revisor sênior.
Contexto: [cole PROJECT.md e o trecho do contrato]
Diff: [cole o diff]
Aponte só problemas reais, em ordem de gravidade: bugs, falhas de segurança,
quebra do contrato da API, falta de teste. Para cada um: arquivo, linha, problema, correção sugerida.
Se estiver tudo certo, diga "aprovado" e no máximo 3 sugestões opcionais.
```

Checklist rápido antes de cada merge:

- [ ] Rodei o app localmente e a funcionalidade funciona
- [ ] Os checks do GitHub Actions estão verdes
- [ ] Nenhuma chave, senha ou token no código
- [ ] Contrato e tipos continuam batendo entre frontend e backend
- [ ] PROJECT.md e TASKS.md atualizados

No xadrez, há pontos onde uma revisão a mais compensa: validar jogadas sempre no servidor (nunca confiar no navegador), controlar o relógio no servidor e limitar o uso do Stockfish para que a análise grátis não derrube o servidor.

## Rotina semanal e primeiros passos

Uma semana típica distribui o Claude nos momentos de decisão e deixa o volume para as ferramentas gratuitas.

| Dia | Claude Pro | Kimi | ChatGPT | Você |
| --- | --- | --- | --- | --- |
| Segunda | Planeja a semana: quebra a funcionalidade em tarefas e atualiza o contrato | – | – | Aprova o contrato e preenche o TASKS.md |
| Terça a quinta | Implementa o backend principal | Constrói as telas com dados falsos | Testes, scripts, docs | Roda, testa, faz commits e abre PRs |
| Sexta | Revisa os PRs da semana | Corrige o que a revisão apontou | Escreve as notas da versão | Merge e atualiza o PROJECT.md |

Primeiros passos, nesta ordem:

- [x] Criar o repositório `chessforall` no GitHub com README (licença pendente)
- [x] Escrever o PROJECT.md (modelo acima) com o stack do plano de arquitetura
- [ ] Criar o Projeto chessForAll no claude.ai e anexar o PROJECT.md
- [ ] Pedir ao Claude o primeiro contrato: login, criar partida, fazer jogada
- [ ] Pedir ao Claude o CLAUDE.md e o workflow de CI
- [ ] Pedir ao Kimi o guia de estilo e a tela do tabuleiro com dados falsos
- [ ] Pedir ao ChatGPT o CONTRIBUTING.md e o modelo de descrição de PR
- [ ] Fazer o primeiro ciclo completo de branch, PR, revisão e merge

Comece pequeno: um tabuleiro onde duas pessoas jogam pelo mesmo link já testa todo o fluxo da equipe antes de análises e aulas ao vivo.

## Fontes

- [Claude: uso do plano Pro](https://support.claude.com/en/articles/8324991-about-claude-s-pro-plan-usage)
- [Claude Code: limites semanais 2026](https://support.claude.com/en/articles/15910845-claude-code-may-july-2026-weekly-limits-promotion)
- [OpenAI: ChatGPT Free](https://help.openai.com/en/articles/9275245-what-is-chatgpt)
- [PCWorld: fim do limite de texto no ChatGPT gratuito (ago/2026)](https://www.pcworld.com/article/3208588/openai-is-finally-killing-chatgpt-text-chat-limits-for-free-users.html)
- [Macaron: Kimi é grátis? (2026)](https://macaron.im/en/blog/is-kimi-ai-free)
- [DEV: como usar o Kimi K2.6 de graça](https://dev.to/preecha/how-to-use-kimi-k26-for-free-23h1)
