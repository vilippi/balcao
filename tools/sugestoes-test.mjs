// Testes da tela Sugestões (O que recomprar e Calculadora de preço), com dados inventados que cobrem cada veredito.
// Também confere o "Lucro mínimo desejado" em Ajustes, a linha "Para 15%" na janela do item e o aviso em Vender.
// Uso: node tools/sugestoes-test.mjs
import {iniciar, ok, fim, sleep} from "./harness.mjs";

const dia = n => { const d = new Date(Date.now() - n*864e5); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const CANAIS = [{id:"ml", nome:"Mercado Livre", pct:14, fixa:6.25, fixaAte:79}, {id:"shopee", nome:"Shopee", pct:14, fixa:4, fixaAte:0},
  {id:"olx", nome:"OLX", pct:0, fixa:0, fixaAte:0}, {id:"facebook", nome:"Facebook Marketplace", pct:0, fixa:0, fixaAte:0},
  {id:"direto", nome:"Direto (Pix/WhatsApp)", pct:0, fixa:0, fixaAte:0}, {id:"cartao", nome:"Presencial (cartão)", pct:3.5, fixa:0, fixaAte:0}];
const r2 = v => Math.round((v + Number.EPSILON) * 100) / 100;
const lote = (id, nome, o) => ({id, nome, sku:"", categoria:"Casa", origem:"Loja A", custo:20, preco:60, estoque:0, qtdComprada:1, etapa:"anunciado", compra:dia(70), entrada:dia(70), anuncios:[], pagamento:{forma:"pix"}, criadoEm:1, ...o});
let nv = 0;
// venda com a taxa calculada como o Balcão calcula (comissão + taxa fixa abaixo do limite)
function venda(n, canal, itens, outros = 0){
  const c = CANAIS.find(x => x.id === canal), subtotal = r2(itens.reduce((s, i) => s + i.qtd*i.preco, 0));
  const taxas = r2(itens.reduce((s, i) => s + i.qtd*i.preco*c.pct/100 + (c.fixa > 0 && (!c.fixaAte || i.preco < c.fixaAte) ? c.fixa*i.qtd : 0), 0));
  const custo = r2(itens.reduce((s, i) => s + i.qtd*i.custo, 0));
  return {id:"v" + (++nv), data:dia(n), ts:Date.now() - n*864e5, canal, canalNome:c.nome, cliente:"", itens:itens.map(i => ({pid:i.pid ?? null, nome:i.nome, sku:"", qtd:i.qtd, preco:i.preco, custo:i.custo, ...(i.pid ? {} : {avulso:true})})),
    subtotal, desconto:0, total:subtotal, custo, taxas, outros, lucro:r2(subtotal - custo - taxas - outros)};
}
const it = (p, qtd, preco) => ({pid:p.id, nome:p.nome, qtd, preco, custo:p.custo});

// A: dois lotes com o mesmo nome (sem SKU) que esgotaram em 7 e 5 dias, lucro de 25,6% → vale recomprar
const a1 = lote("a1", "Caneca Gato", {entrada:dia(40), compra:dia(42), qtdComprada:4});
const a2 = lote("a2", "Caneca  gato", {entrada:dia(10), compra:dia(12), qtdComprada:3});
// B: um lote com SKU e a recompra sem SKU (o Balcão não aceita SKU repetido), com o mesmo nome; o primeiro esgotou em 5 dias com 4% → gira, mas lucra pouco
const b1 = lote("b1", "Fone Azul", {sku:"FONE-1", categoria:"Eletrônicos", origem:"Loja A", custo:70, preco:100, entrada:dia(30), compra:dia(31), qtdComprada:2});
const b2 = lote("b2", "fone  AZUL", {categoria:"Eletrônicos", origem:"Loja B", custo:72, preco:120, estoque:2, qtdComprada:2, entrada:dia(3), compra:dia(5)});
// C: devolvido ao fornecedor por "Não vendeu" → encalhou
const c1 = lote("c1", "Vaso Encalhado", {entrada:dia(50), compra:dia(52), qtdComprada:3});
// D: levou 45 dias para esgotar → devagar
const d1 = lote("d1", "Lâmpada Lenta", {custo:40, preco:100, entrada:dia(60), compra:dia(61), qtdComprada:2});
// E: vendeu 1 e tem 2 parados há 45 dias → devagar (vem antes de "pouco histórico")
const e1 = lote("e1", "Tapete Parado", {estoque:2, qtdComprada:3, entrada:dia(45), compra:dia(46), preco:50});
// F: vendeu só 1 → pouco histórico
const f1 = lote("f1", "Relógio Único", {custo:100, preco:200, entrada:dia(5), compra:dia(6)});
// G: esgotou em 20 dias → acompanhar
const g1 = lote("g1", "Bolsa Média", {custo:40, preco:80, entrada:dia(25), compra:dia(26), qtdComprada:2});
// H: a caminho e sem venda → fica de fora
const h1 = lote("h1", "Item A Caminho", {estoque:2, qtdComprada:2, etapa:"a_caminho", entrada:"", compra:dia(2)});
// J: só vendeu há mais de um ano → aparece em "Tudo", não em "12 meses"
const j1 = lote("j1", "Antigo Bom", {entrada:dia(500), compra:dia(501), qtdComprada:2});
// K: esgotou em 3 dias com prejuízo e não tem estoque → gira, mas lucra pouco; o "Usar preço" abre a recompra
const k1 = lote("k1", "Copo Barato", {custo:50, preco:70, entrada:dia(20), compra:dia(21), qtdComprada:2});
const vendas = [
  venda(36, "ml", [it(a1, 1, 60)], 10), venda(35, "ml", [it(a1, 2, 60)], 20), venda(33, "ml", [it(a1, 1, 60)], 10),
  venda(9, "ml", [it(a2, 1, 60)], 10), venda(8, "ml", [it(a2, 1, 60)], 10), venda(5, "ml", [it(a2, 1, 60)], 10),
  venda(28, "shopee", [it(b1, 1, 100)], 8), venda(25, "shopee", [it(b1, 1, 100)], 8),
  venda(20, "ml", [it(d1, 1, 100)]), venda(15, "ml", [it(d1, 1, 100)]),
  venda(40, "direto", [it(e1, 1, 50)]),
  venda(4, "direto", [it(f1, 1, 200)]),
  venda(20, "direto", [it(g1, 1, 80)]), venda(5, "direto", [it(g1, 1, 80)]),
  venda(480, "direto", [it(j1, 1, 60)]), venda(470, "direto", [it(j1, 1, 60)]),
  venda(18, "ml", [it(k1, 1, 70)], 5), venda(17, "ml", [it(k1, 1, 70)], 5),
  venda(12, "direto", [{nome:"Item da planilha", qtd:3, preco:10, custo:5}]),
  venda(11, "direto", [{nome:"Brinde avulso", qtd:2, preco:15, custo:5}])
];
const devolucoes = [{id:"dv1", ts:Date.now() - 20*864e5, pid:"c1", nome:"Vaso Encalhado", qtd:3, envio:dia(20), valor:60, motivo:"Não vendeu", status:"reembolsado", recebido:60, custoUnit:20, custoTotal:60, reembolsoEm:dia(15), rastreio:"", obs:""}];
const SEED = {app:"balcao", versao:1, config:{loja:"Loja Teste", canais:CANAIS}, produtos:[a1, a2, b1, b2, c1, d1, e1, f1, g1, h1, j1, k1], vendas, movimentos:[], devolucoes, despesas:[], backupEm:dia(0)};

const h = await iniciar();
const d = await h.aparelho("sugestoes");
const T = "(s => String(s || \"\").replace(/\\u00a0/g, \" \").replace(/\\s+/g, \" \").trim())";   // o R$ formatado usa espaço não separável
// cada item da tela: a linha da tabela da seção ou da lista recolhida, com a seção onde está
const itens = () => d.ev(`[...document.querySelectorAll(".sug-tab tbody tr, .sug-lista li")].map(e => ({sec:(e.closest("[id^=sug-s-]") || {id:""}).id.replace("sug-s-", ""),
  nome:e.querySelector(".sug-nome").textContent.trim(), sub:${T}((e.querySelector(".sug-sub") || {}).textContent), txt:${T}(e.tagName === "LI" ? e.textContent : e.innerText),
  cel:[...e.querySelectorAll("td")].map(td => ${T}(td.innerText)), ...e.dataset}))`);
const item = (ls, nome) => ls.find(l => l.nome === nome);
const resumo = () => d.ev(`[...document.querySelectorAll(".sug-res")].map(b => b.dataset.v + "=" + b.querySelector(".sug-res-n").textContent + (b.disabled ? "x" : "")).join(" ")`);
const calc = canal => d.ev(`(() => { const e = document.querySelector('.calc-tab tr[data-canal="${canal}"]'); return e ? {...e.dataset, txt:${T}(e.textContent)} : null; })()`);
const escolher = (id, v) => d.ev(`(() => { const s = document.getElementById(${JSON.stringify(id)}); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event("change", {bubbles:true})); return true; })()`);
const janela = () => d.ev(`(() => { const v = id => (document.getElementById(id) || {}).value; return {t:(document.getElementById("m-title") || {}).textContent, nome:v("p-nome"), sku:v("p-sku"), cat:v("p-cat"), origem:v("p-origem"), custo:v("p-custo"), preco:v("p-preco"), sug:${T}((document.getElementById("p-sug") || {}).textContent)}; })()`);
const semEstouro = () => d.ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`);
try {
  console.log("Navegação");
  h.definirLoja(SEED);
  await d.limpar();
  ok(await d.abrir(), "abriu a loja de teste");
  ok((await d.ev(`[...document.querySelectorAll("#tabs-side .side-item")].map(b => b.dataset.tab).join(",")`)) === "painel,vender,estoque,vendas,analise,sugestoes,financeiro,novidades,ajustes", "no computador, Sugestões fica no menu lateral depois de Análise");
  await d.ev(`document.querySelector('#tabs-side [data-tab="sugestoes"]').click(); true`); await sleep(400);
  ok(await d.ev(`document.querySelector('#tabs-side [data-tab="sugestoes"]').getAttribute("aria-current") === "page" && location.hash === "#sugestoes"`), "o item do menu fica marcado e o endereço vira #sugestoes");
  ok((await d.texto()).includes("O que recomprar") && (await d.texto()).includes("Calculadora de preço"), "a tela tem as duas seções: O que recomprar e Calculadora de preço");

  console.log("\nO que recomprar (12 meses)");
  ok((await resumo()) === "vale=1 pouco=2 encalhou=1 historico=1", `4 cartões de resumo com a contagem, nesta ordem (${await resumo()})`);
  ok(await d.ev(`!document.querySelector('[data-act="sug-ver"]')`), "a fileira de chips de veredito saiu");
  ok((await d.ev(`[...document.querySelectorAll("[id^=sug-s-]")].map(e => e.id.replace("sug-s-", "")).join(",")`)) === "vale,pouco,encalhou,devagar,acompanhar,historico", "uma seção por veredito, nesta ordem; Devagar, Acompanhar e Pouco histórico recolhidos no fim");
  ok(await d.ev(`["devagar","acompanhar","historico"].every(k => { const e = document.getElementById("sug-s-" + k); return e.tagName === "DETAILS" && !e.open; })`), "as recolhidas começam fechadas");
  ok(await d.ev(`(() => { const c = document.getElementById("sug-como"), p = document.getElementById("sug-s-historico"); return c.tagName === "DETAILS" && !!(p.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) && c.textContent.includes("mais de 30 dias") && c.textContent.includes("taxas ÷ total"); })()`), "\"Como calculamos\" é um <details> no fim da página, com as regras e a conta do preço");
  ok(await d.ev(`!document.querySelector(".sug-frase") && ![...document.querySelectorAll(".sug-tab th")].some(t => /semana|Retorno/.test(t.textContent))`), "sem a frase que repetia os números e sem as colunas Lucro por semana e Retorno");
  let ls = await itens();
  const nomes = ls.map(l => l.nome);
  ok(ls.length === 9 && !nomes.includes("Item A Caminho") && !nomes.includes("Item da planilha") && !nomes.includes("Antigo Bom"), `9 itens; ficam de fora o item a caminho sem venda, "Item da planilha" e o que só vendeu há mais de um ano (${nomes.join(" | ")})`);
  ok((await d.ev(`[...document.querySelectorAll("#sug-s-vale thead th")].map(t => ${T}(t.textContent)).join("|")`)) === "Item|Vendidas|Lucro cada|% da venda|Esgotou em|Último custo|Recomprar", "Vale recomprar: Item, Vendidas, Lucro cada, % da venda, Esgotou em, Último custo e o botão");
  const A = item(ls, "Caneca  gato");
  ok(A && A.sec === "vale" && A.vendidas === "7" && A.dias === "6" && A.lucroUn === "15.35" && A.pct === "25.58", "dois lotes com o mesmo nome viram uma linha: 7 vendidas, R$ 15,35 cada, 25,6%, esgota em 6 dias em média → vale recomprar");
  ok(A && A.sub === "Loja A · Mercado Livre 7" && A.cel.join("|") === "7|R$ 15,35|25,6%|6 dias em média|R$ 20,00|Recomprar", `a linha mostra o fornecedor e os canais em cinza e os números (${A && A.sub} | ${A && A.cel.join(" | ")})`);
  ok((await d.ev(`[...document.querySelectorAll("#sug-s-pouco thead th")].map(t => ${T}(t.textContent)).join("|")`)) === "Item|Vendidas|Lucro cada|% da venda|Esgotou em|Preço para 15%|Usar preço", "Gira, mas lucra pouco: … Esgotou em, Preço para 15% e o botão Usar preço");
  const B = item(ls, "fone  AZUL"), K = item(ls, "Copo Barato");
  ok(B && B.sec === "pouco" && B.k === "s:FONE-1" && B.vendidas === "2" && B.dias === "5" && B.pct === "4.00", "o lote com SKU e a recompra sem SKU com o mesmo nome viram uma linha (o nome é o do lote mais novo): esgotou em 5 dias, 4% → gira, mas lucra pouco");
  ok(B && B.sugCanal === "shopee" && B.sugerido === "119.9" && B.cel[4] === "R$ 119,90 vendeu a R$ 100,00", `preço para 15% na Shopee pela taxa real das vendas dele (R$ 18 em R$ 100 = 18%) e o frete dele (R$ 8), com o último custo (R$ 72): ${B && B.cel[4]}`);
  ok(await d.ev(`(() => { const e = document.querySelector('#sug-s-pouco tr[data-k="s:FONE-1"] td .sug-baixo'), t = document.createElement("i"); t.style.color = "var(--warn)"; document.body.appendChild(t); const w = getComputedStyle(t).color; t.remove(); return !!e && ${T}(e.textContent) === "4%" && getComputedStyle(e).color === w; })()`), "a % da venda aparece em âmbar (a cor de aviso do tema)");
  ok(await d.ev(`document.querySelector("#sug-s-pouco .sug-sec-head").textContent.includes("pela taxa e frete das suas vendas")`), "a seção diz que o preço vem da taxa e do frete das suas vendas");
  ok(K && K.sec === "pouco" && K.sugerido === "88.9" && Number(K.lucroUn) < 0, `com prejuízo também entra em "gira, mas lucra pouco", com preço para 15% de R$ 88,90 (${K && K.cel[4]})`);
  ok((await d.ev(`[...document.querySelectorAll("#sug-s-pouco tbody tr")].map(t => t.dataset.k).join(",")`)) === "s:FONE-1,n:copo barato", "ordenado pela % da venda, da maior para a menor");
  ok((await d.ev(`[...document.querySelectorAll("#sug-s-encalhou thead th")].map(t => ${T}(t.textContent)).join("|")`)) === "Item|Comprou|Vendeu|Devolveu|O que aconteceu" && await d.ev(`!document.querySelector('#sug-s-encalhou [data-act="recomprar"]')`), "Encalhou: Item, Comprou, Vendeu, Devolveu, O que aconteceu; sem botão de recomprar");
  const C = item(ls, "Vaso Encalhado");
  ok(C && C.sec === "encalhou" && C.cel.join("|") === "3|0|3|Devolvidos 30 dias depois de chegar, sem nenhuma venda. Reembolso de R$ 60,00.", `o que aconteceu, numa frase curta: ${C && C.cel.join(" | ")}`);
  ok(item(ls, "Lâmpada Lenta")?.sec === "devagar" && item(ls, "Lâmpada Lenta").txt.includes("esgotou em 45 dias"), "levou 45 dias para esgotar → Devagar, numa linha");
  ok(item(ls, "Tapete Parado")?.sec === "devagar" && item(ls, "Tapete Parado").txt.includes("2 em estoque há 45 dias"), "estoque parado há 45 dias → Devagar (antes de \"pouco histórico\")");
  ok(item(ls, "Relógio Único")?.sec === "historico" && item(ls, "Relógio Único").txt === "Relógio Único · 1 vendido · R$ 100,00 de lucro (50%) · esgotou em 1 dia", `vendeu 1 → Pouco histórico: "${item(ls, "Relógio Único")?.txt}"`);
  ok(item(ls, "Bolsa Média")?.sec === "acompanhar" && item(ls, "Bolsa Média").dias === "20", "esgotou em 20 dias → Acompanhar");
  ok(item(ls, "Brinde avulso")?.vendidas === "2", "item avulso com nome entra pelo nome");

  console.log("\nResumo leva à seção");
  await d.clicar('.sug-res[data-v="historico"]'); await sleep(700);
  ok(await d.ev(`document.getElementById("sug-s-historico").open && document.activeElement === document.querySelector("#sug-s-historico summary")`), "tocar em Pouco histórico abre a lista recolhida e põe o foco nela");
  ok(await d.ev(`(() => { const r = document.getElementById("sug-s-historico").getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight; })()`), "e a tela rola até ela");
  await d.clicar('.sug-res[data-v="vale"]'); await sleep(700);
  ok(await d.ev(`document.activeElement === document.getElementById("sug-h-vale")`), "tocar em Vale recomprar leva ao título da seção");
  await d.clicar('[data-act="sug-como"]'); await sleep(700);
  ok(await d.ev(`document.getElementById("sug-como").open`), "o link \"Como calculamos\" abre a explicação no fim");

  console.log("\nFiltros");
  await d.act("sug-per", {v:"tudo"}); await sleep(250);
  ls = await itens();
  ok(item(ls, "Antigo Bom")?.dias === "30" && item(ls, "Antigo Bom").sec === "acompanhar", "em \"Tudo\" aparece o que vendeu há mais de um ano (30 dias → acompanhar)");
  await d.act("sug-per", {v:"90d"}); await sleep(250);
  ok((await itens()).length === 9, "90 dias: os mesmos 9 itens");
  await escolher("sug-cat", "Eletrônicos"); await sleep(250);
  ls = await itens();
  ok(ls.length === 1 && ls[0].k === "s:FONE-1" && (await resumo()) === "vale=0x pouco=1 encalhou=0x historico=0x", `filtro de categoria: Eletrônicos mostra só o fone, e os cartões sem itens ficam desligados (${await resumo()})`);
  await escolher("sug-cat", ""); await sleep(250);

  console.log("\nRecomprar e Usar preço");
  await d.clicar(`#sug-s-vale tr[data-k="n:caneca gato"] [data-act="recomprar"]`); await sleep(400);
  let form = await janela();
  ok(form.t === "Adicionar compra" && form.nome === "Caneca  gato" && form.sku === "" && form.cat === "Casa" && form.origem === "Loja A" && form.custo === "20,00" && form.preco === "60,00", `Recomprar abre a compra preenchida com o último lote (sem SKU, que não pode repetir): ${JSON.stringify(form)}`);
  await d.valor("#p-qtd", "3");
  await d.enviar("f-item");
  ok(await d.esperar(`!document.getElementById("f-item")`, 4000), "a compra foi salva");
  await sleep(300);
  ls = await itens();
  ok(ls.filter(l => l.k === "n:caneca gato").length === 1, "o lote novo entra no mesmo grupo: continua uma linha só");
  // com estoque: abre o lote mais novo com o preço sugerido no lugar, sem salvar sozinho
  await d.clicar(`#sug-s-pouco tr[data-k="s:FONE-1"] [data-act="usar-sugerido"]`); await sleep(400);
  form = await janela();
  ok(form.t === "fone  AZUL" && form.preco === "119,90" && form.custo === "72,00", `Usar preço com estoque abre o lote que está à venda com R$ 119,90 no preço (${JSON.stringify(form)})`);
  ok(form.sug.includes("Shopee R$ 119,90") && form.sug.includes("Shopee: pela taxa e frete das suas vendas"), `na janela, "Para 15%" usa a mesma conta (${form.sug})`);
  await d.act("close"); await sleep(250);
  ok(h.loja().dados.produtos.find(p => p.id === "b2").preco === 120, "fechar sem salvar não muda o preço");
  // sem estoque: abre a recompra com o preço sugerido
  await d.clicar(`#sug-s-pouco tr[data-k="n:copo barato"] [data-act="usar-sugerido"]`); await sleep(400);
  form = await janela();
  ok(form.t === "Adicionar compra" && form.nome === "Copo Barato" && form.preco === "88,90" && form.custo === "50,00", `Usar preço sem estoque abre a recompra com R$ 88,90 (${JSON.stringify(form)})`);
  await d.act("close"); await sleep(250);

  console.log("\nCalculadora de preço");
  await d.act("sug-sec", {v:"calculadora"}); await sleep(300);
  ok(await d.ev(`(() => { const h = document.getElementById("cp-f-0").closest(".field").querySelector(".hint").textContent; return ${T}(h) === "média dos seus envios: R$ 7,27"; })()`), "o frete do Mercado Livre vem preenchido com a média por unidade das suas vendas ali (R$ 80 ÷ 11 = R$ 7,27)");
  ok(await d.ev(`document.getElementById("cp-alvo").value === "15" && document.getElementById("cp-item").value === ""`), "o lucro desejado começa no mínimo de Ajustes (15%), sem item escolhido");
  for (let i = 0; i < 6; i++) await d.valor(`#cp-f-${i}`, "0");
  const casos = [["20", "37.9", "abaixo dos R$ 79: a taxa fixa de R$ 6,25 entra"], ["60", "84.9", "acima dos R$ 79: sem taxa fixa"], ["50", "79.9", "no degrau: abaixo de R$ 79 não chega, então o preço é o de R$ 79 em diante"]];
  for (const [custo, esperado, txt] of casos){
    await d.valor("#cp-custo", custo); await sleep(80);
    const r = await calc("ml");
    ok(r && r.preco === esperado && Number(r.lucro) >= Number(r.preco) * 0.15 && Number(r.pct) >= 15, `custo R$ ${custo}: R$ ${esperado.replace(".", ",")}0 no Mercado Livre, ${txt}; lucro R$ ${r && r.lucro} (${r && Number(r.pct).toFixed(1)}%) ≥ 15%`);
  }
  // a busca não cai na conta ingênua (sem o degrau, R$ 70,90 daria prejuízo frente ao pedido)
  await d.valor("#cp-custo", "50"); await sleep(80);
  const sh = await calc("shopee"), dir = await calc("direto");
  ok(sh && Number(sh.preco.split(".")[1] || 0) === 9 && Number(sh.lucro) >= Number(sh.preco) * 0.15, `Shopee (taxa fixa sempre): R$ ${sh && sh.preco}, lucro ≥ 15%`);
  ok(dir && dir.preco === "58.9" && dir.taxa === "0", `Direto (sem taxa): R$ 50 ÷ 0,85 = R$ 58,83, sobe para R$ ${dir && dir.preco}`);
  await d.act("calc-tipo", {v:"rs"}); await sleep(250);
  await d.valor("#cp-alvo", "20"); await sleep(80);
  let r = await calc("ml");
  ok(r && r.preco === "81.9" && Number(r.lucro) >= 20, `lucro desejado em R$: R$ 20 no Mercado Livre pede R$ 81,90 (lucro R$ ${r && r.lucro})`);
  await d.act("calc-modo", {v:"inverso"}); await sleep(250);
  await d.valor("#cp-preco", "100"); await sleep(80);
  const inv = {ml:await calc("ml"), shopee:await calc("shopee"), direto:await calc("direto")};
  ok(inv.ml.lucro === "36" && inv.shopee.lucro === "32" && inv.direto.lucro === "50" && inv.ml.pct === "36.00", `modo inverso, se vender por R$ 100 com custo R$ 50: ML R$ ${inv.ml.lucro}, Shopee R$ ${inv.shopee.lucro}, Direto R$ ${inv.direto.lucro}`);
  await d.act("calc-modo", {v:"preco"}); await d.act("calc-tipo", {v:"pct"}); await sleep(250);
  // com um item: nos canais onde ele vendeu, a taxa e o frete das vendas dele; nos outros, Ajustes e a média do canal
  await escolher("cp-item", "s:FONE-1"); await sleep(300);
  ok((await d.ev(`document.getElementById("cp-custo").value`)) === "72,00", "escolher o item preenche o último custo dele (R$ 72,00)");
  ok(await d.ev(`(() => { const i = document.querySelector('[data-calc-frete="shopee"]'); return i.value === "8,00" && ${T}(i.closest(".field").querySelector(".hint").textContent) === "frete deste item: R$ 8,00"; })()`), "o frete da Shopee vira o do item (R$ 8,00)");
  let csh = await calc("shopee"), cml = await calc("ml");
  ok(csh && csh.real === "1" && csh.preco === "119.9" && csh.txt.includes("pela taxa e frete das suas vendas"), `Shopee: R$ 119,90 pela taxa e frete das suas vendas, o mesmo das Sugestões (${csh && csh.txt})`);
  ok(cml && !cml.real && cml.preco === "111.9" && !cml.txt.includes("suas vendas"), `Mercado Livre (o item não vendeu lá): taxas de Ajustes e a média do canal, R$ 111,90 (${cml && cml.txt})`);
  await d.valor('[data-calc-frete="shopee"]', "0"); await sleep(80);
  csh = await calc("shopee");
  ok(csh && csh.preco === "107.9" && csh.txt.includes("pela taxa das suas vendas") && !csh.txt.includes("e frete"), `mudar o frete à mão mantém a taxa real: R$ 107,90 (${csh && csh.txt})`);
  await escolher("cp-item", ""); await sleep(300);
  ok((await calc("shopee")).real === undefined, "sem item, volta às taxas de Ajustes");

  console.log("\nJanela do item e Vender");
  await d.aba("estoque"); await sleep(300);
  await d.act("novo-item"); await d.esperar(`!!document.getElementById("f-item")`);
  ok(await d.ev(`document.getElementById("p-sug").textContent === ""`), "sem custo, a linha de preços não aparece");
  await d.valor("#p-custo", "20"); await sleep(80);
  const sug = await d.ev(`[...document.querySelectorAll("#p-sug button")].map(b => ${T}(b.textContent) + "=" + b.dataset.v)`);
  ok(sug.includes("Mercado Livre R$ 47,90=47,90") && sug.some(s => s.startsWith("OLX, Facebook Marketplace e Direto R$ 23,90")) && !(await d.texto("#p-sug")).includes("suas vendas"), `item novo: "Para 15%: …" por canal pelas taxas de Ajustes, os de mesmo preço juntos (${sug.join(" · ")})`);
  await d.clicar(`#p-sug button[data-v="47,90"]`); await sleep(80);
  ok(await d.ev(`document.getElementById("p-preco").value === "47,90" && document.getElementById("p-margem").textContent.includes("Sobra")`), "tocar num valor preenche o preço de venda");
  await d.act("close"); await sleep(200);
  await d.aba("vender"); await sleep(300);
  await d.act("add-item", {id:"b2"}); await sleep(200);
  await d.valor("#v-canal", "shopee"); await d.valor("#vi-preco-0", "90"); await sleep(80);
  ok(await d.ev(`(document.getElementById("v-abaixo") || {}).textContent === "Lucro abaixo do seu mínimo de 15% da venda."`), "em Vender, lucro de 1,6% mostra o aviso discreto");
  await d.valor("#vi-preco-0", "120"); await sleep(80);
  ok(await d.ev(`!document.getElementById("v-abaixo")`), "com lucro de 22,7%, o aviso some");
  await d.act("limpar-venda"); await sleep(150);

  console.log("\nAjustes");
  await d.aba("ajustes"); await sleep(300);
  ok(await d.ev(`document.getElementById("aj-lmin").value === "15"`), "Ajustes mostra \"Lucro mínimo desejado\" com 15% (o padrão)");
  await d.valor("#aj-lmin", "30");
  let salvo = false;
  for (let i = 0; i < 40 && !salvo; i++){ await sleep(150); salvo = (h.loja().dados.config || {}).lucroMin === 30; }
  ok(salvo, "o mínimo de 30% fica salvo na config da loja");
  await d.aba("sugestoes"); await d.act("sug-sec", {v:"recomprar"}); await sleep(300);
  ls = await itens();
  const A30 = item(ls, "Caneca  gato");
  ok(A30 && A30.sec === "pouco" && A30.sugerido === "65.9" && A30.cel[4] === "R$ 65,90 vendeu a R$ 60,00", `com mínimo de 30%, a caneca (25,6%) passa para "gira, mas lucra pouco" e o preço segue o novo mínimo, pela taxa real (24,4%) e o frete dela (R$ 10): ${A30 && A30.cel[4]}`);
  ok((await d.texto()).includes("Lucro mínimo desejado: 30% da venda") && await d.ev(`[...document.querySelectorAll("#sug-s-pouco thead th")].some(t => t.textContent === "Preço para 30%")`), "o topo e a coluna mostram o mínimo atual (30%)");
  await d.aba("ajustes"); await sleep(250); await d.valor("#aj-lmin", "abc"); await sleep(1200);
  ok(h.loja().dados.config.lucroMin === 30, "um valor inválido não muda o mínimo salvo");
  await d.valor("#aj-lmin", "15");
  salvo = false; for (let i = 0; i < 40 && !salvo; i++){ await sleep(150); salvo = h.loja().dados.config.lucroMin === 15; }
  ok(salvo, "voltou para 15%");

  console.log("\nCelular e layout");
  await d.aba("sugestoes"); await sleep(300);
  ok(await semEstouro(), "1440: a página não fica mais larga que a tela");
  ok(await d.ev(`[...document.querySelectorAll(".sug-tabela .scroll")].every(s => s.scrollWidth <= s.clientWidth + 1)`), "1440: as tabelas cabem sem rolar para o lado");
  await d.tamanho(390, 844, true); await sleep(400);
  ok(await semEstouro(), "390: a página não fica mais larga que a tela");
  ok(await d.ev(`[...document.querySelectorAll(".sug-tabela")].every(t => getComputedStyle(t).display === "none") && document.querySelectorAll(".sug-cartoes .sug-card").length === 4`), "390: cartões em vez de tabelas (1 vale, 2 lucram pouco, 1 encalhou)");
  ok(await d.ev(`(() => { const bs = [...document.querySelectorAll(".sug-res")].map(b => b.getBoundingClientRect()); return Math.abs(bs[0].top - bs[1].top) < 1 && Math.abs(bs[0].top - bs[2].top) > 10 && Math.abs(bs[0].left - bs[2].left) < 1; })()`), "390: os cartões de resumo ficam em 2 colunas");
  ok(await d.ev(`(() => { const ns = [...document.querySelectorAll(".sug-res-n")].map(n => n.getBoundingClientRect().bottom); return Math.abs(ns[0] - ns[1]) < 1; })()`), "390: os números do resumo ficam alinhados, mesmo com o título em duas linhas");
  ok(await d.ev(`[...document.querySelectorAll(".sug-card .btn")].every(b => b.getBoundingClientRect().height >= 44)`), "390: os botões dos cartões têm pelo menos 44 px de altura");
  ok(await d.ev(`(() => { const b = document.getElementById("btn-sugestoes"), r = b.getBoundingClientRect(); return getComputedStyle(b).display !== "none" && r.width > 0 && r.right <= innerWidth && b.getAttribute("aria-current") === "page"; })()`), "390: a lâmpada fica no topo, ao lado de Ajustes, marcada nesta tela");
  ok(await d.ev(`document.querySelectorAll("#tabs-bottom .tab").length === 6 && !document.querySelector('#tabs-bottom [data-tab="sugestoes"]')`), "390: a barra de baixo continua com as 6 seções");
  await d.act("sug-sec", {v:"calculadora"}); await sleep(300);
  await d.valor("#cp-custo", "20"); await sleep(80);
  ok(await semEstouro() && await d.ev(`document.querySelectorAll(".calc-cartoes .calc-card").length === 6`), "390: calculadora em cartões, sem estourar a tela");
  await d.tamanho(320, 640, true); await sleep(400);
  ok(await semEstouro(), "320: a calculadora não fica mais larga que a tela");
  await d.act("sug-sec", {v:"recomprar"}); await sleep(300);
  ok(await semEstouro(), "320: O que recomprar não fica mais larga que a tela");
  await d.tamanho(1440, 900, false); await sleep(300);

  console.log("\nSem vendas");
  h.definirLoja({...SEED, vendas:[], devolucoes:[]});
  await d.limpar();
  ok(await d.abrir("#sugestoes"), "abriu direto em #sugestoes");
  ok((await d.texto()).includes("Venda alguns itens para ver as sugestões."), "sem vendas: \"Venda alguns itens para ver as sugestões.\"");
} catch(e){ ok(false, "erro: " + (e && e.stack || e)); }
const res = fim(h);
await h.fechar();
process.exit(res);
