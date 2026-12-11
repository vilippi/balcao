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
- **Banco de dados:** `supabase.sql` cria a tabela `lojas`, o histórico `lojas_historico` e as regras que deixam cada pessoa ver só a própria loja. Pode rodar de novo sem perder dados.

## Vários aparelhos (sincronização)

Cada loja continua sendo um bloco só no Supabase, com um número de versão. O Balcão confere esse número quando a pessoa volta para a aba, a cada minuto com a aba aberta e quando a internet volta. Se outro aparelho salvou, ele busca os dados e **junta** as mudanças dos dois em vez de travar:

- o que só um aparelho mudou fica como esse aparelho deixou (inclusive o que foi apagado);
- se os dois mexeram no mesmo campo, vale o do aparelho que está juntando;
- o **estoque soma as vendas dos dois**: duas vendas do mesmo item em aparelhos diferentes baixam 2. Se o último item foi vendido nos dois, o estoque fica negativo e aparece um aviso para conferir;
- **sem internet** o Balcão abre com o que está guardado no aparelho, e o que for feito é enviado quando a conexão voltar (junto com o que o outro aparelho fez nesse meio tempo).

O código fica no bloco `sincronização entre aparelhos` do script (`mesclar`, `sincronizarNuvem`).

## Histórico (rede de segurança)

O `supabase.sql` cria a tabela `lojas_historico`: antes de cada salvamento o banco guarda a versão anterior da loja, no máximo **uma cópia por hora** e só as **últimas 48**. Para voltar a uma cópia, no Supabase (SQL Editor):

1. **Feche o Balcão em todos os aparelhos antes** (depois de aparecer "Salvo na nuvem"). Um aparelho aberto juntaria as mudanças dele por cima da cópia.
2. Ache a loja pelo e-mail da conta:
   ```sql
   select id from auth.users where email = 'email@da.conta';
   ```
3. Veja as cópias guardadas dessa loja, da mais nova para a mais antiga:
   ```sql
   select id, versao, salvo_em from public.lojas_historico
   where loja_id = 'ID-DA-LOJA' order by id desc;
   ```
4. Volte para a cópia escolhida (troque `123` pelo `id` dela). A versão sobe 1 para os aparelhos perceberem a troca:
   ```sql
   update public.lojas
   set dados = (select dados from public.lojas_historico where id = 123 and loja_id = 'ID-DA-LOJA'),
       versao = versao + 1, atualizado_em = now()
   where id = 'ID-DA-LOJA';
   ```
   Se não houver cópia na última hora, o estado de antes da troca também vira uma cópia.

## Testes automáticos

Precisam do Node 22 ou mais novo e do Google Chrome instalado (abrem o Chrome sem janela). Nenhum deles usa o Supabase de verdade.

- `node tools/nuvem-test.mjs`: sincronização entre dois aparelhos, com um Supabase falso local (uns 2 minutos; um dos casos espera a consulta de 60 s).
- `node tools/pag-test.mjs`: importar e desfazer planilha, lembrete de cópia, ícone na tela do celular e tela de carregamento.
- `node tools/entrar-test.mjs`: tela de entrar e criar conta (computador e celular, claro e escuro, troca de modo, teclado, cor guardada no aparelho, link do e-mail vencido e modo de teste).
- `node tools/shots.mjs`: fotos das telas principais em claro e escuro, no computador (1440) e no celular (390), e da tela de entrar também em 320. Mostra a pasta onde elas ficaram.

## Supabase (configuração)

- Authentication › URL Configuration: **Site URL** e **Redirect URLs** com o endereço do site na Vercel.
- Authentication › Sign In / Providers › Email: **Confirm email** desligado (até configurar o envio de e-mails).
