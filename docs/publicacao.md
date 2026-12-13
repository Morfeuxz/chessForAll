# Publicação (C1.11)

Tudo roda numa máquina só, com Docker Compose: o site, o servidor, o PostgreSQL, o Redis e o Caddy, que cuida do HTTPS. Site e API ficam no mesmo endereço, então o login funciona sem configuração extra de cookies.

Arquivos: [`Dockerfile`](../Dockerfile), [`deploy/compose.yml`](../deploy/compose.yml), [`deploy/Caddyfile`](../deploy/Caddyfile) e [`deploy/.env.example`](../deploy/.env.example).

## Do que precisa

- Uma máquina Linux com IP público e as portas 80 e 443 abertas. A opção sem custo é uma VM ARM (Ampere A1) do plano Always Free da Oracle Cloud. Os limites mudam com o tempo; confira na [página oficial](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm). Uma VM com 1 OCPU e 6 GB de memória já sobra para o começo.
- Um domínio (ou subdomínio) apontando para o IP da máquina. Sem domínio próprio, um subdomínio grátis do [DuckDNS](https://www.duckdns.org) serve.
- Nenhum serviço pago. A criação de contas (Oracle, DuckDNS, domínio) fica com o dono do projeto.

## Passo a passo (Oracle Cloud)

1. Crie a conta no Oracle Cloud Free Tier. O cadastro pede cartão só para verificar a identidade.
2. Crie uma instância: imagem Ubuntu 24.04, forma `VM.Standard.A1.Flex` (Always Free), com a sua chave SSH.
3. Libere as portas: na VCN da instância, em *Security List*, adicione regras de entrada de `0.0.0.0/0` para TCP 80, 443 e 7881 e para UDP 443 e 7882 (7881 e 7882 são a voz e o vídeo das aulas, pelo LiveKit). No Ubuntu da Oracle, libere também o firewall interno:
   ```bash
   sudo iptables -I INPUT 6 -p tcp -m multiport --dports 80,443,7881 -j ACCEPT
   sudo iptables -I INPUT 6 -p udp -m multiport --dports 443,7882 -j ACCEPT
   sudo netfilter-persistent save
   ```
4. Aponte o domínio para o IP público da instância (registro A).
5. Na instância, instale o Docker e baixe o projeto:
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER && newgrp docker
   git clone https://github.com/Morfeuxz/chessForAll.git && cd chessForAll
   ```
6. Configure:
   ```bash
   cp deploy/.env.example deploy/.env
   nano deploy/.env   # SITE_ADDRESS, as três senhas e BETTER_AUTH_SECRET
   chmod 600 deploy/.env
   ```
   Gere as senhas com `openssl rand -hex 24` (uma diferente para POSTGRES_PASSWORD, APP_DB_PASSWORD e REDIS_PASSWORD) e o segredo das sessões com `openssl rand -base64 32`. O servidor se recusa a subir com senha fraca ou valor de exemplo. O papel `chessforall` do banco é criado na primeira vez que o volume do PostgreSQL nasce (`deploy/postgres-init.sh`).
7. Suba tudo:
   ```bash
   docker compose -f deploy/compose.yml --env-file deploy/.env up -d --build
   ```
   O primeiro build leva alguns minutos. O servidor aplica as migrations sozinho e o Caddy pede o certificado HTTPS.
8. Confira: `https://SEU_DOMINIO/health` responde `{"status":"ok",...}` e o site abre em `https://SEU_DOMINIO`.

## Puzzles

Os 11 puzzles iniciais entram sozinhos. Para importar a base aberta do Lichess (CC0) no servidor publicado:

```bash
docker compose -f deploy/compose.yml --env-file deploy/.env exec server node apps/server/src/puzzles/cli.ts --lichess
```

Os 100 mil puzzles padrão ocupam algumas dezenas de MB no banco; `--limit 0` importa todos (uns 5 milhões, alguns GB).

## Atualizar

```bash
cd chessForAll && git pull
docker compose -f deploy/compose.yml --env-file deploy/.env up -d --build
```

## Operação

- Logs: `docker compose -f deploy/compose.yml logs -f server` (ou `web`, `postgres`).
- Backup do banco: `docker compose -f deploy/compose.yml exec postgres pg_dump -U postgres chessforall > backup.sql`.
- Login com GitHub ou Google: crie o app OAuth com a URL de retorno `https://SEU_DOMINIO/api/auth/callback/github` (ou `/google`) e preencha as variáveis no `deploy/.env`.
- O servidor roda num processo só (as partidas em andamento ficam na memória). Reiniciar o servidor no meio de uma partida não a perde: ela é recarregada do banco.
