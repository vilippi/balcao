// Fotos das telas principais em claro e escuro, no computador (1440) e no celular (390), com o Supabase falso.
// Também fotografa a tela de carregamento, o aviso de sem internet e a janela de um item que mudou em outro aparelho.
// Uso: node tools/shots.mjs [pasta]   (sem pasta, cria uma na pasta temporária e mostra onde)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {iniciar, ok, fim, sleep, hoje} from "./harness.mjs";

const OUT = process.argv[2] ? path.resolve(process.argv[2]) : fs.mkdtempSync(path.join(os.tmpdir(), "balcao-fotos-"));
fs.mkdirSync(OUT, {recursive:true});
const dia = n => { const d = new Date(Date.now() - n*864e5); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const produto = (id, nome, estoque, custo, preco, cat) => ({id, nome, sku:"", categoria:cat, origem:"AliExpress", custo, preco, estoque, qtdComprada:estoque + 2,
  etapa:"anunciado", compra:dia(30), entrada:dia(25), prazoDev:"", anuncios:["ml"], anunciadoEm:dia(25), pagamento:{forma:"pix"}, criadoEm:1});
const venda = (id, n, p, qtd, canal) => { const total = p.preco * qtd, custo = p.custo * qtd, taxas = canal === "ml" ? Math.round(total * 12) / 100 : 0;
  return {id, data:dia(n), ts:Date.now() - n*864e5, canal, canalNome: canal === "ml" ? "Mercado Livre" : "Direto", cliente:"", itens:[{pid:p.id, nome:p.nome, qtd, preco:p.preco, custo:p.custo}],
    subtotal:total, desconto:0, total, custo, taxas, outros:0, lucro:Math.round((total - custo - taxas)*100)/100}; };
const ps = [produto("x", "Fone Bluetooth preto", 6, 45, 119.9, "Eletrônicos"), produto("y", "Mochila notebook 15\"", 3, 60, 149.9, "Acessórios"),
  produto("z", "Boné aba curva", 9, 12, 49.9, "Moda"), produto("w", "Garrafa térmica 1 L", 2, 30, 89.9, "Casa")];
const SEED = {app:"balcao", versao:1, config:{loja:"Loja da Ana", canais:[{id:"ml", nome:"Mercado Livre", pct:12, fixa:0, fixaAte:0}, {id:"direto", nome:"Direto", pct:0, fixa:0, fixaAte:0}]},
  produtos:ps, vendas:[venda("v1", 1, ps[0], 1, "ml"), venda("v2", 2, ps[2], 2, "direto"), venda("v3", 4, ps[1], 1, "ml"), venda("v4", 6, ps[3], 1, "direto"), venda("v5", 9, ps[0], 2, "ml")],
  movimentos:[], devolucoes:[], despesas:[{id:"d1", nome:"Caixas 20x15", valor:42.5, data:dia(3), tipo:"outra", qtd:50, unidade:"caixas", ts:1}], backupEm:hoje()};

const h = await iniciar();
const d = await h.aparelho("fotos");
const fotos = [];
const foto = async nome => { const f = path.join(OUT, nome + ".png"); await d.foto(f); fotos.push(f); };
try {
  h.definirLoja(SEED);
  await d.limpar();
  for (const [larg, alt, cel] of [[1440, 900, false], [390, 844, true]]){
    await d.tamanho(larg, alt, cel);
    for (const tema of ["claro", "escuro"]){
      await d.cmd("Emulation.setEmulatedMedia", {features:[{name:"prefers-color-scheme", value: tema === "escuro" ? "dark" : "light"}]});
      ok(await d.abrir(), `abriu em ${larg} ${tema}`);
      for (const aba of ["painel", "vender", "estoque", "vendas", "ajustes"]){
        await d.aba(aba); await sleep(900);
        await d.ev(`window.scrollTo(0, 0); true`);
        await foto(`${larg}-${tema}-${aba}`);
      }
    }
  }
  // tela de carregamento (celular, claro)
  await d.cmd("Emulation.setEmulatedMedia", {features:[{name:"prefers-color-scheme", value:"light"}]});
  await d.ev(`localStorage.setItem("fake.delay", "2500"); true`);
  await d.cmd("Page.navigate", {url:h.url}); await sleep(1300);
  await foto("390-claro-carregando");
  await d.ev(`localStorage.removeItem("fake.delay"); true`);
  await d.pronto(); await sleep(300);
  // sem internet: abre com o que ficou guardado no aparelho
  await d.ev(`localStorage.setItem("fake.rede", "fora"); true`);
  await d.recarregar(); await sleep(400);
  ok((await d.texto()).includes("Sem internet."), "aviso de sem internet na tela");
  await foto("390-claro-sem-internet");
  await d.rede(true); await sleep(1500);
  // janela aberta enquanto o item muda em outro aparelho
  await d.act("editar", {id:"x"}); await d.esperar(`!!document.getElementById("f-item")`);
  const dados = h.loja().dados; dados.produtos.find(p => p.id === "x").estoque = 5; h.definirLoja(dados);
  await sleep(5500); await d.esconder(); await d.mostrar();
  ok(await d.esperar(`!!document.querySelector("#f-item .janela-aviso")`, 6000), "aviso na janela do item");
  await d.ev(`document.querySelector(".overlay").scrollTop = 700; true`); await sleep(400);
  await foto("390-claro-janela-mudou");
  await d.act("close");
  await d.tamanho(1440, 900, false);
  await d.cmd("Emulation.setEmulatedMedia", {features:[{name:"prefers-color-scheme", value:"dark"}]}); await sleep(300);
  await d.act("editar", {id:"x"}); await d.esperar(`!!document.getElementById("f-item")`);
  const dados2 = h.loja().dados; dados2.produtos.find(p => p.id === "x").estoque = 4; h.definirLoja(dados2);
  await sleep(5500); await d.esconder(); await d.mostrar();
  ok(await d.esperar(`(document.getElementById("p-qtd") || {}).value === "4"`, 6000), "janela do item atualizada no computador");
  await sleep(400);
  await foto("1440-escuro-janela-mudou");
} catch(e){
  ok(false, "parou: " + (e && e.stack || e));
}
console.log(`\n${fotos.length} fotos em ${OUT}`);
const cod = fim(h);
await h.fechar();
process.exit(cod);
