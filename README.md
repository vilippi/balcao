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

- **Cores, fontes e espaçamentos:** no `<style>` do começo do arquivo. As cores do tema vêm das variáveis `--accent`, `--surface`, `--line` etc. O menu lateral e o cartão principal do Painel usam `--brand` (a cor escolhida em Ajustes).
- **Menu:** no computador (a partir de 1101px) as seções ficam no menu lateral, que pode ser recolhido; entre 1101 e 1279px ele já abre só com os ícones. No celular elas ficam na barra de baixo.
- **Estoque e Vendas:** a tabela do Estoque mostra 20 itens por página (dá para trocar para 50 ou 100 no rodapé, e a escolha fica guardada no navegador). Buscar, ordenar ou trocar o filtro volta para a página 1. Em Vendas, cada venda abre um recibo com taxas, custo e lucro.
- **Animações:** feitas com [GSAP](https://gsap.com), carregado do CDN no começo do arquivo. O bloco `movimento (GSAP)` do script decide o que anima (entrada de cada tela, números contando, barras crescendo, menu, janelas e avisos). Sem internet, ou com "reduzir movimento" ligado no aparelho, o Balcão funciona igual, só que sem animação.
- **Ligação com o Supabase:** a linha `const NUVEM = {url:"…", chave:"…"};`.
  A chave que vai ali é a **Publishable key** (pública). Nunca coloque a *Secret key* nem a *service_role* neste arquivo.
- **Banco de dados:** `supabase.sql` cria a tabela `lojas` e as regras que deixam cada pessoa ver só a própria loja. Pode rodar de novo sem perder dados.

## Supabase (configuração)

- Authentication › URL Configuration: **Site URL** e **Redirect URLs** com o endereço do site na Vercel.
- Authentication › Sign In / Providers › Email: **Confirm email** desligado (até configurar o envio de e-mails).
