# Balcão

Estoque, vendas e lucro para quem revende no Mercado Livre, Shopee, OLX, Facebook e direto.

O sistema inteiro está no **index.html**: telas, estilos e lógica num arquivo só, sem build.
Os dados de cada loja ficam no Supabase (login + tabela `lojas`).

## Publicar

A Vercel publica sozinha: cada mudança enviada para o GitHub (branch `main`) vira a versão no ar em cerca de um minuto.

## Testar antes de publicar

- Abra o `index.html` direto no navegador: ele usa o Supabase de verdade (suas contas e dados reais).
- Para testar sem mexer no banco, copie o arquivo para um nome que tenha **teste** (por exemplo `Balcao-teste.html`) e abra a cópia.
  Nesse modo as contas e os dados ficam só no navegador.

## Onde mexer

- **Cores, fontes e espaçamentos:** no `<style>` do começo do arquivo. As cores do tema vêm das variáveis `--accent`, `--surface`, `--line` etc.
- **Ligação com o Supabase:** a linha `const NUVEM = {url:"…", chave:"…"};`.
  A chave que vai ali é a **Publishable key** (pública). Nunca coloque a *Secret key* nem a *service_role* neste arquivo.
- **Banco de dados:** `supabase.sql` cria a tabela `lojas` e as regras que deixam cada pessoa ver só a própria loja. Pode rodar de novo sem perder dados.

## Supabase (configuração)

- Authentication › URL Configuration: **Site URL** e **Redirect URLs** com o endereço do site na Vercel.
- Authentication › Sign In / Providers › Email: **Confirm email** desligado (até configurar o envio de e-mails).
