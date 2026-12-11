// Teste da tela de entrar e criar conta, com o Supabase falso (tools/harness.mjs).
// Confere: o painel na cor do tema (a guardada no aparelho, ou a padrão), em claro e escuro; a tela dividida no computador
// e a faixa no topo do celular; a troca de modo deslizando (e sem deslizar com "reduzir movimento"); campos de 48 px com
// label, ícone e contraste; navegação só pelo teclado (Tab passa por tudo, Enter envia); as telas curtas
// (esqueci a senha, confirmar e-mail, senha nova); o aviso do modo de teste; o link vencido (#error_code=otp_expired).
// Uso: node tools/entrar-test.mjs
import {iniciar, ok, fim, sleep, hoje} from "./harness.mjs";

const LOJA = {app:"balcao", versao:1, config:{loja:"Loja Teste", tema:{cor:"verde"}}, produtos:[], vendas:[], movimentos:[], devolucoes:[], despesas:[], backupEm:hoje()};

// medidas na página: contraste de texto (WCAG), com a cor de fundo do primeiro ancestral que tem fundo
const MEDIR = `(() => {
  // rgb(a) em 0–255, ou color(srgb ...) em 0–1 (o que o color-mix devolve)
  const rgb = s => { s = String(s); const k = /^color\\(srgb/.test(s) ? 255 : 1, m = (s.replace(/^color\\(srgb/, "").match(/[\\d.]+/g) || [0,0,0,0]).map(Number);
    return {r:m[0]*k, g:m[1]*k, b:m[2]*k, a:m[3] == null ? 1 : m[3]}; };
  const lin = v => { v /= 255; return v <= .03928 ? v/12.92 : ((v + .055)/1.055) ** 2.4; };
  const lum = c => .2126*lin(c.r) + .7152*lin(c.g) + .0722*lin(c.b);
  const sobre = (c, f) => ({r:c.r*c.a + f.r*(1 - c.a), g:c.g*c.a + f.g*(1 - c.a), b:c.b*c.a + f.b*(1 - c.a), a:1});
  const fundo = el => { for (let e = el; e; e = e.parentElement){ const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > 0) return c; } return {r:255, g:255, b:255, a:1}; };
  window.__ct = (el, cor) => { const f = fundo(el), c = sobre(rgb(cor || getComputedStyle(el).color), f), x = lum(c), y = lum(f); return Math.round((Math.max(x, y) + .05)/(Math.min(x, y) + .05)*100)/100; };
  window.__vis = el => { if (!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
  return true;
})()`;
const h = await iniciar();
const d = await h.aparelho("entrar", {largura:1440, altura:900});
const midia = (tema, reduzido) => d.cmd("Emulation.setEmulatedMedia", {features:[{name:"prefers-color-scheme", value: tema === "escuro" ? "dark" : "light"}, {name:"prefers-reduced-motion", value: reduzido ? "reduce" : "no-preference"}]});
const tecla = async (key, code, vk, text) => {
  await d.cmd("Input.dispatchKeyEvent", {type:"keyDown", key, code, windowsVirtualKeyCode:vk, nativeVirtualKeyCode:vk, ...(text ? {text} : {})});
  await d.cmd("Input.dispatchKeyEvent", {type:"keyUp", key, code, windowsVirtualKeyCode:vk, nativeVirtualKeyCode:vk});
};
const tab = () => tecla("Tab", "Tab", 9);
const enter = () => tecla("Enter", "Enter", 13, "\r");
// o que o Tab visita, em ordem, a partir do começo da página; e se cada parada mostra o anel de foco
async function ordemDoTab(n){
  // começa do topo: um ponto de partida invisível no começo da página (fora da ordem do Tab)
  await d.ev(`(() => { const i = document.createElement("div"); i.tabIndex = -1; i.id = "__inicio"; document.body.prepend(i); i.focus(); return true; })()`);
  const r = [];
  for (let i = 0; i < n; i++){
    await tab(); await sleep(40);
    r.push(await d.ev(`(() => { const e = document.activeElement; if (!e || e === document.body) return {nome:"(body)"};
      const cs = getComputedStyle(e), anel = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== "none";
      return {nome: e.id || e.textContent.trim(), anel, visivel: __vis(e)}; })()`));
  }
  await d.ev(`(() => { const i = document.getElementById("__inicio"); if (i) i.remove(); return true; })()`);
  return r;
}
const abrirFora = async (p = "") => { const r = await d.abrir(p); await d.ev(MEDIR); await sleep(250); return r; };
const painel = () => d.ev(`(() => { const p = document.querySelector(".auth-painel"), r = p.getBoundingClientRect(), cs = getComputedStyle(p), m = new DOMMatrix(cs.transform);
  return {x:Math.round(r.left), w:Math.round(r.width), h:Math.round(r.height), top:Math.round(r.top), tx:Math.round(m.m41), bg:cs.backgroundColor, img:cs.backgroundImage, clip:cs.clipPath, cor:cs.color,
    dur:cs.transitionDuration, ease:cs.transitionTimingFunction}; })()`);

try {
  // ---------- computador, claro, sem cor guardada ----------
  console.log("Computador (1440), Entrar");
  await d.limpar(false); await midia("claro", false);
  ok(await abrirFora(), "abriu sem sessão");
  let p = await painel();
  ok(await d.ev(`document.body.classList.contains("tela-auth") && getComputedStyle(document.querySelector(".top")).display === "none"`), "a barra do topo some na tela de entrar");
  ok(!!(await d.ev(`!!document.querySelector(".auth.auth-entrar #f-entrar")`)), "modo Entrar com o formulário f-entrar");
  ok(p.x === 0 && p.w === 720 && p.h === 900 && p.tx === 0, `painel à esquerda, metade da tela, altura toda (${p.x}, ${p.w}×${p.h})`);
  ok(p.bg === "rgb(35, 64, 176)" && p.img === "none", "sem cor guardada: cor padrão (azul), sólida, sem degradê (" + p.bg + ")");
  ok(/ellipse/.test(p.clip), "a borda do painel é uma curva (clip-path: " + p.clip + ")");
  const tx = await d.ev(`(() => { const p = document.querySelector(".auth-painel"); return {h2:p.querySelector("h2").textContent, p:p.querySelector(".auth-painel-msg p").textContent, b:p.querySelector(".auth-contorno").textContent}; })()`);
  ok(tx.h2 === "Primeira vez aqui?" && tx.p === "Controle estoque, vendas e lucro da sua revenda num lugar só." && tx.b === "Criar conta", "painel: Primeira vez aqui?, a frase e Criar conta");
  ok(await d.ev(`(() => { const b = document.querySelector(".auth-contorno"), cs = getComputedStyle(b); return cs.backgroundColor === "rgba(0, 0, 0, 0)" && parseFloat(cs.borderTopWidth) >= 1 && cs.borderTopColor === cs.color; })()`), "o botão do painel é contornado");
  const f = await d.ev(`(() => { const lado = document.querySelector(".auth-form").getBoundingClientRect(), h1 = document.querySelector(".auth-form h1");
    const ordem = [...document.querySelectorAll("#f-entrar > *")].map(e => e.querySelector("input") ? e.querySelector("input").id : e.textContent.trim());
    return {esq:Math.round(lado.left), dir:Math.round(lado.right), h1:h1.textContent, ordem}; })()`);
  ok(f.h1 === "Entrar" && f.esq > 720 && Math.abs((f.esq + f.dir)/2 - 1080) <= 2, `formulário à direita, centralizado no seu lado (${f.esq}–${f.dir})`);
  ok(JSON.stringify(f.ordem) === JSON.stringify(["au-email", "au-senha", "Esqueci minha senha", "Entrar"]), "e-mail, senha, Esqueci minha senha, Entrar: " + f.ordem.join(", "));
  ok(await d.ev(`!document.querySelector(".auth .auth-abas") && !/google|facebook|apple|microsoft/i.test(document.querySelector(".auth").innerText)`), "sem abas e sem login social");
  // campos
  const campos = await d.ev(`[...document.querySelectorAll(".auth .campo input")].map(i => { const cs = getComputedStyle(i), lb = document.querySelector('label[for="' + i.id + '"]');
    return {id:i.id, h:Math.round(i.getBoundingClientRect().height), raio:parseFloat(cs.borderTopLeftRadius), bg:cs.backgroundColor, label:!!lb && __vis(lb) && lb.getBoundingClientRect().bottom <= i.getBoundingClientRect().top,
      icone:!!i.parentElement.querySelector(":scope > svg"), ct:__ct(i), ctPh:__ct(i, getComputedStyle(i, "::placeholder").color), ctLb:lb ? __ct(lb) : 0, fonte:cs.fontSize}; })`);
  ok(campos.length === 2 && campos.every(c => c.h === 48), "campos de 48 px: " + campos.map(c => c.h).join(", "));
  ok(campos.every(c => c.raio >= 12), "cantos bem arredondados (" + campos[0].raio + " px)");
  ok(campos.every(c => c.bg !== "rgb(251, 251, 250)" && c.bg !== "rgba(0, 0, 0, 0)"), "fundo levemente cinza (" + campos[0].bg + ")");
  ok(campos.every(c => c.label), "label visível acima de cada campo");
  ok(campos.every(c => c.icone), "ícone em cada campo");
  ok(campos.every(c => c.ct >= 4.5 && c.ctPh >= 4.5 && c.ctLb >= 4.5), "contraste ≥ 4,5 no texto, no placeholder e no label: " + campos.map(c => `${c.ct}/${c.ctPh}/${c.ctLb}`).join(" "));
  const outros = await d.ev(`(() => { const q = s => document.querySelector(s); return {esq:__ct(q(".auth-esqueci .link")), mostrar:__ct(q(".campo.senha button")), botao:__ct(q("#f-entrar .btn.primary")),
    h2:__ct(q(".auth-painel h2")), pp:__ct(q(".auth-painel-msg p")), contorno:__ct(q(".auth-contorno")), marca:__ct(q(".auth-marca .wordmark"))}; })()`);
  ok(Object.values(outros).every(v => v >= 4.5), "contraste ≥ 4,5 nos links, no Mostrar, no botão e no painel: " + JSON.stringify(outros));
  ok(await d.ev(`(() => { const b = document.querySelector("#f-entrar .btn.primary"), cs = getComputedStyle(b, "::before"); return b.textContent === "Entrar" && cs.content !== "none" && cs.backgroundColor !== "rgba(0, 0, 0, 0)"; })()`), "botão principal Entrar, na cor do tema, com o preenchimento origin");
  // Mostrar
  await d.clicar(".campo.senha button");
  ok(await d.ev(`document.getElementById("au-senha").type === "text" && document.querySelector(".campo.senha button").textContent === "Esconder"`), "Mostrar mostra a senha (e vira Esconder)");
  await d.clicar(".campo.senha button");
  ok(await d.ev(`document.getElementById("au-senha").type === "password"`), "Esconder volta a esconder");
  // mensagem de erro
  await d.valor("#au-email", "ana"); await d.ev(`document.getElementById("f-entrar").requestSubmit(); true`); await sleep(200); await d.ev(MEDIR);
  const err = await d.ev(`(() => { const e = document.querySelector("#f-entrar .form-err"); return e ? {t:e.textContent, ct:__ct(e), vis:__vis(e)} : null; })()`);
  ok(err && /e-mail válido/.test(err.t) && err.vis && err.ct >= 4.5, "mensagem de erro aparece no formulário, com contraste " + (err && err.ct));

  // ---------- troca de modo ----------
  console.log("\nTroca de modo");
  await abrirFora();
  const amostras = await d.ev(`new Promise(r => { document.querySelector(".auth-painel .auth-contorno").click(); const t0 = performance.now(), xs = [];
    const f = () => { const p = document.querySelector(".auth-painel"); xs.push([Math.round(performance.now() - t0), Math.round(new DOMMatrix(getComputedStyle(p).transform).m41)]); if (performance.now() - t0 < 650) requestAnimationFrame(f); else r(xs); };
    requestAnimationFrame(f); })`);
  const meio = amostras.filter(([t, x]) => x > 20 && x < 700), fimX = amostras[amostras.length - 1][1];
  ok(meio.length >= 3 && fimX === 720, `o painel desliza para a direita (${meio.length} quadros no caminho, termina em ${fimX})`);
  p = await painel();
  ok(p.dur.split(",").every(s => s.trim() === "0.4s") && p.ease.includes("cubic-bezier(0.16, 1, 0.3, 1)"), `transform em 400 ms, cubic-bezier(0.16,1,0.3,1) (${p.dur}; ${p.ease})`);
  ok(/ellipse/.test(p.clip) && /100% 50%/.test(p.clip), "do lado direito, a curva fica na borda da esquerda (" + p.clip + ")");
  const c2 = await d.ev(`(() => { const pn = document.querySelector(".auth-painel"), lado = document.querySelector(".auth-form").getBoundingClientRect();
    return {h1:document.querySelector(".auth-form h1").textContent, campos:[...document.querySelectorAll("#f-criar input")].map(i => i.id), botao:document.querySelector("#f-criar button[type=submit]").textContent,
      h2:pn.querySelector("h2").textContent, p:pn.querySelector(".auth-painel-msg p").textContent, b:pn.querySelector(".auth-contorno").textContent, dir:Math.round(lado.right)}; })()`);
  ok(c2.h1 === "Criar conta" && c2.campos.join() === "au-nome,au-email,au-senha" && c2.botao === "Criar conta" && c2.dir < 720, "à esquerda: Criar conta com nome, e-mail, senha e o botão Criar conta");
  ok(c2.h2 === "Já tem conta?" && c2.p === "Entre para ver suas vendas e seu estoque." && c2.b === "Entrar", "painel: Já tem conta?, Entre para ver suas vendas e seu estoque., Entrar");
  ok(await d.ev(`document.activeElement && document.activeElement.id === "au-nome"`), "o foco vai para o primeiro campo (nome)");
  ok(await d.ev(`(() => { const e = document.querySelector(".auth-dica"); return !!e && e.textContent === "Pelo menos 6 caracteres." && document.getElementById("au-senha").getAttribute("aria-describedby") === e.id; })()`), "a regra da senha fica embaixo do campo, ligada a ele");
  await sleep(300);
  const volta = await d.ev(`new Promise(r => { document.querySelector(".auth-painel .auth-contorno").click(); setTimeout(() => r(Math.round(new DOMMatrix(getComputedStyle(document.querySelector(".auth-painel")).transform).m41)), 120); })`);
  ok(volta > 0 && volta < 720, `e volta deslizando para a esquerda (aos 120 ms está em ${volta})`);
  await sleep(500);
  ok((await painel()).tx === 0 && await d.ev(`!!document.getElementById("f-entrar")`), "de volta ao Entrar");
  // reduzir movimento: troca sem deslizar
  await midia("claro", true); await abrirFora();
  const rm = await d.ev(`new Promise(r => { document.querySelector(".auth-painel .auth-contorno").click(); requestAnimationFrame(() => r(Math.round(new DOMMatrix(getComputedStyle(document.querySelector(".auth-painel")).transform).m41))); })`);
  ok(rm === 720 && (await painel()).dur.split(",").every(s => s.trim() === "0s"), `com reduzir movimento, troca sem deslizar (no primeiro quadro já está em ${rm})`);
  ok(await d.ev(`getComputedStyle(document.querySelector(".auth-form")).animationName === "none"`), "e o formulário entra sem animação");
  await midia("claro", false);

  // ---------- teclado ----------
  console.log("\nTeclado");
  await abrirFora();
  let ordem = await ordemDoTab(6);
  ok(JSON.stringify(ordem.map(o => o.nome)) === JSON.stringify(["au-email", "au-senha", "Mostrar", "Esqueci minha senha", "Entrar", "Criar conta"]), "Entrar: Tab passa por e-mail, senha, Mostrar, Esqueci, Entrar e Criar conta: " + ordem.map(o => o.nome).join(" › "));
  ok(ordem.every(o => o.anel && o.visivel), "cada parada mostra o anel de foco");
  await d.ev(`document.querySelector(".auth-contorno").focus(); true`); await enter(); await sleep(600);
  ok(await d.ev(`!!document.getElementById("f-criar")`), "Enter no botão do painel troca para Criar conta");
  ordem = await ordemDoTab(6);
  ok(JSON.stringify(ordem.map(o => o.nome)) === JSON.stringify(["au-nome", "au-email", "au-senha", "Mostrar", "Criar conta", "Entrar"]), "Criar conta: nome, e-mail, senha, Mostrar, Criar conta e Entrar: " + ordem.map(o => o.nome).join(" › "));
  ok(ordem.every(o => o.anel && o.visivel), "cada parada mostra o anel de foco");
  // Enter envia (Criar conta): o Supabase falso recusa contas novas, e o erro aparece
  await d.ev(`document.getElementById("au-nome").focus(); true`);
  await d.cmd("Input.insertText", {text:"Bia"}); await tab();
  await d.cmd("Input.insertText", {text:"bia@exemplo.com"}); await tab();
  await d.cmd("Input.insertText", {text:"123456"}); await enter(); await sleep(600);
  ok(await d.ev(`!!document.querySelector("#f-criar .form-err")`), "Enter na senha envia o Criar conta (o erro do servidor aparece)");
  // Enter envia (Entrar) e entra na conta
  h.definirLoja(LOJA);
  await d.act("auth-tela", {v:"entrar"}); await sleep(500);
  await d.ev(`(() => { const e = document.getElementById("au-email"); e.value = ""; e.focus(); return true; })()`);
  await d.cmd("Input.insertText", {text:"ana@exemplo.com"}); await tab();
  await d.cmd("Input.insertText", {text:"123456"}); await enter();
  ok(await d.esperar(`!document.body.classList.contains("tela-auth") && !document.querySelector(".auth") && !document.querySelector("#main .loading")`, 10000), "Enter na senha envia o Entrar e abre a conta");
  await sleep(600);
  ok(await d.ev(`localStorage.getItem("balcao.cor")`) === "#16794A|#6FD19B", "a cor da conta (verde) fica guardada no aparelho");

  // ---------- cor guardada no aparelho ----------
  console.log("\nCor da última conta");
  await d.ev(`localStorage.removeItem("fake.sessao"); true`);
  await abrirFora();
  ok((await painel()).bg === "rgb(22, 121, 74)", "sem sessão, a tela de entrar usa a cor da última conta (verde)");
  ok(await d.ev(`getComputedStyle(document.querySelector("#f-entrar .btn.primary")).backgroundColor`) === "rgb(22, 121, 74)", "o botão principal também");
  await midia("escuro", false); await sleep(200);
  p = await painel();
  ok(p.bg === "rgb(111, 209, 155)" && await d.ev(`getComputedStyle(document.querySelector(".auth")).backgroundColor`) === "rgb(23, 24, 27)", "no escuro do sistema: o verde claro e o fundo escuro");
  await d.ev(MEDIR);
  const esc = await d.ev(`(() => { const q = s => document.querySelector(s); const i = q("#au-email"); return {campo:__ct(i), ph:__ct(i, getComputedStyle(i, "::placeholder").color), lb:__ct(q('label[for="au-email"]')), esq:__ct(q(".auth-esqueci .link")), h2:__ct(q(".auth-painel h2")), botao:__ct(q("#f-entrar .btn.primary"))}; })()`);
  ok(Object.values(esc).every(v => v >= 4.5), "contraste ≥ 4,5 no escuro: " + JSON.stringify(esc));
  await midia("claro", false);
  await d.ev(`localStorage.setItem("balcao.cor", "#7a2e8c|#d9a6e6"); true`); await abrirFora();
  ok((await painel()).bg === "rgb(122, 46, 140)", "uma cor própria guardada também vale");
  ok(await d.ev(`localStorage.getItem("balcao.cor")`) === "#7a2e8c|#d9a6e6", "a tela de entrar não mexe na cor guardada");
  await d.ev(`localStorage.setItem("balcao.cor", "lixo"); true`); await abrirFora();
  ok((await painel()).bg === "rgb(35, 64, 176)", "valor estragado: cor padrão");

  // ---------- telas curtas ----------
  console.log("\nTelas curtas");
  await d.ev(`localStorage.removeItem("balcao.cor"); true`); await abrirFora();
  await d.clicar(".auth-esqueci .link"); await sleep(300);
  p = await painel();
  ok(await d.ev(`!!document.querySelector(".auth-curto #f-recuperar") && document.querySelector(".auth-form h1").textContent === "Esqueci minha senha"`), "Esqueci minha senha abre o f-recuperar");
  ok(p.x === 0 && p.w === 576 && /ellipse/.test(p.clip), `com o painel curto (${p.w} px, 40%) e a curva`);
  ok(await d.ev(`__vis(document.querySelector(".auth-volta .link"))`), "Voltar para entrar à vista");
  await d.valor("#au-email", "ana@exemplo.com"); await d.ev(`document.getElementById("f-recuperar").requestSubmit(); true`); await sleep(300);
  ok(/o link chega/.test(await d.texto(".auth-ok")), "enviar o link mostra a confirmação");
  await d.act("auth-tela", {v:"confirmar"}); await sleep(200);
  ok(await d.ev(`!!document.querySelector(".auth-curto") && document.querySelector(".auth-form h1").textContent === "Confirme seu e-mail" && /ana@exemplo.com/.test(document.querySelector(".auth-sub").textContent)`), "Confirme seu e-mail, no mesmo visual");
  await d.act("auth-tela", {v:"nova-senha"}); await sleep(200);
  ok(await d.ev(`!!document.querySelector(".auth-curto #f-novasenha") && document.querySelectorAll("#f-novasenha .campo.senha input").length === 2`), "Crie uma senha nova: f-novasenha com os dois campos de senha");
  ok(await d.ev(`!document.querySelector(".auth-curto .auth-painel-msg h2") && !document.querySelector(".auth-curto .auth-contorno")`), "o painel curto não tem a troca de modo");

  // ---------- link vencido ----------
  console.log("\nLink do e-mail vencido");
  await d.cmd("Page.navigate", {url:h.url + "__vazio"}); await sleep(200);   // senão a troca só do # não recarrega a página
  ok(await abrirFora("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"), "abriu com #error_code=otp_expired");
  const av = await d.ev(`(() => { const a = document.querySelector(".auth-aviso"); return {t:a ? a.textContent : "", hash:location.hash, entrar:!!document.getElementById("f-entrar")}; })()`);
  ok(av.entrar && /expirou ou já foi usado/.test(av.t), "mostra o aviso na tela de entrar: " + av.t);
  ok(av.hash === "", "e limpa o endereço");
  await d.act("auth-tela", {v:"recuperar"}); await sleep(200);
  ok(!(await d.ev(`!!document.querySelector(".auth-aviso")`)), "o aviso some ao trocar de tela");

  // ---------- celular ----------
  for (const [larg, alt] of [[390, 844], [320, 640]]){
    console.log(`\nCelular (${larg})`);
    await d.tamanho(larg, alt, true);
    for (const tema of ["claro", "escuro"]){
      await midia(tema, false); await abrirFora();
      p = await painel();
      ok(p.top === 0 && p.w === larg && p.h === 180 && /ellipse/.test(p.clip) && /50% 0%/.test(p.clip), `${tema}: faixa no topo, 180 px, curva embaixo (${p.w}×${p.h})`);
      const fx = await d.ev(`(() => { const pn = document.querySelector(".auth-painel"); return {marca:pn.querySelector(".wordmark").textContent, frase:(pn.querySelector(".auth-frase") || {}).textContent, msg:__vis(pn.querySelector(".auth-painel-msg")), vis:__vis(pn.querySelector(".auth-frase"))}; })()`);
      ok(fx.marca === "Balcão" && fx.vis && fx.frase === "Entre para ver suas vendas e seu estoque." && !fx.msg, `${tema}: o nome Balcão e a frase do modo Entrar`);
      const m = await d.ev(`(() => { const b = document.querySelector("#f-entrar .btn.primary").getBoundingClientRect(), t = document.querySelector(".auth-troca"), tb = t.getBoundingClientRect();
        return {fundo:Math.round(b.bottom), alto:innerHeight, troca:t.textContent.replace(/\\s+/g, " ").trim(), abaixo:tb.top >= b.bottom, lado:document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          fontes:[...document.querySelectorAll(".auth input")].map(i => getComputedStyle(i).fontSize), alvos:[...document.querySelectorAll(".auth button, .auth input")].filter(__vis).map(e => Math.round(e.getBoundingClientRect().height)),
          ct:[...document.querySelectorAll(".auth-frase, .auth-marca .wordmark, .auth-troca, .auth-troca .link, .auth label")].map(e => __ct(e))}; })()`);
      if (larg === 390) ok(m.fundo <= m.alto, `${tema}: o botão Entrar aparece sem rolar (termina em ${m.fundo} de ${m.alto})`);
      ok(m.troca === "Não tem conta? Criar conta" && m.abaixo, `${tema}: "Não tem conta? Criar conta" embaixo do botão`);
      ok(m.lado, `${tema}: nada passa da largura`);
      ok(m.fontes.every(f => f === "16px"), `${tema}: campos com fonte de 16 px`);
      ok(m.alvos.every(a => a >= 44), `${tema}: botões, links e campos com 44 px ou mais (${Math.min(...m.alvos)})`);
      ok(m.ct.every(c => c >= 4.5), `${tema}: contraste ≥ 4,5 na faixa, nos labels e no link (mín. ${Math.min(...m.ct)})`);
      await d.clicar(".auth-troca .link"); await sleep(500);
      const cr = await d.ev(`(() => { const b = document.querySelector("#f-criar .btn.primary").getBoundingClientRect(); return {fundo:Math.round(b.bottom), alto:innerHeight, frase:document.querySelector(".auth-frase").textContent,
        troca:document.querySelector(".auth-troca").textContent.replace(/\\s+/g, " ").trim(), lado:document.documentElement.scrollWidth <= document.documentElement.clientWidth, foco:document.activeElement && document.activeElement.tagName}; })()`);
      ok(cr.frase === "Controle estoque, vendas e lucro da sua revenda num lugar só." && cr.troca === "Já tem conta? Entrar", `${tema}: Criar conta troca a frase da faixa e o link ("Já tem conta? Entrar")`);
      if (larg === 390) ok(cr.fundo <= cr.alto, `${tema}: o botão Criar conta aparece sem rolar (termina em ${cr.fundo} de ${cr.alto})`);
      ok(cr.lado, `${tema}: Criar conta cabe na largura`);
    }
    // teclado no celular: o link de troca entra na ordem, o botão do painel (escondido) não
    await midia("claro", false); await abrirFora();
    const o = await ordemDoTab(6);
    ok(JSON.stringify(o.map(x => x.nome)) === JSON.stringify(["au-email", "au-senha", "Mostrar", "Esqueci minha senha", "Entrar", "Criar conta"]) && o.every(x => x.anel && x.visivel), `${larg}: Tab passa por todos os campos e botões, com o anel de foco`);
    await d.clicar(".auth-esqueci .link"); await sleep(300);
    p = await painel();
    ok(p.h === 120 && await d.ev(`document.documentElement.scrollWidth <= document.documentElement.clientWidth`), `${larg}: tela curta com a faixa curta (${p.h} px)`);
  }

  // ---------- modo de teste ----------
  console.log("\nModo de teste");
  await d.tamanho(390, 844, true);
  await d.cmd("Page.navigate", {url:h.url + "balcao-teste.html"}); await d.pronto(); await sleep(400); await d.ev(MEDIR);
  const t = await d.ev(`(() => { const b = document.querySelector(".auth-teste"); const s = document.querySelector(".auth form .btn.primary").getBoundingClientRect(); return {aviso:b ? b.textContent : "", vis:__vis(b), criar:!!document.getElementById("f-criar"), fundo:Math.round(s.bottom), alto:innerHeight}; })()`);
  ok(t.vis && /Modo de teste\./.test(t.aviso) && t.criar, "o aviso do modo de teste aparece acima do formulário (sem contas: Criar conta)");
  ok(t.fundo <= t.alto, `com o aviso, o botão principal ainda aparece sem rolar (${t.fundo} de ${t.alto})`);
} catch(e){
  ok(false, "parou: " + (e && e.stack || e));
} finally {
  const code = fim(h);
  await h.fechar();
  process.exit(code);
}
