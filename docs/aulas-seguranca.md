# Segurança das aulas ao vivo

Regras para as aulas com professores voluntários (tarefa C3.5). Elas valem antes de as aulas abrirem ao público, e a sala de aula (C3.6) e a agenda (C3.7) precisam cumpri-las. As idades ficam num lugar só, `packages/shared/src/classSafety.ts`, e o servidor e as telas usam as mesmas funções.

## Idade

- Para aulas e para dar aula, o membro informa **só o ano de nascimento**, uma vez, no perfil (`PUT /api/me/age`). Não pedimos data completa nem documento: é o mínimo de dado que responde "criança, menor ou adulto" (LGPD, art. 14).
- Como não sabemos o dia, contamos a idade **menor** possível. Por exemplo, quem nasceu em 2008 é tratado como 17 anos durante todo 2026.
- O ano não muda depois de salvo, para um menor não "virar adulto" trocando o ano. Correções só pela moderação.
- Convidados não entram em aulas: é preciso ter conta.

| Grupo | Idade | Aulas ao vivo |
| --- | --- | --- |
| criança | menos de 13 | não entra em aulas ao vivo; lições, puzzles e o resto do site continuam abertos |
| menor | 13 a 17 | só aulas **abertas** |
| adulto | 18 ou mais | qualquer aula; pode se candidatar a professor |

## Aulas abertas e fechadas

- **Aberta:** qualquer membro com idade informada pode assistir. O tabuleiro e o chat ficam registrados.
- **Fechada:** só alunos convidados, e só adultos.
- Não existe mensagem privada no site. A conversa da aula acontece no chat da sala, que todos os presentes veem. O chat da partida (só os dois jogadores) fica desligado quando um deles tem menos de 18 anos.

## Professores

- Só adultos (`canTeach`). O pedido sem ano de nascimento ou de menor é recusado (403 `needs_birth_year` ou `adult_only`), e `pnpm db:teachers approve` também confere.
- A moderação lê a apresentação, os ratings e as denúncias da conta antes de aprovar (ver `docs/moderacao.md`).
- O professor segue o código de conduta (G2.3) e o guia do professor (G3.3): não pede contato fora do site, não pede dados pessoais e não marca aula fora da plataforma com menores.

## O que a sala de aula (C3.6) precisa fazer

- [x] Recusar a entrada conforme `classAccess(grupo, visibilidade)`: `needs_birth_year`, `too_young` ou `open_only`.
- [x] Guardar o registro da aula (lances, posições montadas e chat, com o texto original) na tabela `class_event`, para a moderação. Manter por pelo menos 180 dias (a limpeza automática fica para a Fase 5).
- [x] Ter um botão de denúncia dentro da sala, usando `POST /api/reports` com a aula.
- [x] Filtrar o chat da sala como o da partida (`censorChat`), com o mesmo limite de mensagens.
- [x] Deixar o professor remover um aluno da sala (ele não volta para aquela aula).
- [x] Voz e vídeo (C3.8): em aula com menor, só o professor liga câmera e microfone; alunos falam pelo chat.

## Agenda e avaliações (C3.7)

- A inscrição numa aula marcada segue as mesmas regras de idade da sala: quem não pode entrar também não se inscreve.
- O professor vê só quantos se inscreveram, não quem. A lista de inscritos não aparece para ninguém.
- Só quem esteve na sala avalia, e só depois que a aula acaba. As avaliações aparecem no perfil do professor sem o nome do aluno, e o comentário passa pelo filtro do chat.

## Voz e vídeo (C3.8)

LiveKit (open source) na mesma máquina do site, sem conta em serviço externo. As regras ficam no servidor, no token que ele assina (`classes/media.ts`), e não no navegador:

- Só quem está na sala recebe o token (`class:media`); ele vale 4 horas e só para aquela aula.
- O professor (sempre adulto) pode mandar câmera e microfone.
- Aluno **nunca** manda vídeo. Em aula aberta (onde pode haver menores) aluno não manda nada: ouve e vê o professor e escreve no chat.
- Em aula fechada (só adultos convidados) o aluno com a vez pode falar. Quando o professor tira a vez, o servidor manda o LiveKit cortar o microfone na hora.
- Ninguém manda dados pelo LiveKit (`canPublishData: false`): o chat continua pelo servidor, com filtro e registro.
- Aluno removido sai também da chamada; quando a aula acaba, a sala do LiveKit é fechada.
- Áudio e vídeo **não são gravados** (gravar exigiria o Egress do LiveKit e guardar vídeo de menores). O registro da aula (`class_event`) anota quem pediu o token e com quais permissões.

## Antes de abrir ao público

- [ ] Código de conduta (G2.3) e guia do professor (G3.3) publicados.
- [x] Itens da C3.6 acima prontos, com voz e vídeo (C3.8).
- [x] Passada de segurança S4 (`docs/seguranca.md`).

## Ver o registro de uma aula

Enquanto não há painel de moderação, consulte o banco:

```sql
select created_at, kind, data from class_event where class_id = 'ID_DA_AULA' order by created_at;
```

`data.original` guarda o texto do chat antes do filtro.
