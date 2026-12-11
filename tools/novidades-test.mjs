// Testes das Novidades: a bolinha no menu, o cartão do Painel, a tela e o "visto" guardado na conta (vale para todos os aparelhos).
// Uso: node tools/novidades-test.mjs
import {iniciar, ok, fim, sleep} from "./harness.mjs";

const VERSAO = "1.2";
// uma conta de antes das Novidades: a config não tem novidadesVistas
const SEED = (config = {}) => ({app:"balcao", versao:1, config:{loja:"Loja Antiga", ...config}, produtos:[], vendas:[], movimentos:[], despesas:[], devolucoes:[], backupEm:null});

const h = await iniciar();
const A = await h.aparelho("celular", {largura:390, altura:844, celular:true});
const B = await h.aparelho("computador", {largura:1440, altura:900});

const T = "(s => String(s || \"\").replace(/\\u00a0/g, \" \").replace(/\\s+/g, \" \").trim())";
const cartao = d => d.ev(`(() => { const c = document.querySelector(".nov-cartao"); return c ? ${T}(c.innerText) : ""; })()`);
const bolaTopo = d => d.ev(`(() => { const b = document.getElementById("btn-novidades"); return !!b && b.classList.contains("tem-novo") && getComputedStyle(b, "::after").content !== "none"; })()`);
const bolaMenu = d => d.ev(`(() => { const b = document.querySelector('#tabs-side [data-tab="novidades"]'); return !!b && b.classList.contains("tem-novo") && getComputedStyle(b.querySelector(".side-ic"), "::after").content !== "none"; })()`);
const cfg = () => ((h.loja() || {}).dados || {}).config || {};
async function noServidor(fn, ms = 8000){ const t0 = Date.now(); while (Date.now() - t0 < ms){ if (fn(cfg())) return true; await sleep(100); } return false; }
const semEstouro = d => d.ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`);
// botão visível e inteiro dentro da tela
const naTela = (d, sel) => d.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth && getComputedStyle(e).display !== "none"; })()`);

try {
  console.log("Conta nova");
  h.apagarLoja();
  await A.limpar();
  ok(await A.abrir(), "abriu sem dados no servidor");
  ok(await A.esperar(`!!document.querySelector('[data-act="onb-zero"]') || !!document.querySelector('[data-act="onb-ir"]')`), "mostra a primeira entrada");
  await A.act("onb-ir", {v:"dados"}); await sleep(200);
  await A.act("onb-zero");
  ok(await noServidor(c => c.novidadesVistas === VERSAO), `ao criar a conta, a versão atual já fica vista no servidor (${JSON.stringify({v:cfg().novidadesVistas, c:cfg().novidadesCartao})})`);
  ok(cfg().novidadesCartao === VERSAO, "e o cartão também");
  await sleep(300);
  ok((await cartao(A)) === "" && !(await bolaTopo(A)), "conta nova: sem cartão no Painel e sem bolinha no topo");
  ok(await naTela(A, "#btn-novidades"), "o ícone de Novidades aparece no topo do celular");
  await B.limpar(); ok(await B.abrir(), "o computador abre a mesma conta");
  ok(!(await bolaMenu(B)) && (await cartao(B)) === "", "conta nova: sem bolinha no menu lateral e sem cartão no computador");
  ok((await B.ev(`[...document.querySelectorAll("#tabs-side .side-item")].map(b => b.dataset.tab).join(",")`)) === "painel,vender,estoque,vendas,analise,sugestoes,financeiro,novidades,ajustes", "no computador, Novidades fica no pé do menu, logo acima de Ajustes");
  ok(await B.ev(`(() => { const n = document.querySelector('#tabs-side [data-tab="novidades"]'), a = document.querySelector('#tabs-side [data-tab="ajustes"]'); return n.classList.contains("fim") && Math.abs(a.getBoundingClientRect().top - n.getBoundingClientRect().bottom) < 12; })()`), "Novidades e Ajustes ficam juntos no fim do menu");

  console.log("\nConta de antes das Novidades");
  h.definirLoja(SEED({novidadesVistas:"1.1"}));
  await A.limpar(); await A.abrir();
  ok((await cartao(A)) === "O Balcão ganhou 4 novidades. Ver novidades Fechar", `quem viu a 1.1 vê o cartão com as 4 novidades da 1.2 (${await cartao(A)})`);
  ok(await bolaTopo(A), "e a bolinha no ícone do topo");
  ok((await A.ev(`document.getElementById("btn-novidades").getAttribute("aria-label")`)) === "Novidades (há novas)", "o leitor de tela ouve \"Novidades (há novas)\"");
  h.definirLoja(SEED({novidadesVistas:"1.0"}));
  await A.recarregar();
  ok((await cartao(A)).startsWith("O Balcão ganhou 10 novidades."), `quem só viu a 1.0 vê 10 novidades (${await cartao(A)})`);

  h.definirLoja(SEED());   // sem a chave: conta de antes das Novidades
  await A.limpar(); await A.abrir();
  await B.limpar(); await B.abrir();
  ok((await cartao(A)).startsWith("O Balcão ganhou 4 novidades.") && (await bolaTopo(A)), "sem a chave na config, conta como vista a 1.1: cartão com 4 e bolinha no celular");
  ok((await cartao(B)).startsWith("O Balcão ganhou 4 novidades.") && (await bolaMenu(B)), "e no computador, com a bolinha no item do menu lateral");
  ok(await B.ev(`document.querySelector('#tabs-side [data-tab="novidades"]').textContent.includes("(há novas)")`), "o item do menu diz \"(há novas)\" para o leitor de tela");

  console.log("\nFechar o cartão");
  await A.clicar('.nov-cartao [data-act="nov-fechar"]'); await sleep(200);
  ok((await cartao(A)) === "" && (await bolaTopo(A)), "Fechar some com o cartão; a bolinha continua");
  ok(await noServidor(c => c.novidadesCartao === VERSAO), "o cartão fechado fica guardado na conta");
  ok(!cfg().novidadesVistas, "fechar não marca as novidades como vistas");
  await A.recarregar();
  ok((await cartao(A)) === "" && (await bolaTopo(A)), "ao recarregar, o cartão não volta; a bolinha sim");
  await sleep(5200); await B.mostrar();
  ok(await B.esperar(`!document.querySelector(".nov-cartao")`, 8000), "no outro aparelho, o cartão some na sincronização");
  ok(await bolaMenu(B), "e a bolinha continua lá");

  console.log("\nAbrir Novidades");
  h.definirLoja(SEED());
  await A.limpar(); await A.abrir();
  await B.limpar(); await B.abrir();
  ok(!!(await cartao(A)) && !!(await cartao(B)) && (await bolaTopo(A)) && (await bolaMenu(B)), "conta antiga de novo: os dois aparelhos com cartão e bolinha");
  await A.clicar("#btn-novidades"); await sleep(300);
  ok(await A.ev(`location.hash === "#novidades" && document.getElementById("btn-novidades").getAttribute("aria-current") === "page"`), "o ícone do topo abre a tela e fica marcado");
  const tela = await A.ev(`({h1:document.querySelector("#main h1").textContent, versoes:[...document.querySelectorAll(".nov-versao h2")].map(e => ${T}(e.textContent)),
    detalhes:[...document.querySelectorAll(".nov-versao")].map(d => d.tagName + (d.open ? ":aberta" : ":fechada")),
    resumos:[...document.querySelectorAll(".nov-versao > summary .nov-resumo")].map(e => ${T}(e.textContent)),
    tipos:[...document.querySelectorAll(".nov-tipo")].map(e => e.textContent), nova:[...document.querySelectorAll(".nov-versao")].filter(s => s.querySelector(".nov-nova")).map(s => s.querySelector("h2").id),
    acao:[...document.querySelectorAll(".nov-acao .btn")].map(b => b.textContent + ">" + b.dataset.tab + "/" + (b.dataset.sec || "")),
    rodape:${T}((document.querySelector("#main .aj-versao") || {}).textContent),
    primeiro:(() => { const c = document.querySelector(".nov-item .nov-corpo"); return {titulo:c.querySelector("h3.nov-titulo").textContent, peso:getComputedStyle(c.querySelector("h3")).fontWeight,
      pars:c.querySelectorAll(":scope > p:not(.nov-onde)").length, onde:${T}(c.querySelector(".nov-onde").textContent), ondeTam:parseFloat(getComputedStyle(c.querySelector(".nov-onde")).fontSize), parTam:parseFloat(getComputedStyle(c.querySelector("p")).fontSize)}; })(),
    semOnde:[...document.querySelectorAll(".nov-item")].filter(li => !li.querySelector(".nov-onde")).length,
    itens:document.querySelectorAll(".nov-item").length})`);
  ok(tela.h1 === "Novidades" && tela.versoes.join(" | ") === "Versão 1.2 · 11 de dezembro de 2026 | Versão 1.1 · 11 de dezembro de 2026 | Versão 1.0 · 9 de dezembro de 2026", `as três versões, com a data no título (${tela.versoes.join(" | ")})`);
  ok(tela.detalhes.join(",") === "DETAILS:aberta,DETAILS:fechada,DETAILS:fechada", `a versão ainda não vista vem aberta; as já vistas, recolhidas (${tela.detalhes.join(",")})`);
  ok(tela.resumos.length === 3 && tela.resumos[0].startsWith("Essa versão é sobre ganhar mais em cada venda.") && tela.resumos[2] === "O começo do Balcão na nuvem.", "cada versão mostra o resumo no cabeçalho, também recolhida");
  ok(tela.itens === 13 && tela.tipos.filter(t => t === "Novo").length === 9 && tela.tipos.filter(t => t === "Melhorou").length === 1 && tela.tipos.length === 10, `13 itens; as etiquetas Novo e Melhorou (${tela.tipos.join(",")}); a 1.0 sem etiqueta`);
  ok(tela.primeiro.titulo === "Sugestões: o que vale recomprar" && Number(tela.primeiro.peso) >= 700 && tela.primeiro.pars === 2, `título em negrito e o texto em parágrafos, com a observação no fim (${JSON.stringify(tela.primeiro)})`);
  ok(tela.primeiro.onde === "Onde fica: no menu, em Sugestões (no celular, no ícone de lâmpada lá em cima)." && tela.primeiro.ondeTam < tela.primeiro.parTam, "\"Onde fica:\" numa linha menor");
  ok(tela.semOnde === 6, `os itens sem "onde" não têm a linha (${tela.semOnde})`);
  ok(tela.acao.join("|") === "Abrir Sugestões>sugestoes/recomprar|Abrir calculadora>sugestoes/calculadora", `botões Abrir Sugestões e Abrir calculadora (${tela.acao.join("|")})`);
  ok(tela.rodape === "Balcão 1.2", "rodapé \"Balcão 1.2\"");
  const txt = await A.ev(`document.querySelector(".nov").textContent`);
  ok(!txt.includes("desliga em Ajustes") && !txt.includes("Agora não") && txt.includes("\"Lembrar depois\" adia o lembrete por 3 dias") && txt.includes("no lugar de \"Salvo\", aparece \"Sem conexão\"") && txt.includes("Se você escolher um produto que já vendeu"), "o texto só promete o que existe (Lembrar depois, Sem conexão, escolher o produto na calculadora)");
  ok(await noServidor(c => c.novidadesVistas === VERSAO && c.novidadesCartao === VERSAO), "abrir a tela marca a versão atual como vista na conta");
  ok(!(await bolaTopo(A)), "a bolinha some");
  ok(JSON.stringify(await A.ev(`[...document.querySelectorAll(".nov-versao")].filter(s => s.querySelector(".nov-nova")).map(s => s.querySelector("h2").id)`)) === JSON.stringify(["nov-v-1-2"]) && tela.nova.join() === "nov-v-1-2" && await A.ev(`document.querySelector(".nov-versao").open`), "depois de marcar, a 1.2 continua aberta e com a marca \"nova\" enquanto a tela está aberta");
  ok(await semEstouro(A), "a tela cabe em 390 px");
  // uma versão recolhida que a pessoa abre continua aberta quando a tela é redesenhada
  await A.clicar('.nov-versao[data-v="1.1"] > summary'); await sleep(150);
  await A.act("periodo", {v:"7d"}); await sleep(200);   // qualquer render()
  ok(await A.ev(`document.querySelector('.nov-versao[data-v="1.1"]').open && !document.querySelector('.nov-versao[data-v="1.0"]').open`), "a versão aberta pela pessoa continua aberta depois de redesenhar a tela");
  ok(await A.ev(`document.querySelector(".nov-acao .btn").getBoundingClientRect().height >= 44`), "no celular, o botão do item tem 44 px de altura");
  await A.clicar('.nov-acao [data-sec="calculadora"]'); await sleep(300);
  ok(await A.ev(`location.hash === "#sugestoes" && !!document.getElementById("cp-custo")`), "Abrir calculadora leva direto à Calculadora de preço");
  await A.aba("novidades"); await sleep(300);
  ok(await A.ev(`[...document.querySelectorAll(".nov-versao")].every(d => !d.open) && !document.querySelector(".nov-nova")`), "voltando à tela depois de vista, as três versões vêm recolhidas");
  await A.clicar('.nov-versao[data-v="1.2"] > summary'); await sleep(150);
  await A.clicar('.nov-acao [data-sec="recomprar"]'); await sleep(300);
  ok(await A.ev(`location.hash === "#sugestoes"`) && (await A.texto()).includes("O que recomprar"), "Abrir Sugestões leva à tela Sugestões");
  await A.aba("painel"); await sleep(300);
  ok((await cartao(A)) === "", "de volta ao Painel, sem cartão");

  await sleep(5200); await B.mostrar();
  ok(await B.esperar(`!document.querySelector(".nov-cartao") && !document.querySelector('#tabs-side [data-tab="novidades"].tem-novo')`, 8000), "no outro aparelho, o cartão e a bolinha somem na sincronização");

  console.log("\nAjustes não apaga o visto");
  h.definirLoja(SEED());
  await B.limpar(); await B.abrir();
  await B.aba("ajustes"); await sleep(300);
  await B.valor("#aj-loja", "Loja Antiga 2"); await sleep(100);
  await B.aba("novidades"); await sleep(300);
  ok(!(await bolaMenu(B)), "abrir Novidades com o rascunho de Ajustes aberto tira a bolinha");
  await B.aba("ajustes"); await sleep(300);
  await B.valor("#aj-loja", "Loja Nova"); await sleep(100);
  ok(await noServidor(c => c.loja === "Loja Nova", 10000), "o nome novo da loja chega ao servidor");
  ok(cfg().novidadesVistas === VERSAO && cfg().novidadesCartao === VERSAO, `e o visto continua lá (${cfg().novidadesVistas}/${cfg().novidadesCartao})`);
  const rod = await B.ev(`${T}((document.querySelector("#main .aj-versao") || {}).textContent)`);
  ok(rod === "Balcão 1.2 · Novidades", `rodapé de Ajustes: "${rod}"`);
  await B.clicar('#main .aj-versao [data-tab="novidades"]'); await sleep(300);
  ok(await B.ev(`location.hash === "#novidades" && document.querySelectorAll(".nov-versao").length === 3`), "o link do rodapé abre Novidades");

  console.log("\nEndereço e largura");
  h.definirLoja(SEED());
  await A.limpar(); await A.abrir("#novidades");
  ok(await A.ev(`document.querySelector("#main h1").textContent === "Novidades" && document.querySelectorAll(".nov-versao").length === 3`), "#novidades abre a tela direto");
  ok(await noServidor(c => c.novidadesVistas === VERSAO), "e marca como vista, também entrando pelo endereço");
  ok(!(await bolaTopo(A)), "sem bolinha depois de abrir");
  for (const w of [320, 390]){
    h.definirLoja(SEED());
    await A.tamanho(w, 700, true); await A.limpar(); await A.abrir();
    ok(await semEstouro(A), `${w} px: o Painel com o cartão não passa da tela`);
    ok((await naTela(A, "#btn-novidades")) && (await naTela(A, "#btn-sugestoes")) && (await naTela(A, "#btn-ajustes")), `${w} px: os três ícones do topo aparecem inteiros`);
    ok(await A.ev(`(() => { const r = [...document.querySelectorAll(".top-end .icon-btn")].map(e => e.getBoundingClientRect()); return r.every((a, i) => i === 0 || a.left >= r[i-1].right); })()`), `${w} px: os ícones não se sobrepõem`);
    await A.clicar("#btn-novidades"); await sleep(300);
    ok(await semEstouro(A), `${w} px: a tela Novidades não passa da tela`);
  }
} catch(e){
  ok(false, "erro no teste: " + (e && e.stack || e));
} finally {
  const code = fim(h);
  await h.fechar();
  process.exit(code);
}
