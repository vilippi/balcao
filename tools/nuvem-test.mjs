// Sincronização entre aparelhos (modo nuvem), com um Supabase falso local.
// Dois contextos de navegador isolados fazem o papel do celular (A) e do computador (B), logados na mesma loja.
// Uso: node tools/nuvem-test.mjs            (uns 2 minutos: o cenário 4 espera a consulta de 60 s)
//      PGLITE=<pasta com @electric-sql/pglite instalado> para rodar também o cenário 11 num Postgres de verdade
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {iniciar, ok, fim, sleep, hoje, RAIZ, CONTA} from "./harness.mjs";

const dia = n => { const d = new Date(Date.now() - n*864e5); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const produto = (id, nome, estoque, preco) => ({id, nome, sku:"", categoria:"", origem:"", custo:10, preco, estoque, qtdComprada:estoque,
  etapa:"anunciado", compra:dia(30), entrada:dia(28), prazoDev:"", anuncios:[], anunciadoEm:dia(28), pagamento:{forma:"pix"}, criadoEm:1});
const SEED = () => ({app:"balcao", versao:1, salvoEm:new Date().toISOString(),
  config:{loja:"Loja Teste", canais:[{id:"direto", nome:"Direto", pct:0, fixa:0, fixaAte:0}, {id:"ml", nome:"Mercado Livre", pct:12, fixa:0, fixaAte:0}],
    cartoes:[], prazoDev:7, metas:{ligado:false, hist:[]}, tema:{cor:"azul", hex:"", modo:"auto"}, importacoes:[]},
  produtos:[produto("x", "Caneca X", 5, 30), produto("y", "Mochila Y", 3, 120), produto("z", "Boné Z", 4, 50)],
  vendas:[], movimentos:[], devolucoes:[],
  despesas:[{id:"d1", nome:"Caixas 20x15", valor:10, data:dia(2), obs:"", tipo:"outra", qtd:"", unidade:"", pagamento:{forma:"pix"}, ts:1}],
  backupEm:hoje()});

const h = await iniciar();
const A = await h.aparelho("A celular", {largura:390, altura:844, celular:true});
const B = await h.aparelho("B computador", {largura:1440, altura:900});
const P = (d, id) => d.produtos.find(p => p.id === id);
const D = (d, id) => d.despesas.find(x => x.id === id);
async function servidor(f, ms = 12000){ const t0 = Date.now(); while (Date.now() - t0 < ms){ const l = h.loja(); try { if (l && f(l.dados, l)) return true; } catch(e){} await sleep(100); } return false; }
const noCache = (d, expr, ms) => d.esperar(`(() => { const c = JSON.parse(localStorage.getItem("balcao.nuvem.${CONTA.id}") || "null"); return !!c && (${expr}); })()`, ms);
async function preparar(dados){
  await A.limpar(); await B.limpar(); await sleep(400);
  h.definirLoja(dados);
  ok(await A.abrir() && await B.abrir(), "A e B abriram a loja");
  await sleep(300);
}
async function vender(d, ids){
  const n0 = ((await d.cache()) || {vendas:[]}).vendas.length;
  await d.aba("vender");
  for (const id of ids) await d.act("add-item", {id});
  await d.act("registrar");
  return noCache(d, `c.vendas.length > ${n0}`, 4000);
}
async function editarItem(d, id, campos){
  await d.act("editar", {id}); await d.esperar(`!!document.getElementById("f-item")`);
  for (const [sel, v] of Object.entries(campos)) await d.valor(sel, v);
  await d.enviar("f-item");
  return d.esperar(`!document.getElementById("f-item")`, 4000);
}
async function editarDespesa(d, id, campos){
  await d.act("editar-desp", {id}); await d.esperar(`!!document.getElementById("f-desp")`);
  for (const [sel, v] of Object.entries(campos)) await d.valor(sel, v);
  await d.enviar("f-desp");
  return d.esperar(`!document.getElementById("f-desp")`, 4000);
}
const semBannerConflito = async d => !(await d.ev(`document.body.innerText.includes("alterados em outro aparelho")`));

const CENARIOS = {
  1: async () => {
    console.log("\n1. Os dois vendem o mesmo item; B também muda um preço. B dá conflito e junta sozinho");
    await preparar(SEED());
    let v0 = h.loja().versao;
    ok(await vender(A, ["x"]), "A vendeu X");
    ok(await servidor((d, l) => l.versao === v0 + 1 && P(d, "x").estoque === 4), "A salvou: X com 4");
    ok(await vender(B, ["x"]), "B (parado, sem saber da venda de A) vendeu X");
    ok(await editarItem(B, "y", {"#p-preco":"150,00"}), "B mudou o preço de Y");
    ok(await servidor(d => d.vendas.length === 2 && P(d, "y").preco === 150 && P(d, "x").estoque === 3), "no servidor: X com 3, as duas vendas e o preço novo de Y");
    let l = h.loja().dados;
    ok(P(l, "x").estoque === 3 && P(l, "y").estoque === 3 && P(l, "z").estoque === 4, `estoques X=${P(l, "x").estoque} Y=${P(l, "y").estoque} Z=${P(l, "z").estoque}`);
    ok(!l.movimentos.some(m => m.tipo === "ajuste"), "nenhum ajuste de estoque falso");
    ok(await semBannerConflito(B) && await semBannerConflito(A), "nenhum aviso de conflito");
    ok((await B.toasts()).some(t => t.includes("Chegaram mudanças do outro aparelho")), "B avisou que chegaram mudanças");
  },
  2: async () => {
    console.log("\n2. B com o carrinho pela metade volta para a aba: mostra a venda nova de A sem recarregar");
    await preparar(SEED());
    await B.aba("vender"); await B.act("add-item", {id:"z"});
    ok(await B.esperar(`!!document.getElementById("vi-qtd-0")`), "B tem um item no carrinho");
    await B.ev(`window.__marca = 1; true`);
    await B.esconder();
    ok(await vender(A, ["x"]), "A vendeu X");
    ok(await servidor(d => d.vendas.length === 1), "a venda de A chegou ao servidor");
    await sleep(3000);
    await B.mostrar();
    ok(await noCache(B, `c.vendas.length === 1 && c.produtos.find(p => p.id === "x").estoque === 4`, 6000), "B recebeu a venda nova (visibilitychange e focus)");
    ok(await B.ev(`window.__marca === 1`), "sem recarregar a página");
    ok(await B.ev(`!!document.getElementById("vi-qtd-0")`), "o carrinho continua");
    await B.aba("vendas"); await sleep(200);
    ok(await B.ev(`document.querySelectorAll('[data-act="toggle-sale"]').length`) === 1, "a venda de A aparece em Vendas");
    await B.aba("vender"); await sleep(200);
    ok(await B.ev(`!!document.getElementById("vi-qtd-0")`), "de volta em Vender, o carrinho continua lá");
    ok(h.loja().dados.vendas.length === 1, "o carrinho de B não foi salvo como venda");
  },
  3: async () => {
    console.log("\n3. Despesa apagada num aparelho e editada no outro: fica a editada");
    await preparar(SEED());
    await A.act("del-desp", {id:"d1"}); await A.act("del-desp", {id:"d1"});
    ok(await servidor(d => !D(d, "d1")), "A apagou a despesa");
    ok(await editarDespesa(B, "d1", {"#dp-valor":"12,50"}), "B (sem saber) editou a mesma despesa");
    ok(await servidor(d => D(d, "d1") && D(d, "d1").valor === 12.5 && D(d, "d1").nome === "Caixas 20x15"), "no servidor fica a editada");
    ok(await semBannerConflito(B), "sem aviso de conflito");
    console.log("   (ao contrário: editada primeiro, apagada depois)");
    await preparar(SEED());
    ok(await editarDespesa(B, "d1", {"#dp-valor":"13,00"}), "B editou a despesa");
    ok(await servidor(d => D(d, "d1").valor === 13), "a edição chegou ao servidor");
    await A.act("del-desp", {id:"d1"}); await A.act("del-desp", {id:"d1"});
    await sleep(2500);
    ok(await servidor(d => D(d, "d1") && D(d, "d1").valor === 13), "A (sem saber) apagou, mas fica a editada");
    ok(await noCache(A, `c.desps.some(x => x.id === "d1" && x.valor === 13)`, 4000), "A recebeu a despesa de volta");
  },
  4: async () => {
    console.log("\n4. B parado com a aba visível: a consulta de cada minuto traz a mudança de A (espera até 65 s)");
    await preparar(SEED());
    ok(await editarItem(A, "z", {"#p-preco":"77,00"}), "A mudou o preço de Z");
    ok(await servidor(d => P(d, "z").preco === 77), "a mudança chegou ao servidor");
    const t4 = Date.now();
    ok(await noCache(B, `c.produtos.find(p => p.id === "z").preco === 77`, 66000), "B trouxe a mudança sozinho");
    console.log(`   (chegou em ${Math.round((Date.now() - t4)/1000)} s)`);
    await B.aba("estoque"); await sleep(300);
    ok((await B.texto()).includes("77,00"), "o Estoque de B mostra o preço novo");
  },
  5: async () => {
    console.log("\n5. Sem mudança nos dois: só a consulta leve, nenhum envio a mais");
    if (SO.length && !SO.includes(4)) await preparar(SEED());
    await sleep(5500);
    h.zerarContagem();
    await A.esconder(); await A.mostrar(); await B.esconder(); await B.mostrar();
    await sleep(2000);
    ok(h.cont.versao >= 2 && h.cont.tudo === 0 && h.cont.update === 0 && h.cont.insert === 0, "consultas: " + JSON.stringify(h.cont));
  },
  6: async () => {
    console.log("\n6. B vende sem internet e recarrega antes de enviar");
    await preparar(SEED());
    await B.rede(false);
    ok(await vender(B, ["x"]), "B vendeu X sem internet");
    await B.recarregar();
    ok(await B.esperar(`document.body.innerText.includes("Sem internet. O que você fizer é enviado quando a conexão voltar.")`), "B reabriu com o que estava guardado e o aviso de sem internet");
    ok(await noCache(B, `c.vendas.length === 1`), "a venda continua no aparelho");
    ok(h.loja().dados.vendas.length === 0, "e ainda não está no servidor");
    await B.rede(true);
    ok(await servidor(d => d.vendas.length === 1 && P(d, "x").estoque === 4), "a internet voltou: a venda chegou ao servidor");
    ok(await B.esperar(`!document.body.innerText.includes("Sem internet.")`), "o aviso de sem internet saiu");
    console.log("   (recarregando com a internet já de volta)");
    await B.rede(false);
    ok(await vender(B, ["y"]), "B vendeu Y sem internet");
    await B.ev(`localStorage.removeItem("fake.rede"); true`);
    await B.recarregar();
    ok(await servidor(d => d.vendas.length === 2 && P(d, "y").estoque === 2 && P(d, "x").estoque === 4), "ao reabrir, a venda de Y chegou ao servidor");
    ok(await noCache(B, `c.vendas.length === 2`), "e continua no aparelho");
  },
  7: async () => {
    console.log("\n7. B esconde a aba logo depois de vender: o envio sai na hora");
    await preparar(SEED());
    h.zerarContagem();
    await B.aba("vender"); await B.act("add-item", {id:"x"}); await B.act("registrar");
    const t7 = Date.now(); await B.esconder();
    ok(await servidor(d => d.vendas.length === 1, 3000), "a venda chegou ao servidor");
    const dt7 = h.escritas.length ? h.escritas[0].t - t7 : NaN;
    ok(dt7 < 700, `enviada ${dt7} ms depois de esconder a aba (sem esperar a pausa de 1,2 s)`);
    await B.mostrar();
  },
  8: async () => {
    console.log("\n8. B com a edição do item aberta enquanto A vende o mesmo item");
    await preparar(SEED());
    await B.act("editar", {id:"x"}); await B.esperar(`!!document.getElementById("f-item")`);
    ok(await B.ev(`document.getElementById("p-qtd").value`) === "5", "a janela de B mostra X com 5");
    ok(await vender(A, ["x"]), "A vendeu X");
    ok(await servidor(d => P(d, "x").estoque === 4), "no servidor X tem 4");
    await sleep(5500);  // a aba consulta no máximo a cada 5 s
    await B.esconder(); await B.mostrar();
    ok(await B.esperar(`(document.querySelector("#f-item .janela-aviso") || {}).textContent === "Este item mudou em outro aparelho. Os campos que você não mexeu foram atualizados."`, 6000), "a janela avisa que o item mudou em outro aparelho");
    ok(await B.ev(`document.getElementById("p-qtd").value`) === "4", "a quantidade (não mexida) foi atualizada para 4");
    await B.valor("#p-preco", "35,00"); await B.enviar("f-item");
    ok(await B.esperar(`!document.getElementById("f-item")`, 4000), "B salvou mudando só o preço");
    ok(await servidor(d => P(d, "x").preco === 35), "o preço novo chegou ao servidor");
    const l = h.loja().dados;
    ok(P(l, "x").estoque === 4, "X continua com 4 (" + P(l, "x").estoque + ")");
    ok(!l.movimentos.some(m => m.pid === "x" && m.tipo === "ajuste"), "sem ajuste de estoque falso");
    console.log("   (o campo que a pessoa mexeu vale o dela; a quantidade mexida soma a diferença)");
    await preparar(SEED());
    await B.act("editar", {id:"y"}); await B.esperar(`!!document.getElementById("f-item")`);
    await B.valor("#p-nome", "Mochila Y grande"); await B.valor("#p-qtd", "4");
    ok(await vender(A, ["y"]), "A vendeu Y");
    ok(await editarItem(A, "y", {"#p-nome":"Mochila Y azul", "#p-sku":"MOC-1"}), "A mudou o nome e o SKU de Y");
    ok(await servidor(d => P(d, "y").estoque === 2 && P(d, "y").sku === "MOC-1"), "no servidor Y tem 2 e SKU MOC-1");
    await sleep(5500);  // a aba consulta no máximo a cada 5 s
    await B.esconder(); await B.mostrar();
    ok(await B.esperar(`!!document.querySelector("#f-item .janela-aviso")`, 6000), "a janela de B avisa");
    ok(await B.ev(`document.getElementById("p-nome").value`) === "Mochila Y grande" && await B.ev(`document.getElementById("p-sku").value`) === "MOC-1", "o nome digitado em B ficou; o SKU (não mexido) veio de A");
    await B.enviar("f-item");
    ok(await servidor(d => P(d, "y").nome === "Mochila Y grande" && P(d, "y").sku === "MOC-1" && P(d, "y").estoque === 3), "no servidor: nome de B, SKU de A, estoque 2 + 1 (B mudou 3 para 4) = 3");
    ok(h.loja().dados.movimentos.filter(m => m.pid === "y" && m.tipo === "ajuste").map(m => m.qtd).join() === "1", "um ajuste de +1");
    console.log("   (janela de venda)");
    await preparar(SEED());
    ok(await vender(A, ["x"]), "A vendeu X");
    ok(await servidor(d => d.vendas.length === 1), "a venda está no servidor");
    await sleep(5500); await B.esconder(); await B.mostrar();
    ok(await noCache(B, `c.vendas.length === 1`), "B recebeu a venda");
    const vid = h.loja().dados.vendas[0].id;
    await B.act("editar-venda", {id:vid}); await B.esperar(`!!document.getElementById("f-editv")`);
    await A.act("editar-venda", {id:vid}); await A.esperar(`!!document.getElementById("f-editv")`);
    await A.valor("#ev-cliente", "Joana"); await A.enviar("f-editv");
    ok(await servidor(d => d.vendas[0].cliente === "Joana"), "A pôs o nome do cliente na venda");
    await sleep(5500); await B.esconder(); await B.mostrar();
    ok(await B.esperar(`(document.querySelector("#f-editv .janela-aviso") || {}).textContent === "Esta venda mudou em outro aparelho. Os campos que você não mexeu foram atualizados."`, 6000), "a janela de venda de B avisa");
    ok(await B.ev(`document.getElementById("ev-cliente").value`) === "Joana", "o cliente (não mexido) foi atualizado");
    await B.valor("#ev-desc", "5,00"); await B.enviar("f-editv");
    ok(await servidor(d => d.vendas[0].desconto === 5), "B deu um desconto");
    let v = h.loja().dados.vendas[0];
    ok(v.cliente === "Joana" && v.total === 25 && v.lucro === 15 && P(h.loja().dados, "x").estoque === 4, `a venda tem o cliente de A e o desconto de B, com a conta certa (total ${v.total}, lucro ${v.lucro})`);
    console.log("   (janela de despesa)");
    await B.act("editar-desp", {id:"d1"}); await B.esperar(`!!document.getElementById("f-desp")`);
    ok(await editarDespesa(A, "d1", {"#dp-valor":"20,00"}), "A mudou o valor da despesa");
    ok(await servidor(d => D(d, "d1").valor === 20), "no servidor a despesa vale 20");
    await sleep(5500); await B.esconder(); await B.mostrar();
    ok(await B.esperar(`(document.querySelector("#f-desp .janela-aviso") || {}).textContent === "Esta despesa mudou em outro aparelho. Os campos que você não mexeu foram atualizados."`, 6000), "a janela de despesa de B avisa");
    ok(await B.ev(`document.getElementById("dp-valor").value`) === "20,00", "o valor (não mexido) foi atualizado");
    await B.valor("#dp-obs", "loja do centro"); await B.enviar("f-desp");
    ok(await servidor(d => D(d, "d1").obs === "loja do centro" && D(d, "d1").valor === 20), "no servidor: valor de A, observação de B");
  },
  9: async () => {
    console.log("\n9. B sem internet vende 2 itens; A vende e edita no meio tempo; a internet volta");
    await preparar(SEED());
    await B.rede(false);
    ok(await vender(B, ["x"]) && await vender(B, ["y"]), "B vendeu X e Y sem internet");
    ok(await vender(A, ["z"]), "A vendeu Z");
    ok(await editarDespesa(A, "d1", {"#dp-valor":"20,00"}), "A mudou o valor da despesa");
    ok(await servidor(d => d.vendas.length === 1 && D(d, "d1").valor === 20), "as mudanças de A estão no servidor");
    await B.rede(true);
    ok(await servidor(d => d.vendas.length === 3 && P(d, "x").estoque === 4 && P(d, "y").estoque === 2 && P(d, "z").estoque === 3 && D(d, "d1").valor === 20), "juntou tudo: 3 vendas, X 4, Y 2, Z 3, despesa de A");
    ok(await noCache(B, `c.vendas.length === 3 && c.desps.find(x => x.id === "d1").valor === 20`), "B ficou com tudo");
    await sleep(2500); await A.esconder(); await A.mostrar();
    ok(await noCache(A, `c.vendas.length === 3`), "A também");
  },
  10: async () => {
    console.log("\n10. O último item de X vendido nos dois aparelhos");
    const s10 = SEED(); s10.produtos[0].estoque = 1; await preparar(s10);
    ok(await vender(A, ["x"]), "A vendeu o último X");
    ok(await servidor(d => P(d, "x").estoque === 0), "no servidor X tem 0");
    ok(await vender(B, ["x"]), "B (sem saber) também vendeu o último X");
    ok(await servidor(d => d.vendas.length === 2 && P(d, "x").estoque === -1), "no servidor: as duas vendas e estoque −1");
    ok(await B.esperar(`[...document.querySelectorAll("#toasts .toast")].some(t => t.textContent === "Caneca X foi vendido nos dois aparelhos e ficou com estoque −1. Confira em Estoque.")`, 6000), "B mostra o aviso do estoque negativo");
  },
  11: async () => {
    console.log("\n11. Histórico no banco (supabase.sql)");
    await testeHistorico();
  }
};
const SO = (process.env.CENARIOS || "").split(",").map(Number).filter(Boolean);
try {
  for (const [n, f] of Object.entries(CENARIOS)) if (!SO.length || SO.includes(Number(n))) await f();
} catch(e){
  ok(false, "o teste parou: " + (e && e.stack || e));
}
const cod = fim(h);
await h.fechar();
process.exit(cod);

// ---------- 11: o histórico num Postgres de verdade (PGlite, que roda dentro do Node) ----------
async function carregarPGlite(){
  try { return await import("@electric-sql/pglite"); } catch(e){}
  const dir = process.env.PGLITE;
  if (!dir) return null;
  for (const c of [path.join(dir, "node_modules/@electric-sql/pglite/dist/index.js"), path.join(dir, "dist/index.js")])
    if (fs.existsSync(c)) return import(pathToFileURL(c).href);
  return null;
}
async function testeHistorico(){
  const pg = await carregarPGlite();
  if (!pg){ console.log("   PULADO: sem Postgres de teste. Instale o PGlite numa pasta (npm i @electric-sql/pglite) e rode com PGLITE=<pasta>."); return; }
  const db = new pg.PGlite();
  // o mínimo do Supabase que o supabase.sql usa: auth.users, auth.uid() e o papel authenticated
  await db.exec(`
    create schema if not exists auth;
    create table if not exists auth.users (id uuid primary key, email text);
    create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    do $$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if; end $$;
    grant usage on schema auth to authenticated; grant usage on schema public to authenticated; grant execute on function auth.uid() to authenticated;`);
  const sql = fs.readFileSync(path.join(RAIZ, "supabase.sql"), "utf8");
  await db.exec(sql); await db.exec(sql);
  ok(true, "o supabase.sql roda duas vezes seguidas sem erro");
  const u1 = "11111111-1111-1111-1111-111111111111", u2 = "22222222-2222-2222-2222-222222222222";
  await db.exec(`insert into auth.users values ('${u1}', 'a@exemplo.com'), ('${u2}', 'b@exemplo.com');`);
  const como = async (uid, f) => { await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`); try { return await f(); } finally { await db.exec(`reset role;`); } };
  const salvar = (uid, n) => como(uid, () => db.query(`update public.lojas set dados = jsonb_build_object('n', ${n}::int), versao = versao + 1 where id = $1 returning versao`, [uid]));
  const copias = async uid => (await db.query(`select versao, dados from public.lojas_historico where loja_id = $1 order by id desc`, [uid])).rows;
  // a loja é criada pelo próprio app (logado)
  await como(u1, () => db.query(`insert into public.lojas (id, dados, versao) values ($1, '{"n":1}', 1)`, [u1]));
  for (let n = 2; n <= 5; n++) await salvar(u1, n);
  let c = await copias(u1);
  ok(c.length === 1, `4 salvamentos em menos de 1 h geram uma cópia só (${c.length})`);
  ok(c[0] && Number(c[0].versao) === 1 && c[0].dados.n === 1, "a cópia é a versão anterior ao primeiro salvamento (versão 1)");
  await db.exec(`update public.lojas_historico set salvo_em = salvo_em - interval '2 hours'`);
  await salvar(u1, 6);
  c = await copias(u1);
  ok(c.length === 2 && Number(c[0].versao) === 5 && c[0].dados.n === 5, "passada 1 h, o próximo salvamento guarda outra cópia (versão 5)");
  await como(u1, () => db.query(`update public.lojas set versao = versao where id = $1`, [u1]));
  ok((await copias(u1)).length === 2, "salvar sem mudar os dados não guarda cópia");
  for (let i = 0; i < 52; i++){ await db.exec(`update public.lojas_historico set salvo_em = salvo_em - interval '2 hours'`); await salvar(u1, 100 + i); }
  ok((await copias(u1)).length === 48, "ficam só as últimas 48 cópias (" + (await copias(u1)).length + ")");
  await como(u2, () => db.query(`insert into public.lojas (id, dados, versao) values ($1, '{"n":1}', 1)`, [u2]));
  await salvar(u2, 2);
  const vistas = async uid => como(uid, async () => ({
    todas: Number((await db.query(`select count(*) as n from public.lojas_historico`)).rows[0].n),
    outra: Number((await db.query(`select count(*) as n from public.lojas_historico where loja_id = $1`, [uid === u1 ? u2 : u1])).rows[0].n)}));
  const v2 = await vistas(u2), v1 = await vistas(u1);
  ok(v2.todas === 1 && v2.outra === 0, `outra conta não enxerga o histórico da loja (B vê ${v2.todas} cópia, 0 de A)`);
  ok(v1.todas === 48 && v1.outra === 0, "e a dona vê só as dela");
  let barrado = false;
  try { await como(u1, () => db.query(`insert into public.lojas_historico (loja_id, versao, dados) values ($1, 1, '{}')`, [u1])); } catch(e){ barrado = true; }
  ok(barrado, "o app não consegue gravar no histórico direto (só o banco grava)");
  await db.close();
}
