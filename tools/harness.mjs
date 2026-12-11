// Auxiliar dos testes do Balcão: um servidor local que serve o index.html (com nome sem "teste", então o
// app entra no modo nuvem; em /balcao-teste.html, no modo de teste) e um Supabase falso, e um Chrome sem janela dirigido pelo protocolo de depuração.
//
// O Supabase falso tem duas partes:
// - no navegador, o supabase.js do CDN é interceptado e trocado por um cliente falso (FAKE_JS, abaixo);
// - no servidor local, a tabela lojas fica na memória: {dados, versao} por loja. Os dados são gravados
//   com as chaves reordenadas como o jsonb do Postgres faz (pelo tamanho da chave e depois pelos bytes).
// Cada aparelho é um contexto de navegador isolado (localStorage e cookies separados), como um celular
// e um computador. Nada aqui fala com o Supabase de verdade.
//
// Precisa do Node 22+ e do Google Chrome (ou defina a variável CHROME com o caminho do navegador).
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const hoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
export const CONTA = {id:"u1", email:"ana@exemplo.com", nome:"Ana"};

// ---------- resultado ----------
let falhas = 0, oks = 0;
export function ok(cond, msg){ console.log((cond ? "OK    " : "FALHA ") + msg); if (cond) oks++; else falhas++; return !!cond; }
export const contagem = () => ({oks, falhas});

// ---------- jsonb: chaves pelo tamanho, depois pelos bytes ----------
export function jsonb(x){
  if (Array.isArray(x)) return x.map(jsonb);
  if (x && typeof x === "object"){
    const ks = Object.keys(x).filter(k => x[k] !== undefined).sort((a, b) => {
      const la = Buffer.byteLength(a), lb = Buffer.byteLength(b);
      return la - lb || Buffer.compare(Buffer.from(a), Buffer.from(b));
    });
    return Object.fromEntries(ks.map(k => [k, jsonb(x[k])]));
  }
  return x;
}
const clonar = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));

// ---------- cliente falso do Supabase (roda na página) ----------
const FAKE_JS = API => `/* Supabase falso dos testes (tools/harness.mjs) */
(function(){
  const API = ${JSON.stringify(API)};
  const atraso = () => new Promise(r => setTimeout(r, Number(localStorage.getItem("fake.delay") || 0)));
  const sessao = () => { try { return JSON.parse(localStorage.getItem("fake.sessao") || "null"); } catch(e){ return null; } };
  const usuario = u => ({id:u.id, email:u.email, user_metadata:{nome:u.nome || ""}});
  const SEM_REDE = {data:null, error:{message:"TypeError: Failed to fetch"}};
  async function chamar(corpo){
    // "fake.rede" = "fora" simula o aparelho sem internet
    if (localStorage.getItem("fake.rede") === "fora") return SEM_REDE;
    try { const r = await fetch(API, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(corpo)}); return await r.json(); }
    catch(e){ return SEM_REDE; }
  }
  function consulta(tabela){
    const st = {tabela, op:"select", cols:"*", filtros:[], payload:null};
    const rodar = async modo => { await atraso(); const u = sessao(); return chamar({...st, modo, uid: u && u.id}); };
    const b = {
      select(c){ if (st.op === "select") st.cols = c || "*"; return b; },
      eq(c, v){ st.filtros.push([c, v]); return b; },
      insert(p){ st.op = "insert"; st.payload = p; return b; },
      update(p){ st.op = "update"; st.payload = p; return b; },
      maybeSingle(){ return rodar("maybeSingle"); },
      single(){ return rodar("single"); },
      then(ok, err){ return rodar("lista").then(ok, err); }
    };
    return b;
  }
  window.supabase = {createClient(){
    return {
      auth:{
        onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; },
        async getSession(){ await atraso(); const u = sessao(); return {data:{session: u ? {user:usuario(u)} : null}, error:null}; },
        async signInWithPassword({email}){
          const u = {id: email === ${JSON.stringify(CONTA.email)} ? ${JSON.stringify(CONTA.id)} : "u-" + email, email, nome:${JSON.stringify(CONTA.nome)}};
          localStorage.setItem("fake.sessao", JSON.stringify(u)); return {data:{user:usuario(u), session:{user:usuario(u)}}, error:null};
        },
        async signUp(){ return {data:{user:null, session:null}, error:{message:"signups not allowed"}}; },
        async signOut(){ localStorage.removeItem("fake.sessao"); return {error:null}; },
        async resetPasswordForEmail(){ return {error:null}; },
        async updateUser(){ return {error:null}; }
      },
      from(t){ return consulta(t); }
    };
  }};
})();
`;

// a página sempre se acha visível, a não ser que o teste esconda a aba (window.__vis = "hidden")
const VISIBILIDADE = `(() => {
  const get = () => window.__vis || "visible";
  try {
    Object.defineProperty(Document.prototype, "visibilityState", {configurable:true, get});
    Object.defineProperty(Document.prototype, "hidden", {configurable:true, get(){ return get() === "hidden"; }});
  } catch(e){}
})();`;

// ---------- servidor local ----------
const TIPOS = {".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".webmanifest":"application/manifest+json", ".png":"image/png", ".json":"application/json", ".svg":"image/svg+xml", ".css":"text/css"};

function criarServidor(){
  const lojas = new Map();
  const cont = {versao:0, tudo:0, insert:0, update:0};
  const escritas = [];
  function api(c){
    if (c.tabela !== "lojas") return {data:null, error:{message:"tabela desconhecida: " + c.tabela}};
    const id = (c.filtros.find(f => f[0] === "id") || [])[1];
    if (c.op === "select"){
      const cols = String(c.cols).split(",").map(s => s.trim());
      cont[cols.length === 1 && cols[0] === "versao" ? "versao" : "tudo"]++;
      const row = lojas.get(id);
      if (!row || row.id !== c.uid) return {data: c.modo === "lista" ? [] : null, error:null};   // RLS: só a própria loja
      const out = {}; for (const k of cols) out[k] = clonar(row[k]);
      return {data: c.modo === "lista" ? [out] : out, error:null};
    }
    if (c.op === "insert"){
      cont.insert++;
      const p = c.payload;
      if (p.id !== c.uid) return {data:null, error:{code:"42501", message:"new row violates row-level security policy"}};
      if (lojas.has(p.id)) return {data:null, error:{code:"23505", message:"duplicate key value violates unique constraint \"lojas_pkey\""}};
      lojas.set(p.id, {id:p.id, dados:jsonb(p.dados), versao:Number(p.versao) || 1, atualizado_em:new Date().toISOString()});
      escritas.push({op:"insert", t:Date.now(), versao:Number(p.versao) || 1});
      return {data: c.modo === "lista" ? [{versao:Number(p.versao) || 1}] : {versao:Number(p.versao) || 1}, error:null};
    }
    if (c.op === "update"){
      cont.update++;
      const row = lojas.get(id), v = c.filtros.find(f => f[0] === "versao");
      if (!row || row.id !== c.uid || (v && row.versao !== Number(v[1]))) return {data:[], error:null};
      row.dados = jsonb(c.payload.dados); row.versao = Number(c.payload.versao); row.atualizado_em = c.payload.atualizado_em || new Date().toISOString();
      escritas.push({op:"update", t:Date.now(), versao:row.versao});
      return {data:[{versao:row.versao}], error:null};
    }
    return {data:null, error:{message:"operação desconhecida"}};
  }
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    if (req.method === "POST" && u.pathname === "/api/lojas"){
      let corpo = "";
      req.on("data", d => corpo += d);
      req.on("end", () => {
        let r; try { r = api(JSON.parse(corpo)); } catch(e){ r = {data:null, error:{message:String(e)}}; }
        res.writeHead(200, {"Content-Type":"application/json", "Cache-Control":"no-store"}); res.end(JSON.stringify(r));
      });
      return;
    }
    let p = decodeURIComponent(u.pathname);
    if (p === "/") p = "/index.html";
    // o mesmo index.html com "teste" no nome: o app entra no modo de teste (contas só no navegador)
    if (p === "/balcao-teste.html") p = "/index.html";
    const arq = path.resolve(RAIZ, "." + p);
    if (!arq.startsWith(RAIZ + path.sep) || !fs.existsSync(arq) || !fs.statSync(arq).isFile()){ res.writeHead(404); res.end("não achei"); return; }
    res.writeHead(200, {"Content-Type": TIPOS[path.extname(arq)] || "application/octet-stream", "Cache-Control":"no-store"});
    fs.createReadStream(arq).pipe(res);
  });
  return {srv, lojas, cont, escritas};
}

// ---------- Chrome ----------
function acharChrome(){
  if (process.env.CHROME) return process.env.CHROME;
  const c = process.platform === "win32" ? [
    path.join(process.env["PROGRAMFILES"] || "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Microsoft\\Edge\\Application\\msedge.exe")
  ] : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
    : ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  const achado = c.find(x => x && fs.existsSync(x));
  if (!achado) throw new Error("Não achei o Chrome. Defina a variável CHROME com o caminho do navegador.");
  return achado;
}

export async function iniciar(){
  const {srv, lojas, cont, escritas} = criarServidor();
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const fakeJs = Buffer.from(FAKE_JS(url + "api/lojas")).toString("base64");

  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "balcao-chrome-"));
  const chrome = spawn(acharChrome(), ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--remote-debugging-port=0", `--user-data-dir=${perfil}`, "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "--disable-extensions", "about:blank"], {stdio:"ignore"});
  const arqPorta = path.join(perfil, "DevToolsActivePort");
  for (let i = 0; i < 150 && !fs.existsSync(arqPorta); i++) await sleep(100);
  let linhas = [];
  for (let i = 0; i < 50; i++){ linhas = fs.existsSync(arqPorta) ? fs.readFileSync(arqPorta, "utf8").trim().split("\n") : []; if (linhas.length >= 2) break; await sleep(100); }
  if (linhas.length < 2) throw new Error("O Chrome não abriu a porta de depuração.");
  const ws = new WebSocket(`ws://127.0.0.1:${linhas[0].trim()}${linhas[1].trim()}`);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  let n = 0; const pend = new Map(), ouvintes = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)){ const {ok, erro, metodo} = pend.get(m.id); pend.delete(m.id); if (m.error) erro(new Error(metodo + ": " + m.error.message)); else ok(m.result); return; }
    if (m.sessionId && ouvintes.has(m.sessionId)) ouvintes.get(m.sessionId)(m);
  };
  const cmd = (method, params = {}, sessionId) => new Promise((ok, erro) => { const id = ++n; pend.set(id, {ok, erro, metodo:method}); ws.send(JSON.stringify({id, method, params, ...(sessionId ? {sessionId} : {})})); });

  const aparelhos = [];
  // isolado: um contexto de navegador próprio (como outro aparelho). Esses contextos são anônimos para o Chrome,
  // e aí ele não deixa instalar o app; para testar o ícone na tela, use isolado:false (o perfil normal).
  async function aparelho(nome, {largura = 1440, altura = 900, celular = false, isolado = true} = {}){
    const {browserContextId} = isolado ? await cmd("Target.createBrowserContext", {disposeOnDetach:true}) : {};
    const {targetId} = await cmd("Target.createTarget", {url:"about:blank", ...(browserContextId ? {browserContextId} : {})});
    const {sessionId} = await cmd("Target.attachToTarget", {targetId, flatten:true});
    const c = (m, p) => cmd(m, p, sessionId);
    const erros = [];
    ouvintes.set(sessionId, m => {
      if (m.method === "Fetch.requestPaused")
        c("Fetch.fulfillRequest", {requestId:m.params.requestId, responseCode:200, responseHeaders:[{name:"Content-Type", value:"text/javascript"}], body:fakeJs}).catch(() => {});
      if (m.method === "Runtime.exceptionThrown") erros.push("exceção: " + ((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text));
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") erros.push("console.error: " + m.params.args.map(a => a.value ?? a.description).join(" "));
    });
    await c("Runtime.enable"); await c("Page.enable"); await c("DOM.enable");
    await c("Network.enable"); await c("Network.setCacheDisabled", {cacheDisabled:true});
    await c("Fetch.enable", {patterns:[{urlPattern:"*supabase-js*", requestStage:"Request"}]});
    await c("Page.addScriptToEvaluateOnNewDocument", {source:VISIBILIDADE});
    await c("Emulation.setFocusEmulationEnabled", {enabled:true});
    await c("Browser.setDownloadBehavior", {behavior:"deny", ...(browserContextId ? {browserContextId} : {})}).catch(() => {});
    const d = {
      nome, erros, cmd:c, url,
      async tamanho(w, h, cel){ await c("Emulation.setDeviceMetricsOverride", {width:w, height:h, deviceScaleFactor: cel ? 2 : 1, mobile:!!cel}); },
      async ev(expr){
        const r = await c("Runtime.evaluate", {expression:expr, awaitPromise:true, returnByValue:true});
        if (r.exceptionDetails) throw new Error(`[${nome}] ${expr.slice(0, 120)} => ${(r.exceptionDetails.exception || {}).description || r.exceptionDetails.text}`);
        return r.result.value;
      },
      async esperar(expr, ms = 8000){ const t0 = Date.now(); while (Date.now() - t0 < ms){ try { if (await d.ev(expr)) return true; } catch(e){} await sleep(100); } return false; },
      async pronto(ms = 15000){ return d.esperar(`document.readyState === "complete" && !!document.querySelector("#main") && !document.querySelector("#main .loading")`, ms); },
      async abrir(p = ""){ await c("Page.navigate", {url:url + p}); await sleep(200); const r = await d.pronto(); await sleep(250); return r; },
      // sai do Balcão (o que estiver pendente é enviado ao sair) e apaga tudo deste aparelho; com sessao, já fica logado
      async limpar(sessao = true){
        await c("Page.navigate", {url:url + "__vazio"}); await sleep(250);
        await d.ev(`localStorage.clear(); ${sessao ? `localStorage.setItem("fake.sessao", ${JSON.stringify(JSON.stringify(CONTA))});` : ""} true`);
      },
      async recarregar(){ await c("Page.reload", {ignoreCache:true}); await sleep(200); const r = await d.pronto(); await sleep(250); return r; },
      // aciona um data-act como se fosse um botão da tela (o Balcão trata os cliques num ouvinte só)
      act(nome, dados = {}){ return d.ev(`(() => { const b = document.createElement("button"); b.type = "button"; b.dataset.act = ${JSON.stringify(nome)}; Object.assign(b.dataset, ${JSON.stringify(dados)}); b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); return true; })()`); },
      clicar(sel){ return d.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error("não achei " + ${JSON.stringify(sel)}); e.click(); return true; })()`); },
      texto(sel = "#main"){ return d.ev(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ""`); },
      valor(sel, v){ return d.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error("não achei " + ${JSON.stringify(sel)}); e.value = ${JSON.stringify(String(v))}; e.dispatchEvent(new Event("input", {bubbles:true})); return true; })()`); },
      enviar(formId){ return d.ev(`(() => { document.getElementById(${JSON.stringify(formId)}).requestSubmit(); return true; })()`); },
      aba(t){ return d.ev(`(() => { document.querySelector('[data-act="tab"][data-tab="${t}"]').click(); return true; })()`); },
      async esconder(){ await d.ev(`window.__vis = "hidden"; document.dispatchEvent(new Event("visibilitychange")); true`); },
      async mostrar(){ await d.ev(`window.__vis = "visible"; document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); true`); },
      async rede(ligada){ await d.ev(`${ligada ? `localStorage.removeItem("fake.rede")` : `localStorage.setItem("fake.rede", "fora")`}; window.dispatchEvent(new Event(${JSON.stringify(ligada ? "online" : "offline")})); true`); },
      // o que o aparelho guardou (o cache da conta é gravado a cada mudança e a cada sincronização)
      cache(){ return d.ev(`JSON.parse(localStorage.getItem("balcao.nuvem.${CONTA.id}") || "null")`); },
      toasts(){ return d.ev(`[...document.querySelectorAll("#toasts .toast")].map(t => t.textContent)`); },
      async foto(arquivo){ const r = await c("Page.captureScreenshot", {format:"png"}); fs.writeFileSync(arquivo, Buffer.from(r.data, "base64")); },
      async arquivos(sel, lista){ const doc = await c("DOM.getDocument", {depth:-1}); const q = await c("DOM.querySelector", {nodeId:doc.root.nodeId, selector:sel}); await c("DOM.setFileInputFiles", {nodeId:q.nodeId, files:lista}); }
    };
    await d.tamanho(largura, altura, celular);
    aparelhos.push(d);
    return d;
  }

  return {
    url, lojas, cont, escritas, aparelho, aparelhos, cmd,
    zerarContagem(){ for (const k of Object.keys(cont)) cont[k] = 0; escritas.length = 0; },
    loja(id = CONTA.id){ const r = lojas.get(id); return r ? clonar(r) : null; },
    // troca os dados de uma loja no "servidor" (como se outro aparelho tivesse salvo)
    definirLoja(dados, id = CONTA.id){ const r = lojas.get(id); lojas.set(id, {id, dados:jsonb(clonar(dados)), versao:r ? r.versao + 1 : 1, atualizado_em:new Date().toISOString()}); },
    apagarLoja(id = CONTA.id){ lojas.delete(id); },
    async fechar(){
      try { await cmd("Browser.close"); } catch(e){}
      try { ws.close(); } catch(e){}
      await sleep(300);
      try { chrome.kill(); } catch(e){}
      srv.close();
      for (let i = 0; i < 10; i++){ try { fs.rmSync(perfil, {recursive:true, force:true}); break; } catch(e){ await sleep(300); } }
    }
  };
}

// encerra o teste: erros do console de todos os aparelhos contam como falha
export function fim(h){
  const errs = h.aparelhos.flatMap(a => a.erros.map(e => `[${a.nome}] ${e}`));
  ok(errs.length === 0, "nenhum erro no console" + (errs.length ? ":\n  " + errs.join("\n  ") : ""));
  const {oks, falhas} = contagem();
  console.log(`\n${oks} ok, ${falhas} falha(s)` + (falhas ? "" : " · TUDO OK"));
  return falhas ? 1 : 0;
}
