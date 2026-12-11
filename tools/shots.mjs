// Fotos das telas principais em claro e escuro, no computador (1440) e no celular (390), com o Supabase falso.
// Também fotografa a tela de carregamento, o aviso de sem internet, a janela de um item que mudou em outro aparelho,
// as comemorações (venda, compra, meta), o preenchimento dos botões de destaque, com e sem "reduzir movimento",
// a tela Sugestões (O que recomprar e a Calculadora de preço), as Novidades (o cartão do Painel, a tela e a barra do topo em 320 px)
// e a tela de entrar (Entrar e Criar conta, claro e escuro, em 1440, 390 e 320).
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
      h.definirLoja(SEED);   // conta de antes das Novidades: o Painel mostra o cartão (abrir a tela Novidades marca como visto)
      ok(await d.abrir(), `abriu em ${larg} ${tema}`);
      for (const aba of ["painel", "vender", "estoque", "vendas", "sugestoes", "ajustes", "novidades"]){
        await d.aba(aba); await sleep(900);
        await d.ev(`window.scrollTo(0, 0); true`);
        await foto(`${larg}-${tema}-${aba}`);
        if (aba === "painel") ok(await d.ev(`!!document.querySelector(".nov-cartao") && !!document.querySelector(".tem-novo")`), `${larg} ${tema}: o Painel mostra o cartão de Novidades e a bolinha`);
        if (aba === "novidades"){
          // espera o "visto" chegar ao servidor: senão ele ainda está pendente aqui e a próxima volta não mostra o cartão
          for (let i = 0; i < 80 && ((h.loja() || {dados:{}}).dados.config || {}).novidadesVistas !== "1.2"; i++) await sleep(100);
          ok(await d.ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth && document.querySelectorAll(".nov-versao").length === 3`), `${larg} ${tema}: a tela Novidades cabe na largura`);
        }
        if (aba === "sugestoes"){
          ok(await d.ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`), `${larg} ${tema}: Sugestões não fica mais larga que a tela`);
          await d.act("sug-sec", {v:"calculadora"}); await sleep(300);
          await d.valor("#cp-custo", "45"); await sleep(150);
          await foto(`${larg}-${tema}-sugestoes-calculadora`);
          ok(await d.ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`), `${larg} ${tema}: a calculadora não fica mais larga que a tela`);
          await d.act("sug-sec", {v:"recomprar"}); await sleep(200);
        }
      }
    }
  }
  // a barra do topo com os três ícones (Novidades, Sugestões, Ajustes) em 320 px, com o cartão no Painel
  await d.cmd("Emulation.setEmulatedMedia", {features:[{name:"prefers-color-scheme", value:"light"}]});
  await d.tamanho(320, 700, true); h.definirLoja(SEED);
  ok(await d.abrir(), "abriu em 320");
  await sleep(600);
  ok(await d.ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth && !!document.querySelector(".nov-cartao")`), "320: o Painel com o cartão cabe na largura");
  await foto("320-claro-painel-novidades");
  await d.tamanho(390, 844, true);
  // tela de carregamento (celular, claro)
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

  // ---------- comemorações e botões de destaque: com e sem "reduzir movimento" ----------
  const mesNome = new Intl.DateTimeFormat("pt-BR", {month:"long"}).format(new Date());
  const FESTA_SEED = {app:"balcao", versao:1, config:{loja:"Loja da Ana", canais:SEED.config.canais, metas:{ligado:true, hist:[{desde:hoje().slice(0, 7), fat:100}]}},
    produtos:[produto("x", "Fone Bluetooth preto", 6, 45, 119.9, "Eletrônicos")], vendas:[], movimentos:[], devolucoes:[], despesas:[], backupEm:hoje()};
  const particulas = () => d.ev(`document.querySelectorAll(".festa > *").length`);
  // escala do preenchimento (::before) e opacidade dos dois ícones do botão
  const escalaDe = sel => `(() => { const m = getComputedStyle(document.querySelector(${JSON.stringify(sel)}), "::before").transform; if (m === "none") return 1; const v = /matrix\\(([^,]+)/.exec(m); return v ? +parseFloat(v[1]).toFixed(3) : NaN; })()`;
  const icones = sel => d.ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); return {ok:b.classList.contains("ok"), a:+getComputedStyle(b.querySelector(".ic-a")).opacity, v:+getComputedStyle(b.querySelector(".ic-ok")).opacity}; })()`);
  const midia = (escuro, reduzido) => d.cmd("Emulation.setEmulatedMedia", {features:[{name:"prefers-color-scheme", value: escuro ? "dark" : "light"}, {name:"prefers-reduced-motion", value: reduzido ? "reduce" : "no-preference"}]});
  const contrasteCss = () => d.ev(`(() => { const cs = getComputedStyle(document.documentElement), hex = n => cs.getPropertyValue(n).trim();
    const lum = h => { const c = [1,3,5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126*c[0] + .7152*c[1] + .0722*c[2]; };
    const a = lum(hex("--accent-fill")), b = lum(hex("--accent-ink")); return {fill:hex("--accent-fill"), accent:hex("--accent"), c:+((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2)}; })()`);
  for (const reduzido of [false, true]){
    const nome = reduzido ? "reduzido" : "festa";
    console.log(reduzido ? "\nComemorações e botões com reduzir movimento" : "\nComemorações e botões");
    await d.tamanho(390, 844, true); await midia(false, reduzido);
    await d.limpar(); h.definirLoja(FESTA_SEED);
    ok(await d.abrir(), "abriu a loja com a meta de faturamento ligada");
    await d.aba("vender"); await sleep(300);
    await d.act("add-item", {id:"x"}); await sleep(200);
    ok(await d.ev(`!!document.querySelector("#btn-registrar .btn-ic .ic-a svg") && document.querySelector("#btn-registrar .btn-tx").textContent === "Registrar venda"`), "Registrar venda tem o ícone $ antes do texto");
    // toque: enche em 250 ms, some em 200 ms depois de soltar e não pisca (só começa a sumir depois de encher)
    await d.ev(`document.getElementById("btn-registrar").scrollIntoView({block:"center"}); true`); await sleep(200);
    const am = await d.ev(`(async () => {
      const b = document.getElementById("btn-registrar"), r = b.getBoundingClientRect();
      const escala = () => { const m = getComputedStyle(b, "::before").transform; if (m === "none") return 1; const v = /matrix\\(([^,]+)/.exec(m); return v ? +parseFloat(v[1]).toFixed(3) : NaN; };
      const espera = ms => new Promise(res => setTimeout(res, ms)), am = [], t0 = performance.now();
      b.dispatchEvent(new PointerEvent("pointerdown", {bubbles:true, pointerType:"touch", isPrimary:true, clientX:r.left + 40, clientY:r.top + r.height / 2}));
      let solto = false;
      while (performance.now() - t0 < 720){
        const t = Math.round(performance.now() - t0);
        if (!solto && t >= 90){ solto = true; document.dispatchEvent(new PointerEvent("pointerup", {bubbles:true, pointerType:"touch", isPrimary:true})); }
        am.push([t, escala()]); await espera(12);
      }
      return {am, ox:b.style.getPropertyValue("--ox"), toque:b.classList.contains("toque")};
    })()`);
    const serie = am.am, picoI = serie.reduce((m, x, i) => x[1] > serie[m][1] ? i : m, 0), pico = serie[picoI];
    const depois = serie.slice(picoI), desce = depois.every((x, i) => i === 0 || x[1] <= depois[i - 1][1] + 0.001);
    const zero = serie.find(x => x[0] > pico[0] && x[1] === 0);
    if (reduzido) ok(serie.every(x => x[1] === 0 || x[1] === 1), "toque com reduzir movimento: o preenchimento aparece e some sem animar");
    else ok(pico[1] >= 0.97 && pico[0] >= 200 && pico[0] <= 330 && desce && zero && zero[0] - pico[0] <= 260, `toque: enche até ${pico[1]} em ${pico[0]} ms (soltou aos 90 ms) e some em ${zero ? zero[0] - pico[0] : "?"} ms, sem piscar`);
    ok(am.ox === "40.0px" && !am.toque, "o círculo nasce onde o dedo tocou e a marca do toque sai no fim");
    // venda registrada: o $ vira ✓ e volta depois de 1,2 s; o aviso continua; a venda não solta confete, só a meta batida.
    // Esta venda também bate a meta, então grava a ordem do que entra na página: "meta" (o aviso dela) e "p" (um lote de confete)
    await d.ev(`(() => { window.__festa = []; window.__festaMo = new MutationObserver(rs => { for (const r of rs){ let p = false;
      for (const n of r.addedNodes){ if (!(n instanceof Element)) continue;
        if (n.matches(".toast") && n.textContent.startsWith("Meta")) window.__festa.push("meta");
        else if (n.parentElement && n.parentElement.matches(".festa")) p = true; }
      if (p) window.__festa.push("p"); } });
      window.__festaMo.observe(document.body, {childList:true, subtree:true}); return true; })()`);
    await d.act("registrar");
    ok(await d.esperar(`(document.getElementById("btn-registrar") || {classList:{contains:() => false}}).classList.contains("ok")`, 3000), "venda registrada: o botão marca o ✓");
    await sleep(reduzido ? 20 : 200);
    let ic = await icones("#btn-registrar");
    ok(ic.v === 1 && ic.a === 0, `o $ vira ✓ (${reduzido ? "na hora" : "fade + scale de 150 ms"})`);
    ok((await d.toasts()).some(t => t.startsWith("Venda registrada")), "o aviso da venda continua (leitor de tela)");
    ok(await d.ev(`(() => { const b = document.getElementById("btn-registrar"), r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest("button") === b; })()`), "nenhum aviso cobre o ✓ (os avisos sobem quando cairiam sobre o botão)");
    await foto(`390-${nome}-venda`);
    ok(await d.esperar(`[...document.querySelectorAll("#toasts .toast")].some(t => t.textContent === "Meta de faturamento de ${mesNome} batida")`, 3000), `aviso "Meta de faturamento de ${mesNome} batida"`);
    await sleep(reduzido ? 100 : 250);
    const ordem = await d.ev(`(() => { window.__festaMo.disconnect(); return window.__festa.join(","); })()`);
    ok(ordem === (reduzido ? "meta" : "meta,p"), reduzido ? `a venda e a meta sem confete (${ordem})` : `a venda não solta confete; só o da meta, depois do aviso dela (${ordem})`);
    const n2 = await particulas();
    ok(reduzido ? n2 === 0 : n2 === 70, reduzido ? "meta batida sem partículas" : `confete grande da meta (${n2} partículas)`);
    await foto(`390-${nome}-meta`);
    await sleep(1100);
    ic = await icones("#btn-registrar");
    ok(!ic.ok && ic.a === 1 && ic.v === 0, "depois de 1,2 s o ✓ volta a ser $");
    await sleep(900);
    ok(await particulas() === 0, "depois de 2 s nenhuma partícula sobra no DOM");
    // compra salva: a caixa vira ✓ e a janela fecha logo depois
    await d.aba("estoque"); await sleep(300);
    await d.act("novo-item"); await d.esperar(`!!document.getElementById("f-item")`); await sleep(600);
    ok(await d.ev(`!!document.querySelector('#f-item button[type="submit"] .btn-ic .ic-a svg')`), "Adicionar (compra) tem o ícone de caixa antes do texto");
    await d.valor("#p-nome", "Caneca de cerâmica"); await d.valor("#p-custo", "10,00"); await d.valor("#p-preco", "30,00");
    await d.ev(`document.querySelector(".overlay").scrollTop = 1e6; true`);
    await d.enviar("f-item");
    ok(await d.esperar(`(document.querySelector('#f-item button[type="submit"]') || {classList:{contains:() => false}}).classList.contains("ok")`, 3000), "compra salva: o Adicionar marca o ✓");
    await d.esperar(`(() => { const b = document.querySelector('#f-item button[type="submit"]'); return !!b && getComputedStyle(b.querySelector(".ic-ok")).opacity === "1"; })()`, 600);   // a troca leva 150 ms
    ic = await icones('#f-item button[type="submit"]');
    ok(ic.v === 1 && ic.a === 0, `a caixa vira ✓ (${JSON.stringify(ic)})`);
    await foto(`390-${nome}-compra`);
    ok((await d.toasts()).some(t => t.startsWith("Compra registrada")), "o aviso da compra continua");
    ok(await d.esperar(`!document.getElementById("f-item")`, 2000), "e a janela fecha logo depois");
    ok(await d.ev(`!document.querySelector(".caixa, .caixa-voo")`), "sem caixas voando nem pulo do Estoque");
    ok(h.loja().dados.produtos.length === 2 || (await d.cache()).produtos.length === 2, "a compra foi salva");
    // computador: o preenchimento nasce onde o mouse entra; pelo teclado, no centro
    await d.tamanho(1440, 900, false); await sleep(300);
    await d.aba("vender"); await sleep(300); await d.act("add-item", {id:"x"}); await sleep(200);
    await d.ev(`document.getElementById("btn-registrar").scrollIntoView({block:"center"}); true`); await sleep(250);
    const br = await d.ev(`(() => { const r = document.getElementById("btn-registrar").getBoundingClientRect(); return {l:r.left, t:r.top, w:r.width, h:r.height}; })()`);
    ok(await d.ev(`${escalaDe("#btn-registrar")} === 0`), "parado, o preenchimento não aparece");
    await d.cmd("Input.dispatchMouseEvent", {type:"mouseMoved", x:5, y:5}); await sleep(100);
    await d.cmd("Input.dispatchMouseEvent", {type:"mouseMoved", x:br.l + 24, y:br.t + br.h - 8});
    await sleep(reduzido ? 30 : 110);
    const meio = await d.ev(escalaDe("#btn-registrar"));
    const o = await d.ev(`(() => { const s = document.getElementById("btn-registrar").style; return {ox:s.getPropertyValue("--ox"), oy:s.getPropertyValue("--oy"), d:s.getPropertyValue("--d")}; })()`);
    const dEsperado = Math.ceil(2 * Math.hypot(br.w - 24, br.h - 8));
    ok(o.ox === "24.0px" && Math.abs(parseFloat(o.oy) - (br.h - 8)) < 0.2 && Math.abs(parseFloat(o.d) - dEsperado) <= 1, `o círculo nasce onde o mouse entrou (${o.ox}, ${o.oy}) e tem ${o.d} (2 × a maior distância até os cantos)`);
    if (reduzido) ok(meio === 1, "com reduzir movimento, o botão muda de cor sem o círculo crescer");
    else { ok(meio > 0.05 && meio < 1, `o círculo está crescendo (${meio} aos ~110 ms)`); await foto("1440-claro-botao-enchendo"); }
    await sleep(600);
    ok(await d.ev(`${escalaDe("#btn-registrar")} === 1`), "depois de 500 ms o preenchimento cobre o botão");
    let cc = await contrasteCss();
    ok(cc.c >= 4.5 && cc.fill.toLowerCase() !== cc.accent.toLowerCase(), `claro: preenchimento ${cc.fill}, mais escuro que ${cc.accent}, texto com contraste ${cc.c}`);
    if (!reduzido) await foto("1440-claro-botao-cheio");
    await midia(true, reduzido); await sleep(300);
    cc = await contrasteCss();
    ok(cc.c >= 4.5 && cc.fill.toLowerCase() !== cc.accent.toLowerCase(), `escuro: preenchimento ${cc.fill}, mais escuro que ${cc.accent}, texto com contraste ${cc.c}`);
    if (!reduzido) await foto("1440-escuro-botao-cheio");
    await midia(false, reduzido);
    await d.cmd("Input.dispatchMouseEvent", {type:"mouseMoved", x:5, y:5}); await sleep(reduzido ? 50 : 650);
    ok(await d.ev(`${escalaDe("#btn-registrar")} === 0`), "o mouse sai e o preenchimento some");
    // teclado: Tab a partir do campo anterior
    await d.ev(`document.getElementById("v-taxas").focus(); true`);
    await d.cmd("Input.dispatchKeyEvent", {type:"keyDown", key:"Tab", code:"Tab", windowsVirtualKeyCode:9});
    await d.cmd("Input.dispatchKeyEvent", {type:"keyUp", key:"Tab", code:"Tab", windowsVirtualKeyCode:9});
    await sleep(reduzido ? 50 : 600);
    const kb = await d.ev(`(() => { const b = document.getElementById("btn-registrar"), r = b.getBoundingClientRect(); return {foco:document.activeElement === b && b.matches(":focus-visible"), ox:parseFloat(b.style.getPropertyValue("--ox")), oy:parseFloat(b.style.getPropertyValue("--oy")), w:r.width, h:r.height}; })()`);
    ok(kb.foco && Math.abs(kb.ox - kb.w / 2) < 0.2 && Math.abs(kb.oy - kb.h / 2) < 0.2 && await d.ev(`${escalaDe("#btn-registrar")} === 1`), "pelo teclado (Tab), o preenchimento nasce no centro e cobre o botão");
    if (!reduzido) await foto("1440-claro-botao-teclado");
    ok(await d.ev(`(() => { const b = document.querySelector(".btn:not(.primary)"); return !!b && ["none", "normal"].includes(getComputedStyle(b, "::before").content); })()`), "os botões de menos destaque continuam sempreenchimento (outlined)");
  }
  // tela de entrar e criar conta (sem sessão): os dois modos, claro e escuro, em 1440, 390 e 320
  await d.limpar(false);
  for (const [larg, alt, cel] of [[1440, 900, false], [390, 844, true], [320, 640, true]]){
    await d.tamanho(larg, alt, cel);
    for (const tema of ["claro", "escuro"]){
      await d.cmd("Emulation.setEmulatedMedia", {features:[{name:"prefers-color-scheme", value: tema === "escuro" ? "dark" : "light"}, {name:"prefers-reduced-motion", value:"no-preference"}]});
      ok(await d.abrir(), `entrar: abriu em ${larg} ${tema}`);
      await sleep(300);
      const cabe = `document.documentElement.scrollWidth <= document.documentElement.clientWidth`;
      ok(await d.ev(`!!document.querySelector(".auth-entrar #f-entrar") && ${cabe}`), `${larg} ${tema}: Entrar, sem rolagem lateral`);
      await foto(`${larg}-${tema}-entrar`);
      await d.act("auth-tela", {v:"criar"}); await sleep(700);
      ok(await d.ev(`!!document.querySelector(".auth-criar #f-criar") && ${cabe}`), `${larg} ${tema}: Criar conta, sem rolagem lateral`);
      await foto(`${larg}-${tema}-criar`);
    }
  }
} catch(e){
  ok(false, "parou: " + (e && e.stack || e));
}
console.log(`\n${fotos.length} fotos em ${OUT}`);
const cod = fim(h);
await h.fechar();
process.exit(cod);
