# Moderação

_Enquanto não existe painel de moderação, as denúncias ficam no banco e são lidas com SQL._

## O que existe

- **Bloquear** (perfil público, ou desbloquear em /amigos):
  - a amizade ou o pedido entre os dois acaba;
  - o chat entre eles fica desligado;
  - quem foi bloqueado não consegue pedir amizade;
  - o pareamento não junta os dois.
- **Denunciar** (perfil público, ou "Denunciar <nome>" na partida):
  - motivos: trapaça, ofensa, spam ou outro, com detalhes opcionais de até 500 caracteres;
  - cada membro manda no máximo 10 denúncias por dia;
  - a mesma denúncia aberta não é guardada duas vezes.
- **Chat:** o texto original de cada mensagem fica em `chat_message.original`, só para a moderação. O cliente nunca recebe esse texto.

## Ler as denúncias abertas

```sql
select r.created_at, r.reason, r.details,
       quem.username as denunciante, alvo.username as denunciado, r.game_id
from report r
join "user" quem on quem.id = r.reporter_id
join "user" alvo on alvo.id = r.reported_id
where r.status = 'open'
order by r.created_at;
```

Mensagens de uma partida denunciada:

```sql
select m.created_at, u.username, m.original
from chat_message m join "user" u on u.id = m.user_id
where m.game_id = '<id da partida>'
order by m.created_at;
```

Fechar uma denúncia já tratada: `update report set status = 'closed' where id = '<id>';`

## Depois

Um painel de moderação, com papéis de moderador, avisos, silenciar e suspender, fica para a Fase 4, junto com a antitrapaça.

## Professores voluntários

Pedidos para ser professor chegam pelo perfil. Enquanto não há painel de moderação:

```bash
pnpm --filter @chessforall/server db:teachers                  # pedidos pendentes, com ratings
pnpm --filter @chessforall/server db:teachers list approved    # professores aprovados
pnpm --filter @chessforall/server db:teachers approve fulano
pnpm --filter @chessforall/server db:teachers reject fulano "Conte mais sobre a sua experiência"
```

O recado da recusa aparece para a pessoa no perfil, e ela pode se candidatar de novo. Antes de aprovar, confira a apresentação, os ratings e se há denúncias contra a conta.
