// Dados: cópia local (funciona sem internet), fila de envio e sincronização com o Firebase.
const Dados = (() => {
  const C = window.CONFIG || {};
  const URL_DB = (C.databaseURL || "").trim().replace(/\/+$/, ""), KEY = (C.apiKey || "").trim();
  const AUTH = C.authURL || "https://identitytoolkit.googleapis.com/v1", TOKEN = C.tokenURL || "https://securetoken.googleapis.com/v1";
  const comServidor = !!(URL_DB && KEY);
  const ler = (k, p) => { try { return JSON.parse(localStorage.getItem(k)) ?? p; } catch { return p; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { api.aoErro("Memória do aparelho cheia: não foi possível guardar."); } };

  let db = ler("db", null) || { lista: window.LISTA_INICIAL || { vtrs: {} }, conferencias: {}, historico: {} };
  let fila = ler("fila", []);               // [{caminho: valor, ...}]
  let sessao = ler("sessao", null);         // {papel, refresh}
  let token = null, vence = 0, renovando = null, enviando = false, conectado = false;
  let fonte = null, tentativa = 0, selecao = null, espera = 2000, tentar = null, salvarT = null;

  const partes = c => c.split("/").filter(Boolean);
  function por(raiz, caminho, valor) {
    const p = partes(caminho), fim = p.pop(); let o = raiz;
    if (valor === null) { for (const k of p) { o = o?.[k]; if (!o) return; } delete o[fim]; return; }
    for (const k of p) o = (o[k] && typeof o[k] === "object") ? o[k] : (o[k] = {});
    o[fim] = valor && typeof valor === "object" ? structuredClone(valor) : valor;
  }
  const reaplicar = () => fila.forEach(m => Object.entries(m).forEach(([c, v]) => por(db, c, v)));
  function salvar() {
    clearTimeout(salvarT);
    salvarT = setTimeout(salvarJa, 150);
  }
  function salvarJa() {
    clearTimeout(salvarT);
    // guarda no aparelho as 60 conferências mais novas de cada viatura; o resto fica no servidor
    if (comServidor) for (const v of [db.conferencias, db.detalhes, db.historico].flatMap(x => Object.values(x || {}))) Object.keys(v).sort().slice(0, -60).forEach(d => delete v[d]);
    gravar("db", db);
  }
  const mudou = () => { salvar(); api.aoMudar(); };

  function escrever(mudancas) {
    Object.entries(mudancas).forEach(([c, v]) => por(db, c, v));
    if (comServidor) { fila.push(mudancas); gravar("fila", fila); }
    mudou(); enviar();
  }

  /* ---- entrada ---- */
  class Recusado extends Error {}
  async function post(url, corpo) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = r.status < 500 && r.status !== 429 ? new Recusado() : new Error(); e.message = j.error?.message || String(r.status); throw e; }
    return j;
  }
  async function entrar(papel, senha) {
    const j = await post(`${AUTH}/accounts:signInWithPassword?key=${KEY}`, { email: papel + "@example.com", password: senha, returnSecureToken: true });
    sessao = { papel, refresh: j.refreshToken }; gravar("sessao", sessao);
    token = j.idToken; vence = Date.now() + (j.expiresIn - 120) * 1000;
    conectar();
  }
  function sair() { sessao = token = null; gravar("sessao", null); desligar(); api.aoMudar(); }
  function pegarToken() {
    if (token && Date.now() < vence) return Promise.resolve(token);
    return renovando ||= post(`${TOKEN}/token?key=${KEY}`, { grant_type: "refresh_token", refresh_token: sessao.refresh })
      .then(j => { token = j.id_token; vence = Date.now() + (j.expires_in - 120) * 1000; sessao.refresh = j.refresh_token; gravar("sessao", sessao); return token; })
      .catch(e => { if (e instanceof Recusado) { sair(); api.aoErro("A senha mudou ou expirou. Entre de novo."); } throw e; })
      .finally(() => renovando = null);
  }

  /* ---- envio ---- */
  const corpo = m => JSON.stringify(Object.fromEntries(Object.entries(m).map(([c, v]) => [remoto(c), v])));
  function lote() { // junta mudanças seguidas; o Firebase recusa caminho pai e filho no mesmo envio
    const m = {}; let n = 0;
    for (const f of fila) {
      const cs = Object.keys(f);
      if (cs.some(c => Object.keys(m).some(k => k !== c && (k.startsWith(c + "/") || c.startsWith(k + "/"))))) break;
      Object.assign(m, f); n++;
    }
    return [m, n];
  }
  async function enviar() {
    if (enviando || !comServidor || !sessao || !fila.length) return;
    enviando = true;
    try {
      while (fila.length) {
        const [m, n] = lote(), t = await pegarToken();
        const r = await fetch(`${URL_DB}/.json?auth=${t}&print=silent`, { method: "PATCH", body: corpo(m) });
        if (r.status === 401 || r.status === 400 || r.status === 403) {
          const txt = await r.text();
          if (/expired|token/i.test(txt) && r.status === 401) { token = null; throw new Error("token"); }
          if (n > 1) { // isola a mudança recusada para não perder as outras
            const [prim] = fila; const r1 = await fetch(`${URL_DB}/.json?auth=${t}&print=silent`, { method: "PATCH", body: corpo(prim) });
            if (!r1.ok && r1.status >= 500) throw new Error("rede");
            if (!r1.ok) api.aoErro("O servidor recusou uma alteração (sem permissão).");
            fila.shift(); gravar("fila", fila); continue;
          }
          api.aoErro("O servidor recusou uma alteração (sem permissão).");
          fila.shift(); gravar("fila", fila); conectar(); continue;
        }
        if (!r.ok) throw new Error("rede");
        fila.splice(0, n); gravar("fila", fila); marca(true); api.aoMudar();
      }
    } catch { marca(false); agendar(); } finally { enviando = false; }
  }

  /* ---- recebimento em tempo real ---- */
  function marca(v) { if (conectado !== v) { conectado = v; api.aoMudar(); } }
  function agendar() { clearTimeout(tentar); tentar = setTimeout(conectar, espera); espera = Math.min(espera * 2, 60000); }
  function desligar() { tentativa++; fonte?.close(); fonte = null; clearTimeout(tentar); marca(false); }
  // No servidor, "dados" guarda a lista e as conferências (c_DATA_VIATURA). Assim cada celular usa uma única
  // conexão, que traz a lista, as alterações em aberto (c_alt_VIATURA), as sugestões (c_ped_VIATURA) e as conferências desde ontem. As mais antigas são buscadas quando alguém abre.
  const remoto = c => c.replace(/^conferencias\/([^/]+)\/([^/]+)/, "dados/c_$2_$1").replace(/^detalhes\/([^/]+)\/([^/]+)/, "dados/c_0_$2_$1").replace(/^alteracoes\/([^/]+)/, "dados/c_alt_$1").replace(/^pedidos\/([^/]+)/, "dados/c_ped_$1").replace(/^lista/, "dados/lista");
  const local = c => c.replace(/^\/+/, "").replace(/^c_(\d{4}-\d\d-\d\d)_([^/]+)/, "conferencias/$2/$1").replace(/^c_alt_([^/]+)/, "alteracoes/$1").replace(/^c_ped_([^/]+)/, "pedidos/$1");
  function ontem() { const d = new Date(); d.setDate(d.getDate() - 1); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); }
  function ouvir(t) {
    const de = ontem(), q = `&orderBy="$key"&startAt="c_${de}"&endAt="lista"`;
    const f = fonte = new EventSource(`${URL_DB}/dados.json?auth=${t}${encodeURI(q)}`), vale = () => fonte === f;
    const chega = e => {
      if (!vale()) return;
      const { path, data } = JSON.parse(e.data);
      if (path === "/" && e.type === "put") {
        for (const v of Object.values(db.conferencias || {})) for (const k of Object.keys(v)) if (k >= de) delete v[k];
        db.alteracoes = {}; db.pedidos = {};
        for (const [k, v] of Object.entries(data || {})) if (k !== "lista") por(db, local(k), v);
        if (data?.lista?.vtrs) db.lista = data.lista;
        else if (sessao?.papel === "admin" && Object.keys(db.lista?.vtrs || {}).length && !fila.some(m => m.lista)) { reaplicar(); escrever({ lista: db.lista }); } // servidor ainda vazio
      } else if (e.type === "patch") Object.entries(data).forEach(([k, v]) => por(db, local(path + "/" + k), v));
      else por(db, local(path), data);
      reaplicar(); espera = 2000; conectado = true; mudou(); enviar();
    };
    f.addEventListener("put", chega); f.addEventListener("patch", chega);
    f.addEventListener("auth_revoked", () => { if (vale()) { token = null; conectar(); } });
    f.addEventListener("cancel", () => { if (vale()) { f.close(); marca(false); api.aoErro("Sem permissão para ler os dados. Confira as regras do Firebase."); } });
    f.onerror = () => { if (!vale()) return; marca(false); if (f.readyState === 2) { token = null; agendar(); } };
    f.onopen = () => vale() && marca(true);
  }
  async function conectar() {
    if (!comServidor || !sessao || document.hidden) return;
    clearTimeout(tentar); const vez = ++tentativa;
    try {
      const t = await pegarToken(); if (vez !== tentativa) return;
      fonte?.close(); ouvir(t); enviar();
    } catch { if (vez !== tentativa) return; marca(false); if (sessao) agendar(); }
  }
  function selecionar(v, d) {
    const s = v + "/" + d; if (s === selecao) return; selecao = s;
    if (d < ontem()) buscar("conferencias/" + s).catch(() => {});
  }
  async function buscar(caminho, consulta = "") {
    if (!comServidor || !sessao) return;
    const r = await fetch(`${URL_DB}/${remoto(caminho)}.json?auth=${await pegarToken()}${encodeURI(consulta)}`);
    if (!r.ok) throw new Error(r.status);
    por(db, caminho, await r.json()); reaplicar(); mudou();
  }
  // em segundo plano o celular libera a conexão para os outros
  document.addEventListener("visibilitychange", () => { if (document.hidden) { salvarJa(); desligar(); } else { espera = 2000; conectar(); } });
  addEventListener("online", () => { espera = 2000; conectar(); });
  addEventListener("offline", () => marca(false));
  addEventListener("pagehide", salvarJa);

  const api = {
    comServidor, escrever, entrar, sair, conectar, selecionar, buscar, salvarJa,
    get db() { return db; }, get papel() { return comServidor ? sessao?.papel : "admin"; },
    get conectado() { return conectado; }, get pendentes() { return fila.length; },
    aoMudar() {}, aoErro() {}
  };
  return api;
})();
