// Regressões das telas, no modo nuvem com o Supabase falso (tools/harness.mjs):
// lembrete de cópia, importar e desfazer planilha, ícone na tela do celular (manifesto e service worker)
// e tela de carregamento (login, cor da loja, demora, reduzir movimento, sem GSAP).
// Uso: node tools/pag-test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {iniciar, ok, fim, sleep, hoje, CONTA} from "./harness.mjs";

const dia = n => { const d = new Date(Date.now() - n*864e5); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const br = iso => iso.split("-").reverse().join("/");
const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), "balcao-planilhas-"));
fs.writeFileSync(path.join(PASTA, "vendas.csv"), `Data;Produto;Canal;Quantidade;Valor;Custo\n${br(dia(3))};Camiseta azul;Instagram;1;80,00;30,00\n${br(dia(2))};Boné;Mercado Livre;2;100,00;40,00\n`);
fs.writeFileSync(path.join(PASTA, "estoque.csv"), `Produto;Quantidade;Custo unitário;Preço de venda\nTênis X;3;100,00;200,00\nMochila;2;50,00;120,00\n`);

const h = await iniciar();
const d = await h.aparelho("celular", {largura:390, altura:844, celular:true, isolado:false});
const nuvem = () => h.loja().dados;
async function importar(nome, tipoEsperado){
  await d.aba("ajustes"); await sleep(200);
  await d.clicar('[data-act="importar-excel"]'); await sleep(200);
  await d.arquivos("#onb-xl", [path.join(PASTA, nome)]);
  ok(await d.esperar(`!!document.querySelector('[data-act="xl-importar"]')`), `planilha ${nome} lida`);
  const tipo = await d.ev(`document.querySelector("select[data-xg-tipo]").value`);
  ok(tipo === tipoEsperado, `${nome} reconhecida como ${tipo}`);
  const dup = await d.ev(`document.body.innerText.includes("desfaça ela antes em Ajustes")`);
  await d.clicar('[data-act="xl-importar"]');
  await d.esperar(`!document.querySelector('[data-act="xl-importar"]')`);
  await sleep(1800); // a nuvem salva ~1,2 s depois da última mudança
  return dup;
}
async function desfazer(id){
  const sel = `[data-act="desfazer-imp"][data-id="${id}"]`;
  await d.clicar(sel); await sleep(150);
  ok((await d.texto(sel)).includes("Toque de novo"), "o primeiro toque em Desfazer só pede confirmação");
  const antes = JSON.stringify(nuvem());
  await sleep(300);
  ok(antes === JSON.stringify(nuvem()), "nada é apagado no primeiro toque");
  await d.clicar(sel); await sleep(1800);
}

try {
  const seed = {app:"balcao", versao:1, config:{loja:"Loja Teste"},
    produtos:[{id:"p1", nome:"Caneca", sku:"", categoria:"", origem:"", custo:10, preco:30, estoque:5, qtdComprada:6, etapa:"anunciado", compra:dia(40), entrada:dia(40), anuncios:[], criadoEm:1}],
    vendas:[
      {id:"v1", data:dia(20), ts:Date.now() - 20*864e5, canal:"ml", canalNome:"Mercado Livre", itens:[{pid:"p1", nome:"Caneca", qtd:1, preco:30, custo:10}], subtotal:30, desconto:0, total:30, custo:10, taxas:5, outros:0, lucro:15},
      {id:"vold", data:dia(65), ts:Date.now() - 65*864e5, canal:"direto", canalNome:"Direto", itens:[{pid:null, avulso:true, nome:"Item antigo", qtd:1, preco:50, custo:20}], subtotal:50, desconto:0, total:50, custo:20, taxas:0, outros:0, lucro:30, importado:"planilha"}],
    movimentos:[], devolucoes:[],
    despesas:[{id:"dold", nome:"Aluguel antigo", valor:100, data:dia(70), tipo:"outra", ts:1, importado:"planilha"}]};

  // ---------- lembrete de cópia ----------
  console.log("\nLembrete de cópia");
  h.definirLoja(seed);
  await d.limpar(); ok(await d.abrir(), "abriu a loja");
  ok((await d.texto()).includes("Você ainda não baixou nenhuma cópia dos seus dados."), "o Painel mostra o lembrete (nunca baixou)");
  await d.clicar('[data-act="copia-depois"]'); await sleep(200);
  ok(!(await d.texto()).includes("ainda não baixou"), "Lembrar depois esconde o aviso");
  const adiada = await d.ev(`localStorage.getItem("balcao.copia.adiada.${CONTA.id}")`);
  ok(adiada > hoje(), "adiado até " + adiada);
  await d.ev(`localStorage.removeItem("balcao.copia.adiada.${CONTA.id}"); true`);
  await d.aba("vendas"); await d.aba("painel"); await sleep(200);
  ok((await d.texto()).includes("ainda não baixou"), "o aviso volta quando o adiamento acaba");
  await d.clicar('.banner [data-act="backup"]'); await sleep(1800);
  ok(!(await d.texto()).includes("ainda não baixou"), "depois de baixar, o aviso some");
  ok(nuvem().backupEm === hoje(), "a data da cópia foi salva na nuvem: " + nuvem().backupEm);
  await d.recarregar();
  ok(!(await d.texto()).includes("ainda não baixou") && !(await d.texto()).includes("Sua última cópia"), "depois de recarregar, continua sem aviso");
  h.definirLoja({...nuvem(), backupEm:dia(9)});
  await d.recarregar();
  const m = await d.texto();
  ok(m.includes("Sua última cópia dos dados foi há"), "cópia de 9 dias atrás gera aviso: " + (m.match(/Sua última cópia[^.]*\./) || [""])[0]);
  await d.aba("ajustes"); await sleep(200);
  ok((await d.texto()).includes("Última cópia baixada em"), "Ajustes mostra a data da última cópia");
  ok((await d.texto("#aj-app")).includes("Ícone na tela do celular"), "Ajustes mostra a seção do ícone");

  // ---------- importar e desfazer ----------
  console.log("\nImportar e desfazer planilha");
  ok((await d.texto("#aj-importar")).includes("Importações antigas"), "importações antigas aparecem na lista");
  await importar("vendas.csv", "vendas");
  let n = nuvem();
  const lote1 = n.config.importacoes.at(-1);
  ok(lote1 && lote1.arquivo === "vendas.csv", "registro da importação 1");
  ok(n.vendas.filter(v => v.lote === lote1.id).length === 2, "2 vendas com o lote 1");
  const insta = n.config.canais.find(c => c.nome === "Instagram");
  ok(insta && lote1.canais.includes(insta.id), "canal Instagram criado e registrado no lote 1");
  await importar("estoque.csv", "estoque");
  n = nuvem();
  const lote2 = n.config.importacoes.at(-1);
  ok(n.produtos.filter(p => p.lote === lote2.id).length === 2, "2 itens com o lote 2");
  ok(n.movimentos.filter(x => x.lote === lote2.id).length === 2, "2 movimentos de compra com o lote 2");
  ok(await importar("vendas.csv", "vendas"), "o aviso de planilha repetida fala em desfazer");
  n = nuvem();
  const lote3 = n.config.importacoes.at(-1);
  ok(n.vendas.filter(v => v.lote === lote3.id).length === 2 && lote3.canais.length === 0, "importação repetida: 2 vendas, nenhum canal novo");
  ok(n.vendas.length === 6, "total de vendas: " + n.vendas.length);
  // uma venda feita depois, com o Tênis X importado
  const t = n.produtos.find(p => p.nome === "Tênis X");
  n.vendas.push({id:"vt", data:dia(1), ts:Date.now(), canal:"shopee", canalNome:"Shopee", itens:[{pid:t.id, nome:t.nome, qtd:1, preco:200, custo:100}], subtotal:200, desconto:0, total:200, custo:100, taxas:28, outros:0, lucro:72});
  h.definirLoja(n);
  await d.recarregar(); await d.aba("ajustes"); await sleep(200);
  let sec = await d.texto("#aj-importar");
  ok(await d.ev(`document.querySelectorAll('[data-act="desfazer-imp"]').length`) === 4, "4 importações na lista");
  ok(sec.includes("1 item fica no Estoque"), "item já vendido fica");
  ok(!sec.includes("Sai também o canal"), "com a repetida ainda lá, o Instagram não sai");
  await desfazer(lote3.id);
  n = nuvem();
  ok(!n.vendas.some(v => v.lote === lote3.id), "lote 3 apagado");
  ok(n.vendas.filter(v => v.lote === lote1.id).length === 2, "lote 1 continua");
  ok(n.config.canais.some(c => c.nome === "Instagram"), "Instagram continua (o lote 1 usa)");
  ok(n.config.importacoes.find(r => r.id === lote3.id).desfeitaEm, "lote 3 marcado como desfeito");
  ok((await d.texto("#aj-importar")).includes("Sai também o canal Instagram, criado por ela."), "agora o lote 1 avisa que o Instagram sai");
  await desfazer(lote1.id);
  n = nuvem();
  ok(!n.vendas.some(v => v.lote === lote1.id) && !n.config.canais.some(c => c.nome === "Instagram"), "lote 1 e Instagram apagados");
  await desfazer(lote2.id);
  n = nuvem();
  ok(n.produtos.some(p => p.nome === "Tênis X") && !n.produtos.some(p => p.nome === "Mochila"), "Mochila saiu, Tênis X (vendido) ficou");
  ok(n.movimentos.filter(x => x.lote === lote2.id).length === 1, "o movimento da Mochila saiu, o do Tênis ficou");
  ok(n.vendas.some(v => v.id === "vt") && n.vendas.some(v => v.id === "v1"), "vendas feitas no Balcão continuam");
  await desfazer("antigas");
  n = nuvem();
  ok(!n.vendas.some(v => v.id === "vold") && !n.despesas.some(x => x.id === "dold"), "importações antigas apagadas");
  ok(n.produtos.some(p => p.id === "p1"), "a Caneca (cadastrada no Balcão) continua");
  ok(!(await d.texto("#aj-importar")).includes("Planilhas importadas"), "a lista some quando não sobra nada para desfazer");
  await d.valor("#aj-loja", "Loja Nova");
  await sleep(2500);
  n = nuvem();
  ok(n.config.loja === "Loja Nova" && n.config.importacoes.length === 4, "salvar Ajustes mantém o registro de importações (" + n.config.importacoes.length + ")");

  // ---------- ícone na tela do celular ----------
  console.log("\nÍcone na tela do celular");
  const man = await d.cmd("Page.getAppManifest");
  ok(man.errors && man.errors.length === 0, "manifesto sem erros " + JSON.stringify(man.errors));
  await d.ev(`navigator.serviceWorker.register("sw.js").then(() => navigator.serviceWorker.ready).then(() => true)`);
  await sleep(500);
  const inst = await d.cmd("Page.getInstallabilityErrors");
  ok(inst.installabilityErrors && inst.installabilityErrors.length === 0, "instalável: " + JSON.stringify(inst.installabilityErrors));
  await d.abrir();  // navegação normal: o recarregar forçado (sem cache) não passa pelo service worker
  ok(await d.ev(`!!navigator.serviceWorker.controller`), "o service worker controla a página");
  ok((await d.texto()).length > 0, "a página abre com o service worker");
  await d.ev(`navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.map(r => r.unregister()))).then(() => true)`);

  // ---------- janelas no celular ----------
  console.log("\nJanelas no celular");
  const janela = () => d.ev(`(() => { const ov = document.querySelector(".overlay"), r = document.querySelector(".sheet").getBoundingClientRect();
    return {topo:Math.round(r.top), base:Math.round(r.bottom), rola:ov.scrollHeight > ov.clientHeight, vh:innerHeight}; })()`);
  const alcanca = id => d.ev(`(() => { const el = document.getElementById(${JSON.stringify(id)}), r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + 10, r.top + r.height / 2) === el; })()`);
  await d.aba("painel"); await sleep(200);
  await d.act("novo-item"); await d.esperar(`!!document.getElementById("f-item")`); await sleep(700);
  let j = await janela();
  ok(j.rola && j.topo >= 0, `Nova compra (mais alta que a tela) começa no alto e rola (topo ${j.topo})`);
  ok(await alcanca("p-nome"), "o nome do item fica visível e dá para tocar");
  ok(await d.ev(`document.activeElement.id === "p-nome"`), "o cursor já está no nome do item");
  await d.ev(`document.querySelector(".overlay").scrollTop = 1e6; true`); await sleep(200);
  ok(await d.ev(`(() => { const b = document.querySelector('#f-item button[type="submit"]').getBoundingClientRect(); return b.bottom <= innerHeight && b.top >= 0; })()`), "rolando até o fim, o botão Adicionar aparece");
  await d.act("close"); await sleep(400);
  await d.act("editar", {id:"p1"}); await d.esperar(`!!document.getElementById("f-item")`); await sleep(700);
  j = await janela(); ok(j.topo >= 0 && await alcanca("p-nome"), `a edição de um item também começa no alto (topo ${j.topo})`);
  await d.act("close"); await sleep(400);
  await d.tamanho(390, 1600, true); await sleep(200);
  await d.act("devolver", {id:"p1"}); await sleep(700);
  j = await janela(); ok(!j.rola && Math.abs(j.base - j.vh) <= 1, `janela que cabe na tela continua encostada no pé (${j.base} de ${j.vh})`);
  await d.act("close"); await sleep(400);
  await d.tamanho(390, 844, true); await sleep(200);
  await d.aba("vendas"); await sleep(300);
  await d.act("editar-venda", {id:"v1"}); await sleep(800);
  j = await janela(); ok(j.topo >= 0 && await alcanca("ev-data"), `Editar venda (começa por uma data) abre no alto (topo ${j.topo})`);
  await d.act("close"); await sleep(400);
  await d.tamanho(390, 600, true); await sleep(200);
  await d.act("cancelar-venda", {id:"v1"}); await sleep(800);
  j = await janela(); ok(j.topo >= 0, `Cancelada ou devolvida numa tela baixa abre no alto (topo ${j.topo})`);
  await d.ev(`document.querySelector(".overlay").scrollTop = 1e6; true`); await sleep(200);
  ok(await d.ev(`(() => { const b = document.querySelector(".sheet-foot").getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight + 1; })()`), "e rolando chega aos botões");
  await d.act("close"); await sleep(400);
  await d.tamanho(390, 844, true); await sleep(200);

  console.log("\nBarra de cima e de baixo no celular");
  // uma mudança de verdade, para a etiqueta ganhar a hora do salvamento
  await d.act("editar", {id:"p1"}); await d.esperar(`!!document.getElementById("f-item")`);
  await d.valor("#p-preco", "32,00"); await d.enviar("f-item"); await sleep(2500);
  for (const larg of [390, 320]){
    await d.tamanho(larg, 800, true); await sleep(200);
    const s = await d.ev(`(() => { const e = document.getElementById("salvo"); return {txt:e.innerText, cortado:e.scrollWidth > e.clientWidth}; })()`);
    ok(/^Salvo · \d\d:\d\d$/.test(s.txt) && !s.cortado, `em ${larg} px a etiqueta mostra a hora inteira ("${s.txt}")`);
  }
  await d.tamanho(390, 844, true); await sleep(200);
  for (const aba of ["painel", "estoque", "vendas"]){
    await d.aba(aba); await sleep(300);
    const cor = await d.ev(`[...document.querySelectorAll("#tabs-bottom .tab")].filter(t => getComputedStyle(t.querySelector("svg")).backgroundColor !== "rgba(0, 0, 0, 0)").map(t => t.dataset.tab).join(",")`);
    ok(cor === aba, `em ${aba}, só o ícone de ${aba} fica colorido (${cor})`);
  }

  // ---------- comemoração de meta ----------
  console.log("\nComemoração de meta");
  const ym = hoje().slice(0, 7), mesNome = new Intl.DateTimeFormat("pt-BR", {month:"long"}).format(new Date());
  h.definirLoja({app:"balcao", versao:1, config:{loja:"Loja Teste", canais:[{id:"direto", nome:"Direto", pct:0, fixa:0, fixaAte:0}], metas:{ligado:true, hist:[{desde:ym, fat:100, lucro:400, vendas:3}]}},
    produtos:[{id:"p1", nome:"Caneca", sku:"", categoria:"", origem:"", custo:10, preco:60, estoque:20, qtdComprada:20, etapa:"anunciado", compra:dia(5), entrada:dia(5), anuncios:[], criadoEm:1}],
    vendas:[], movimentos:[], devolucoes:[], despesas:[], backupEm:hoje()});
  // guarda todos os avisos que aparecem (eles somem sozinhos depois de alguns segundos)
  const gravarAvisos = () => d.ev(`(() => { window.__avisos = []; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.textContent && window.__avisos.push(n.textContent)))).observe(document.getElementById("toasts"), {childList:true}); return true; })()`);
  const metasDitas = () => d.ev(`window.__avisos.filter(t => /^Metas? de/.test(t))`);
  const venderCaneca = async () => { await d.aba("vender"); await sleep(200); await d.act("add-item", {id:"p1"}); await sleep(150); await d.act("registrar"); await sleep(900); };
  await d.limpar(); ok(await d.abrir(), "abriu a loja com metas de faturamento (R$ 100), lucro (R$ 400) e vendas (3)");
  await gravarAvisos(); await sleep(1300);
  ok((await metasDitas()).length === 0, "nenhuma meta batida: nenhuma comemoração ao abrir");
  await venderCaneca();
  ok((await metasDitas()).length === 0, "1ª venda (R$ 60): nada ainda");
  await venderCaneca();
  ok(JSON.stringify(await metasDitas()) === JSON.stringify([`Meta de faturamento de ${mesNome} batida`]), `2ª venda passa de R$ 100: "Meta de faturamento de ${mesNome} batida"`);
  await venderCaneca();
  ok(JSON.stringify(await metasDitas()) === JSON.stringify([`Meta de faturamento de ${mesNome} batida`, `Meta de vendas de ${mesNome} batida`]), "3ª venda: só a meta de vendas (a de faturamento não repete)");
  await venderCaneca();
  ok((await metasDitas()).length === 2, "4ª venda: nenhuma comemoração nova");
  ok(await d.ev(`Object.keys(localStorage).some(k => k.includes("festa.metas.${CONTA.id}"))`), "o que já foi comemorado fica guardado por conta");
  // outro aparelho bate a meta de lucro enquanto este está com o Painel aberto
  await d.aba("painel"); await sleep(5500);
  const dl = h.loja().dados;
  dl.vendas.push({id:"vfora", data:hoje(), ts:Date.now(), canal:"direto", canalNome:"Direto", cliente:"", itens:[{pid:null, avulso:true, nome:"Lote", qtd:1, preco:1000, custo:100}], subtotal:1000, desconto:0, total:1000, custo:100, taxas:0, outros:0, lucro:900});
  h.definirLoja(dl);
  await d.esconder(); await d.mostrar();
  ok(await d.esperar(`window.__avisos.some(t => t.includes("Chegaram mudanças"))`, 9000), "a venda do outro aparelho chegou pela sincronização");
  await sleep(800);
  ok((await metasDitas()).length === 2, "com o Painel já aberto, a sincronização não comemora");
  await d.aba("vendas"); await sleep(300); await d.aba("painel"); await sleep(900);
  ok((await metasDitas()).includes(`Meta de lucro de ${mesNome} batida`), "ao voltar para o Painel: Meta de lucro batida em outro aparelho");
  await d.abrir(); await gravarAvisos(); await sleep(1500);
  ok((await metasDitas()).length === 0, "reabrindo o app, nada repete no mesmo mês");
  await d.ev(`Object.keys(localStorage).filter(k => k.includes("festa.metas")).forEach(k => localStorage.removeItem(k)); true`);
  await d.abrir(); await gravarAvisos(); await sleep(1500);
  ok(JSON.stringify(await metasDitas()) === JSON.stringify([`Metas de faturamento, de lucro e de vendas de ${mesNome} batidas`]), "ao entrar no app com o Painel, as metas ainda não comemoradas neste aparelho aparecem num aviso só");

  // ---------- tela de carregamento ----------
  console.log("\nTela de carregamento");
  const estado = () => d.ev(`(() => { const l = document.querySelector("#main > .loading"); return {boot:!!l, etapa:l ? l.querySelector(".boot-etapa").textContent : "", visivel:l ? getComputedStyle(l.querySelector(".boot-logo")).opacity : "", lento:!!(l && l.querySelector(".boot-lento")), barra:l ? getComputedStyle(l.querySelector(".boot-barra")).display : "", h1:(document.querySelector("#main h1") || {}).textContent || "", sobras:document.querySelectorAll("body > .loading").length}; })()`);
  const ir = async () => { await d.cmd("Page.navigate", {url:h.url}); };
  h.definirLoja({app:"balcao", versao:1, config:{loja:"Loja Teste", tema:{cor:"verde"}}, produtos:[], vendas:[], movimentos:[], devolucoes:[], despesas:[], backupEm:hoje()});
  await d.limpar(false);
  await d.ev(`localStorage.setItem("fake.delay", "1500"); true`);
  await ir(); await sleep(2600);
  let s = await estado();
  ok(!s.boot && /Entrar|Entre/i.test(await d.texto()), "sem sessão: aparece a tela de entrar");
  ok(s.sobras === 0, "a tela de carregamento saiu e foi removida");
  await d.ev(`document.getElementById("au-email").value = ${JSON.stringify(CONTA.email)}; document.getElementById("au-senha").value = "123456"; document.getElementById("f-entrar").requestSubmit(); true`);
  await sleep(250); s = await estado();
  ok(s.boot && s.etapa === "Buscando seus dados…", "depois de entrar: carregando com a etapa certa (" + s.etapa + ")");
  await sleep(650); s = await estado();
  ok(s.visivel === "1", "a entrada terminou, logo visível");
  await sleep(1600); s = await estado();
  ok(!s.boot && /Ana/.test(s.h1), "dados carregados: Painel aberto (" + s.h1 + ")");
  await sleep(500); s = await estado();
  ok(s.sobras === 0, "nenhuma cópia da tela de carregamento sobrou na página");
  ok((await d.ev(`localStorage.getItem("balcao.cor")`)) === "#16794A|#6FD19B", "cor da loja (verde) guardada para a próxima abertura");
  await d.ev(`localStorage.setItem("fake.delay", "2500"); true`);
  await ir(); await sleep(1500);
  const cor = await d.ev(`getComputedStyle(document.querySelector("#main .boot-logo")).backgroundColor`);
  ok(cor === "rgb(22, 121, 74)", "a próxima abertura já nasce na cor da loja: " + cor);
  ok(await d.ev(`getComputedStyle(document.querySelector("#main .boot-barra i")).backgroundColor`) === "rgb(22, 121, 74)", "a barrinha também");
  await sleep(4000);
  await d.ev(`localStorage.setItem("fake.delay", "6000"); true`);
  await ir(); await sleep(9000);
  s = await estado(); ok(s.boot && s.lento, "depois de 8 s aparece o aviso de demora");
  await sleep(4500);
  await d.cmd("Emulation.setEmulatedMedia", {features:[{name:"prefers-reduced-motion", value:"reduce"}]});
  await d.ev(`localStorage.setItem("fake.delay", "2500"); true`);
  await ir(); await sleep(400);
  s = await estado(); ok(s.boot && s.visivel === "1" && s.barra === "none", "reduzir movimento: aparece parada, sem barrinha " + JSON.stringify(s));
  await sleep(5500); s = await estado(); ok(!s.boot && /Ana/.test(s.h1) && s.sobras === 0, "reduzir movimento: abre o Painel (" + s.h1 + ")");
  await d.cmd("Emulation.setEmulatedMedia", {features:[]});
  await d.cmd("Network.setBlockedURLs", {urls:["*gsap*"]});
  await ir(); await sleep(1300);
  s = await estado(); ok(s.boot && s.visivel === "1", "sem GSAP: a tela aparece pelo CSS");
  await sleep(4500); s = await estado(); ok(!s.boot && /Ana/.test(s.h1) && s.sobras === 0, "sem GSAP: abre o Painel");
  await d.cmd("Network.setBlockedURLs", {urls:[]});
  await d.ev(`localStorage.removeItem("fake.delay"); true`);
} catch(e){
  ok(false, "o teste parou: " + (e && e.stack || e));
}
const cod = fim(h);
await h.fechar();
fs.rmSync(PASTA, {recursive:true, force:true});
process.exit(cod);
