"use strict";
const $ = s => document.querySelector(s), tela = $("#tela"), dlg = $("#dlg");
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const App = window.Android;              // ponte com o Android (não existe no navegador)
const hoje = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); };
const dataBR = d => d.split("-").reverse().join("/");
const novoId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const ord = o => Object.entries(o || {}).filter(([, x]) => x && x.nome !== undefined || x && x.n !== undefined).sort((a, b) => (a[1].o || 0) - (b[1].o || 0) || (a[0] < b[0] ? -1 : 1));
const guarda = { ler(k, p) { try { return JSON.parse(localStorage.getItem(k)) ?? p; } catch { return p; } }, por(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

const E = Object.assign({ tela: "servico", vtr: "", data: hoje(), dia: hoje(), comp: "", aba: "sel" }, guarda.ler("tela", {}));
E.busca = ""; E.vtrL = ""; E.hist = ""; E.abaH = "ver";
if (E.dia !== hoje()) { E.data = E.dia = hoje(); E.tela = "servico"; }
let adiada = false, versao = null;

/* ---- consultas ---- */
const vtrs = () => ord(Dados.db.lista?.vtrs);
const vtr = () => Dados.db.lista?.vtrs?.[E.vtr];
const conf = () => Dados.db.conferencias?.[E.vtr]?.[E.data] || {};
const curto = n => n.replace(/^COMPARTIMENTO (DA |DO )?/i, "");
const mal = (it, m) => m && (m.q < it.q || !!m.obs);
function conta(c, k = conf()) {
  const r = { t: 0, v: 0, m: 0 };
  for (const [id, it] of ord(c.itens)) { const m = k.itens?.[id]; r.t++; if (m) r.v++; if (mal(it, m)) r.m++; }
  return r;
}
function total() { return ord(vtr()?.comps).reduce((s, [, c]) => { const r = conta(c); s.t += r.t; s.v += r.v; s.m += r.m; return s; }, { t: 0, v: 0, m: 0 }); }
const raizC = () => `conferencias/${E.vtr}/${E.data}/`;
const GRUPOS = ["ALFA", "BRAVO", "CHARLIE", "DELTA"];
const MAX_REAB = 5;                       // quantas vezes um checklist finalizado pode ser reaberto no mesmo dia
const passado = () => E.data !== hoje();  // só o checklist de hoje pode ser alterado
const trava = () => passado() || !!conf().fim;
const presa = () => { if (!trava()) return false; toast(passado() ? "Só o checklist de hoje pode ser alterado." : "Checklist finalizado. Reabra na tela Serviço."); render(); return true; };
function sumario(o, dv = 0, dm = 0, cmt = conf().cmt, grupo = conf().grupo) { const t = total(), p = `historico/${E.vtr}/${E.data}/`; o[p + "vtr"] = vtr().nome; o[p + "cmt"] = cmt || null; o[p + "grupo"] = grupo || null; o[p + "ps"] = [...new Set([...pessoas(conf()), quem()])].filter(Boolean).join(", ") || null; o[p + "t"] = t.t; o[p + "v"] = t.v + dv; o[p + "m"] = t.m + dm; return o; }
const gravaC = m => { const o = marcaUlt({ [raizC() + "atualizado"]: Date.now() }); for (const k in m) o[raizC() + k] = m[k]; Dados.escrever(sumario(o, 0, 0, "cmt" in m ? m.cmt : conf().cmt, "grupo" in m ? m.grupo : conf().grupo)); };

/* ---- quem está fazendo o checklist: vale para este aparelho e só no dia ---- */
const quem = () => E.quemDia === hoje() ? E.quem || "" : "";
const setQuem = n => { E.quem = n.replace(/\s+/g, " ").trim().slice(0, 60); E.quemDia = hoje(); };
const hora = t => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const registros = k => Object.values(k?.log || {}).sort((a, b) => a.h - b.h);
const pessoas = k => [...new Set([...Object.values(k?.itens || {}).sort((a, b) => (a.h || 0) - (b.h || 0)).map(m => m.p), ...registros(k).map(l => l.p)].filter(Boolean))];
const conhecidos = () => [...new Set([E.quem, ...Object.values(Dados.db.conferencias || {}).flatMap(v => Object.values(v).flatMap(pessoas))].filter(Boolean))];
const campoNome = (v, dica) => `<label>${dica}<input id="fp" list="ps" autocomplete="off" required maxlength="60" placeholder="Posto e nome de guerra" value="${esc(v)}"></label><datalist id="ps">${conhecidos().map(n => `<option value="${esc(n)}">`).join("")}</datalist>`;
function comNome(fn) { // pede a identificação antes de continuar
  if (quem()) return true;
  janela(`<h2>Identifique-se</h2><p>Seu nome fica registrado nos materiais que você conferir.</p>${campoNome("", "Quem está fazendo o checklist")}${pes("Continuar")}`, () => { if (!$("#fp").value.trim()) return false; setQuem($("#fp").value); render(); setTimeout(fn); });
  return false;
}
const nomesCmt = () => [...new Set(Object.values(Dados.db.conferencias || {}).flatMap(v => Object.values(v).map(c => c?.cmt)).filter(Boolean))].map(n => `<option value="${esc(n)}">`).join("");
function comCmt(fn) { // ninguém marca material sem o comandante informado; pede junto o nome de quem confere, se faltar
  if (trava() || conf().cmt) return comNome(fn);
  const alvo = raizC(), sem = !quem();
  janela(`<h2>Informe o comandante</h2><p>O comandante é obrigatório para fazer o checklist.</p><label>Comandante<input id="fcmt" list="fcmts" autocomplete="off" required maxlength="60" placeholder="Posto e nome de guerra"></label><datalist id="fcmts">${nomesCmt()}</datalist>${sem ? campoNome("", "Quem está fazendo o checklist") : ""}${pes("Continuar")}`, () => {
    const c = $("#fcmt").value.trim(); if (!c || sem && !$("#fp").value.trim()) return false;
    if (sem) setQuem($("#fp").value);
    if (raizC() !== alvo || presa()) return;
    if (!conf().cmt) gravaC({ cmt: c }); // outra pessoa pode ter informado enquanto a janela estava aberta
    render(); setTimeout(fn); });
  return false;
}
// ao abrir os materiais para começar, já pergunta o comandante; cancelar deixa só consultar
const pedeCmt = () => { if (!dlg.open && !trava() && !conf().cmt && ord(vtr()?.comps).length) comCmt(() => {}); };
/* ---- última atualização: hora e nome de quem mexeu por último ---- */
const marcaUlt = o => { o[raizC() + "ult"] = { h: Date.now(), ...(quem() ? { p: quem() } : {}) }; return o; };
function ultima(k = conf()) {
  const u = [k.ult, ...Object.values(k.itens || {}), ...registros(k)].filter(x => x?.h).sort((a, b) => b.h - a.h)[0];
  return k.atualizado > (u?.h || 0) + 2000 ? { h: k.atualizado } : u; // versões antigas não guardam o nome em toda mudança
}
const linhaUlt = () => { const u = ultima(); return u ? `<p class="mut ult">Última atualização: <b>${hora(u.h)}</b>${u.p ? `, por <b>${esc(u.p)}</b>` : ""}</p>` : ""; };
// o botão Finalizar aparece só no aparelho que está marcando ou alterando esta conferência
const chaveEdicao = (n = conf().reab || 0) => `${E.vtr}/${E.data}/${n}`;
const editando = () => !!quem() && E.edit === chaveEdicao();
/* ---- quem está utilizando a conferência agora ----
   O aparelho que marca ou reabre assume o uso e avisa a cada minuto. Sem aviso por 3 minutos, o uso é liberado,
   para um celular sem bateria não travar os outros. O tempo é contado aqui, então relógios diferentes não atrapalham. */
const USO_MAX = 3 * 60e3;
const aparelho = guarda.ler("aparelho", "") || (() => { const d = novoId("d"); guarda.por("aparelho", d); return d; })();
let usoVisto = { chave: "", ate: 0 };
function usoOutro() {
  const u = conf().uso; if (!u || u.d === aparelho || passado()) return null;
  const chave = raizC() + u.d + u.h;
  if (usoVisto.chave !== chave) { const nova = usoVisto.chave.startsWith(raizC()); usoVisto = { chave, ate: Date.now() + (nova || Math.abs(Date.now() - u.h) < USO_MAX ? USO_MAX : 0) }; }
  return Date.now() < usoVisto.ate ? u : null;
}
const ocupada = () => { const u = usoOutro(); if (!u) return false; toast(`${u.p} está utilizando a conferência agora.`); render(); return true; };
const assume = o => { if (!usoOutro()) o[raizC() + "uso"] = { p: quem(), d: aparelho, h: Date.now() }; return o; };
const avisoUso = () => { const u = usoOutro(); return u && !trava() ? `<p class="uso"><b>${esc(u.p)}</b> está fazendo a conferência agora. Só essa pessoa pode finalizar.</p>` : ""; };
/* ---- checklist de hoje aberto há mais de 30 minutos: avisa uma vez em cada celular com o app na tela ----
   O tempo conta da primeira marcação; reabrir recomeça a contagem. */
const PRAZO = 30 * 60e3;
const inicio = k => k?.ini || Math.min(...Object.values(k?.itens || {}).map(m => m.h).filter(Boolean));
const atrasado = k => !!k && !k.fim && Date.now() - inicio(k) >= PRAZO;
const linhaAtraso = () => !passado() && atrasado(conf()) ? `<p class="uso atraso">⏰ Checklist aberto desde <b>${hora(inicio(conf()))}</b> e ainda não finalizado.</p>` : "";
function lembrar() {
  if (dlg.open || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return; // não interrompe quem está digitando
  if (Dados.comServidor && !Dados.conectado && !editando()) return;                      // sem rede, outro celular já pode ter finalizado
  const d = hoje(), g = guarda.ler("lembrou", {}), vistos = g.d === d ? g.v : [];
  for (const [id, v] of vtrs()) {
    const k = Dados.db.conferencias?.[id]?.[d]; if (!atrasado(k)) continue;
    const chave = `${id}/${k.reab || 0}`; if (vistos.includes(chave)) continue;
    guarda.por("lembrou", { d, v: [...vistos, chave] });
    const t = ord(v.comps).reduce((n, [, c]) => { const x = conta(c, k); return n + x.t - x.v; }, 0), p = k.uso?.p || ultima(k)?.p;
    render();
    janela(`<h2>⏰ Checklist não finalizado</h2><p>O checklist de <b>${esc(v.nome)}</b> começou às <b>${hora(inicio(k))}</b> e ainda não foi finalizado.</p><p>${t ? `Falta verificar ${t} ${t > 1 ? "materiais" : "material"}.` : "Todos os materiais já foram verificados. Só falta finalizar."}${p ? ` Quem está fazendo: <b>${esc(p)}</b>.` : ""}</p><div class="pes"><button type="button" data-x>Fechar</button><button class="pri" value="ok">Ver checklist</button></div>`, () => { E.vtr = id; E.data = E.dia = d; ir("servico"); });
    return;
  }
}
/* Notificação do Android, marcada no celular de quem está fazendo a conferência: chega com o app fechado e sem internet.
   Precisa do APK que tem a função "lembrete"; no iPhone e nos APKs antigos fica só o aviso na tela. */
function notificar() {
  if (!App?.lembrete || !Dados.papel) return;
  const g = guarda.ler("alarmes", {}), d = hoje(); let mudou = false;
  for (const [id, v] of vtrs()) {
    const k = Dados.db.conferencias?.[id]?.[d], chave = id + "/" + d, t = inicio(k) + PRAZO;
    if (!k || k.fim || k.uso?.d !== aparelho || !Number.isFinite(t) || g[chave] === t || t <= Date.now()) continue;
    App.lembrete(chave, t, "Checklist não finalizado", `O checklist de ${v.nome} foi aberto às ${hora(t - PRAZO)} e ainda não foi finalizado. Toque para abrir.`); g[chave] = t; mudou = true;
  }
  for (const chave in g) {
    const [id, dia] = chave.split("/"), k = Dados.db.conferencias?.[id]?.[dia];
    if (dia === d && k && !k.fim && k.uso?.d === aparelho && Number.isFinite(inicio(k))) continue;
    App.cancelarLembrete(chave); delete g[chave]; mudou = true;
  }
  if (mudou) guarda.por("alarmes", g);
}
let usoAntes = "";
setInterval(() => {
  if (document.hidden || !Dados.papel || !E.vtr) return;
  if (editando() && !trava() && !usoOutro() && (Dados.conectado || !Dados.comServidor) && Date.now() - (conf().uso?.d === aparelho ? conf().uso.h : 0) > 55e3) Dados.escrever(assume({}));
  const a = usoOutro()?.p || ""; if (a !== usoAntes) render();
  lembrar();
}, 10e3);
const estado = (it, m) => !m ? "não verificado" : `${m.q}${m.q !== it.q ? " de " + it.q : ""}${m.obs ? ", " + m.obs : ""}`;
const linhaLog = l => l.t === "reab" ? "Reabriu o checklist" : l.t === "fim" ? "Finalizou o checklist" : `${l.n}: de "${l.de}" para "${l.para}"`;

/* ---- alterações em aberto: valem de um checklist para o outro até alguém marcar o material como completo ---- */
function abertas() {
  const n = Dados.db.alteracoes?.[E.vtr]; if (n) return n;
  const r = {}, cs = Object.entries(Dados.db.conferencias?.[E.vtr] || {}).sort((a, b) => a[0] < b[0] ? -1 : 1); // versões antigas não guardavam
  for (const [, c] of ord(vtr()?.comps)) for (const [id, it] of ord(c.itens)) for (const [d, k] of cs) {
    const m = k?.itens?.[id]; if (!m) continue; if (mal(it, m)) r[id] = nova(it, m, d, k.cmt, r[id]); else delete r[id];
  }
  return r;
}
function nova(it, m, d, cmt, ant) { const x = { q: m.q, e: it.q, d, desde: ant?.desde || ant?.d || d }; if (m.p) x.p = m.p; if (m.obs) x.obs = m.obs; if (cmt) x.cmt = cmt; return x; }
const alt = id => { const a = abertas()[id]; return a && a.d && a.d <= E.data ? a : null; };
function gravaItem(it, id, m) {
  if (presa() || !quem()) return false;
  if (m) m = { ...m, p: quem(), h: Date.now() };
  E.edit = chaveEdicao();
  const k = conf().itens?.[id], todas = abertas(), at = todas[id], ant = k ? k.a : at && at.d <= E.data ? at : null, o = {}, p = `alteracoes/${E.vtr}/`;
  if (!Dados.db.alteracoes?.[E.vtr]) for (const i in todas) o[p + i] = todas[i];
  if (!at || at.d <= E.data) o[p + id] = !m ? ant || null : mal(it, m) ? nova(it, m, E.data, conf().cmt, ant) : null;
  o[p + "atualizado"] = o[raizC() + "atualizado"] = Date.now();
  o[raizC() + "itens/" + id] = m ? { ...m, ...(ant ? { a: ant } : {}) } : null;
  // mudança no que já estava marcado (ou depois de reabrir) fica registrada
  if ((k || m) && (conf().reab || k && (k.p !== quem() || mal(it, k)))) o[raizC() + "log/" + novoId("g")] = { t: "mud", h: Date.now(), p: quem(), n: it.n, de: estado(it, k), para: estado(it, m) };
  if (m && !Number.isFinite(inicio(conf()))) o[raizC() + "ini"] = m.h;
  assume(marcaUlt(o));
  Dados.escrever(sumario(o, (m ? 1 : 0) - (k ? 1 : 0), (mal(it, m) ? 1 : 0) - (mal(it, k) ? 1 : 0)));
}
const txtAlt = a => `Previsto ${a.e}, encontrado ${a.q}${a.obs ? ". " + a.obs : ""}`;
const listaAbertas = () => ord(vtr()?.comps).flatMap(([cid, c]) => ord(c.itens).filter(([id]) => alt(id)).map(([id, it]) => ({ cid, c, id, it, a: alt(id) })));

/* ---- telas ---- */
function telaServico() {
  const k = conf(), t = total();
  const bt = ([id, c]) => { const r = conta(c), p = r.t ? r.v / r.t * 100 : 0, na = ord(c.itens).filter(([i]) => alt(i)).length;
    return `<button data-a="abrir" data-id="${esc(id)}" class="${na || r.m ? "mal" : r.t && r.v === r.t ? "fim" : ""}" aria-label="${esc(c.nome)}: ${r.v} de ${r.t}${na ? `, ${na} com alteração` : ""}"><i style="height:${p}%"></i><b>${esc(rotulo(c))}</b><span>${r.v}/${r.t}</span>${na ? `<em>⚠ ${na}</em>` : ""}</button>`; };
  const cs = ord(vtr()?.comps), ab = listaAbertas();
  return `<div class="duas cg"><label>Comandante${trava() || k.cmt ? "" : ` <span class="zero">(obrigatório)</span>`}<input id="cmt" list="cmts" autocomplete="off" required placeholder="Posto e nome de guerra" value="${esc(k.cmt)}" ${trava() ? "disabled" : ""}></label>
  <label>Grupo<select id="grupo" ${trava() ? "disabled" : ""}><option value="">Escolher</option>${GRUPOS.map(g => `<option ${g === k.grupo ? "selected" : ""}>${g}</option>`).join("")}</select></label></div>
  <datalist id="cmts">${nomesCmt()}</datalist>
  ${trava() ? "" : `<label>Quem está fazendo o checklist<input id="quem" list="ps" autocomplete="off" maxlength="60" placeholder="Posto e nome de guerra" value="${esc(quem())}"></label><datalist id="ps">${conhecidos().map(n => `<option value="${esc(n)}">`).join("")}</datalist>`}
  ${pessoas(k).length ? `<p class="mut conf">Conferido por: <b>${esc(pessoas(k).join(", "))}</b></p>` : ""}
  <div class="duas"><label>Data<input id="data" type="date" max="${hoje()}" value="${esc(E.data)}"></label>
  <label>VTR<select id="vtr">${vtrs().map(([id, v]) => `<option value="${esc(id)}" ${id === E.vtr ? "selected" : ""}>${esc(v.nome)}</option>`).join("")}</select></label></div>
  ${passado() ? `<p class="so">Checklist de ${dataBR(E.data)}: só consulta. <button data-a="hoje">Ir para hoje</button></p>` : ""}${linhaAtraso()}${avisoUso()}<h2>${k.fim ? "Conferência finalizada" : t.t ? `${t.v} de ${t.t} materiais verificados` : "Ainda sem materiais"}</h2>
  <p class="mut">${t.m ? `${t.m} com alteração. ` : ""}${t.t ? "Toque no compartimento para conferir." : `A lista de ${esc(vtr()?.nome)} ainda não foi cadastrada. ${Dados.papel === "admin" ? "Cadastre na tela Lista." : "O administrador precisa cadastrar."}`}</p>${linhaUlt()}
  
  <div class="vtr"${cs.length ? "" : " hidden"}>${["C", "D", "S", "E", "T"].map(l => `<div class="${l}">${cs.filter(([, c]) => (c.lado || "S") === l).map(bt).join("")}</div>`).join("")}</div>
  ${ab.length ? `<div class="abertas"><h3>⚠ ${ab.length} ${ab.length > 1 ? "materiais" : "material"} com alteração</h3>${ab.map(x => `<button data-a="abrir" data-id="${esc(x.cid)}" data-alt="${esc(x.id)}"><b>${esc(x.it.n)}</b><span>${esc(rotulo(x.c))} · ${esc(txtAlt(x.a))}</span><span>Desde ${esc(dataBR(x.a.desde || x.a.d))}${x.a.p || x.a.cmt ? ", registrado por " + esc(x.a.p || x.a.cmt) : ""}</span></button>`).join("")}</div>` : ""}
  ${k.fim ? `<button class="pri largo" data-a="verrel">Ver relatório</button>${passado() ? "" : (k.reab || 0) < MAX_REAB ? `<button class="largo" data-a="reabrir">Reabrir para alterar</button><p class="mut">Pode reabrir mais ${MAX_REAB - (k.reab || 0)} ${MAX_REAB - (k.reab || 0) > 1 ? "vezes" : "vez"} hoje.</p>` : `<p class="zero">Limite de ${MAX_REAB} reaberturas do dia atingido.</p>`}`
          : passado() ? "" : editando() && !usoOutro() ? `<button class="pri largo" data-a="finalizar">Finalizar conferência</button>` : usoOutro() ? "" : `<p class="so">${t.v ? `Conferência em andamento${pessoas(k).length ? " por " + esc(pessoas(k).join(", ")) : ""}. ` : ""}O botão de finalizar aparece para quem estiver marcando os materiais.</p>`}<p class="lema"><img src="icone.png" alt="">Caserna do Dragão</p>`;
}
const telaVazia = () => `<div class="vazio"><h2>A lista ainda não está no servidor</h2><p>${Dados.papel === "admin" ? "Abra a tela Lista e toque em Importar lista." : "O administrador precisa importar a lista. Ela aparece aqui sozinha."}</p></div>`;
const rotulo = c => { const s = curto(c.nome), m = { DIREITO: "Dir.", ESQUERDO: "Esq.", MENOR: "menor", CABINE: "Cabine", TRASEIRO: "Tras.", SUPERIOR: "Superior" }; return s.split(" ").map(w => m[w.toUpperCase()] || w).join(" "); };

const qtd = (q, e) => `<span class="q">${esc(q)}<i>${q === e ? "qtd." : "de " + esc(e)}</i></span>`;
function linha(id, it, m, cid, fim) {
  const ruim = mal(it, m), det = [], a = !m && alt(id), av = ruim ? alt(id) : null;
  if (it.obs) det.push(esc(it.obs));
  if (!m && !it.q) det.push('<span class="zero">Zerado na lista</span>');
  if (a) det.push(esc(txtAlt(a)) + (a.p || a.cmt ? `. Registrado por ${esc(a.p || a.cmt)}` : ""));
  if (m && !ruim && m.a) det.push("Alteração resolvida nesta conferência");
  if (m && m.q !== it.q) det.push(`Previsto ${it.q}, encontrado ${m.q}`);
  if (m?.obs) det.push(esc(m.obs));
  if (m?.p) det.push(`Por ${esc(m.p)}${m.h ? " às " + hora(m.h) : ""}`);
  if (E.busca) det.push(esc(Dados.db.lista.vtrs[E.vtr].comps[cid].nome));
  const at = `data-c="${esc(cid)}" data-id="${esc(id)}" ${fim ? "disabled" : ""}`;
  return `<div class="item ${m ? ruim ? "mal" : "ok" : a ? "mal" : ""}" data-item="${esc(id)}">${m ? `<span class="cx on" role="img" aria-label="Verificado">${ruim ? "!" : "✓"}</span>` : `<button class="cx" data-a="${a ? "alterar" : "marcar"}" aria-label="Marcar ${esc(it.n)} como verificado" ${at}></button>`}<div class="toca"><span class="nm">${esc(it.n)}${ruim || a ? `<strong class="selo">⚠ Com alteração${(a || av)?.desde && (a || av).desde !== E.data ? " desde " + dataBR((a || av).desde) : ""}</strong>` : ""}${det.map(d => `<small>${d}</small>`).join("")}</span>${qtd(m ? m.q : it.q, it.q)}</div>
  <button class="lado" data-a="${m ? "voltar" : "alterar"}" ${at}>${m ? "Desfazer" : a ? "Conferir" : "Alteração"}</button></div>`;
}
function telaMateriais() {
  const cs = ord(vtr()?.comps), k = conf();
  if (!cs.length) return `<p class="vazio">A lista de ${esc(vtr()?.nome)} ainda não foi cadastrada.</p>`;
  if (!cs.some(([id]) => id === E.comp)) E.comp = cs[0][0];
  return `<input id="busca" type="search" placeholder="Procurar material na viatura" aria-label="Procurar material" value="${esc(E.busca)}" style="width:100%;margin-bottom:10px"><div id="lst">${listas(cs, k)}</div>`;
}
function listas(cs = ord(vtr()?.comps), k = conf()) {
  const nu = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), b = nu(E.busca.trim());
  const usa = b ? cs : cs.filter(([id]) => id === E.comp);
  const L = { s: [], v: [] }; const n = { s: 0, v: 0 }, g = { s: null, v: null };
  for (const [cid, c] of usa) for (const [id, it] of ord(c.itens)) {
    if (b && !nu(it.n).includes(b)) continue;
    const m = k.itens?.[id], x = m ? "v" : "s", gr = it.g || "";
    if (!b && gr !== g[x]) { if (gr) L[x].push(`<h3 class="grupo">${esc(gr)}</h3>`); g[x] = gr; }
    L[x].push(linha(id, it, m, cid, trava())); n[x]++;
  }
  const i = cs.findIndex(([id]) => id === E.comp), prox = cs[i + 1];
  const cheio = !n.s && n.v;
  return `${b ? "" : `<div class="chips">${cs.map(([id, c]) => { const r = conta(c); return `<button data-a="comp" data-id="${esc(id)}" aria-pressed="${id === E.comp}" class="${r.t && r.v === r.t ? "fim" : ""}">${esc(rotulo(c))}</button>`; }).join("")}</div><h2>${esc(cs[i][1].nome)}</h2>`}
  ${passado() ? `<p class="so">Checklist de ${dataBR(E.data)}: só consulta.</p>` : k.fim ? `<p class="so">Conferência finalizada. Para mudar algo, reabra na tela Serviço.</p>` : ""}
  ${avisoUso()}${linhaUlt()}
  <div class="abas" role="tablist"><button role="tab" data-a="aba" data-id="sel" aria-selected="${E.aba === "sel"}">A verificar (${n.s})</button><button role="tab" class="v" data-a="aba" data-id="ver" aria-selected="${E.aba === "ver"}">Verificados (${n.v})</button></div>
  <div class="cols"><section class="${E.aba === "sel" ? "on" : ""}">${L.s.join("") || `<div class="vazio">${cheio ? "Tudo verificado aqui." : "Nenhum material encontrado."}${cheio && prox && !b ? `<br><button class="pri" style="margin-top:12px" data-a="comp" data-id="${esc(prox[0])}">Ir para ${esc(rotulo(prox[1]))}</button>` : ""}</div>`}</section>
  <section class="${E.aba === "ver" ? "on" : ""}">${L.v.join("") || `<div class="vazio">Toque na caixinha de um material na aba A verificar e ele passa para cá.</div>`}</section></div>`;
}
function telaHistorico() {
  if (E.hist) return telaDetalhe(E.hist);
  const h = Object.entries(Dados.db.historico?.[E.vtr] || {}).sort((a, b) => a[0] < b[0] ? 1 : -1);
  return `<h1>Histórico</h1><p class="mut">${esc(vtr()?.nome)}, últimas conferências. Toque em uma para ver os itens.</p>` + (h.map(([d, x]) =>
    `<button class="cartao" data-a="detalhe" data-id="${esc(d)}"><b>${esc(dataBR(d))}${x.grupo ? " · " + esc(x.grupo) : ""}</b>${x.fim ? "" : `<strong class="selo">${d === hoje() ? "Em andamento" : "Não finalizada"}</strong>`}Comandante: ${esc(x.cmt || "não informado")}<br>${x.ps ? `Conferido por: ${esc(x.ps)}<br>` : ""}<span class="mut">${x.v} de ${x.t} verificados, ${x.m ? x.m + " com alteração" : "sem alteração"}</span></button>`).join("") || `<p class="vazio">Nenhuma conferência feita ainda.</p>`);
}
/* ---- sugestões da guarnição para a lista ---- */
const TIPOS = { add: "Adicionar material", tirar: "Retirar material", obs: "Observação" };
const pedidos = () => vtrs().filter(([v]) => Dados.papel === "admin" || v === E.vtr).flatMap(([v, x]) => Object.entries(Dados.db.pedidos?.[v] || {}).filter(([, p]) => p?.t).map(([id, p]) => ({ v, id, nome: x.nome, ...p }))).sort((a, b) => b.h - a.h);
const quando = t => `${new Date(t).toLocaleDateString("pt-BR")} às ${hora(t)}`;
function telaSugestoes() {
  const adm = Dados.papel === "admin", ps = pedidos(), pend = ps.filter(p => !p.s), fim = ps.filter(p => p.s).slice(0, 30);
  const card = p => `<div class="ped"><strong class="tipo ${p.t}">${TIPOS[p.t]}</strong>${adm && vtrs().length > 1 ? `<span class="mut"> ${esc(p.nome)}</span>` : ""}
    <b>${p.n ? esc(p.n) : ""}${p.t === "add" ? ` (quantidade ${esc(p.q)})` : ""}</b>${p.cn ? `<span class="mut">${esc(p.cn)}</span>` : ""}${p.txt ? `<p>${esc(p.txt)}</p>` : ""}
    <span class="mut">${esc(p.p)}, ${quando(p.h)}</span>${p.s ? `<span class="res ${p.s}">${p.s === "ok" ? (p.t === "obs" ? "Lida" : "Aceita") : "Recusada"} em ${quando(p.hs)}</span>`
    : adm ? `<div class="pes2"><button data-a="pedNao" data-v="${esc(p.v)}" data-id="${esc(p.id)}">Recusar</button><button class="pri" data-a="pedSim" data-v="${esc(p.v)}" data-id="${esc(p.id)}">${p.t === "obs" ? "Marcar como lida" : "Aceitar"}</button></div>`
    : p.p === quem() ? `<button data-a="pedDel" data-v="${esc(p.v)}" data-id="${esc(p.id)}">Cancelar sugestão</button>` : ""}</div>`;
  return `<h1>Sugestões</h1><p class="mut">${esc(vtr()?.nome)}. Peça para incluir ou retirar um material, ou deixe uma observação. O administrador decide.</p>
  <div class="tres">${Object.entries({ add: "Adicionar", tirar: "Retirar", obs: "Observação" }).map(([k, n]) => `<button data-a="pedir" data-id="${k}">${n}</button>`).join("")}</div>
  <h2 class="tit">Aguardando (${pend.length})</h2>${pend.map(card).join("") || `<p class="mut">Nenhuma sugestão aguardando.</p>`}
  ${fim.length ? `<h2 class="tit">Respondidas</h2>${fim.map(card).join("")}` : ""}`;
}
function telaDetalhe(d) {
  const h = Dados.db.historico?.[E.vtr]?.[d]; if (!h) { E.hist = ""; return telaHistorico(); }
  const x = detalhe(d), pc = a => { const g = new Map(); for (const i of a) g.has(i.c) ? g.get(i.c).push(i) : g.set(i.c, [i]); return [...g]; };
  const li = (i, cl) => `<div class="item ${cl}"><div class="toca"><span class="nm">${esc(i.n)}${cl === "mal" ? `<strong class="selo">⚠ Com alteração${i.desde && i.desde !== d ? " desde " + esc(dataBR(i.desde)) : ""}</strong><small>Previsto ${esc(i.e)}, encontrado ${esc(i.q)}</small>` : ""}${i.obs ? `<small>${esc(i.obs)}</small>` : ""}${i.p ? `<small>Por ${esc(i.p)}${i.h ? " às " + hora(i.h) : ""}</small>` : ""}${cl === "ok" && !i.e && !i.q ? "<small>Zerado na lista</small>" : ""}${cl === "fora" && i.desde ? `<strong class="selo">⚠ Alteração desde ${esc(dataBR(i.desde))}</strong>` : ""}</span>${qtd(cl === "fora" ? i.e : i.q, i.e)}</div></div>`;
  const gr = (a, cl) => pc(a).map(([c, is]) => `<h3 class="grupo">${esc(c)} (${is.length})</h3>${is.map(i => li(i, cl)).join("")}`).join("");
  const alts = x.alt || [], feitos = [...(x.ok || []), ...(x.zer || [])], fora = x.pend || [], nv = x.falta ? h.v : alts.length + feitos.length, nf = x.falta ? h.t - h.v : fora.length;
  return `<button data-a="volta">‹ Histórico</button><h1 style="margin-top:14px">${esc(dataBR(d))}</h1>
  <p>${esc(h.vtr || vtr()?.nome)}<br>Grupo de serviço: <b>${esc(h.grupo || "não informado")}</b><br>Comandante: <b>${esc(h.cmt || "não informado")}</b><br>${h.ps ? `Conferido por: <b>${esc(h.ps)}</b><br>` : ""}<span class="mut">${!h.fim ? (d === hoje() ? "Em andamento" : "Não finalizada") : `Finalizada às ${new Date(h.fim).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} de ${new Date(h.fim).toLocaleDateString("pt-BR")}`}</span></p>
  <button class="largo" data-a="rel" data-id="${esc(d)}">Relatório para compartilhar</button>
  ${x.falta ? `<p class="zero">${esc(x.falta)}</p>` : ""}
  ${(x.log || []).some(l => l.t !== "fim") ? `<details class="reg"><summary>Mudanças feitas no dia (${x.log.filter(l => l.t !== "fim").length})</summary>${x.log.map(l => `<p><b>${hora(l.h)} · ${esc(l.p)}</b><br>${esc(linhaLog(l))}</p>`).join("")}</details>` : ""}
  <div class="abas" role="tablist"><button role="tab" class="v" data-a="abaH" data-id="ver" aria-selected="${E.abaH === "ver"}">Verificados (${nv})</button><button role="tab" data-a="abaH" data-id="nao" aria-selected="${E.abaH === "nao"}">Não verificados (${nf})</button></div>
  <div class="cols"><section class="${E.abaH === "ver" ? "on" : ""}">${alts.length ? `<h2 class="tit">⚠ Com alteração (${alts.length})</h2>${gr(alts, "mal")}` : ""}${feitos.length ? `<h2 class="tit">✓ Sem alteração (${feitos.length})</h2>${gr(feitos, "ok")}` : ""}${alts.length + feitos.length ? "" : `<div class="vazio">Nenhum material foi verificado.</div>`}</section>
  <section class="${E.abaH === "nao" ? "on" : ""}">${gr(fora, "fora") || `<div class="vazio">Todos os materiais foram verificados.</div>`}</section></div>`;
}
// detalhe guardado ao finalizar; nas conferências antigas, é refeito com as marcações e a lista atual
function detalhe(d) {
  const h = Dados.db.historico[E.vtr][d], g = Dados.db.detalhes?.[E.vtr]?.[d]; if (g && h.fim) return { ...h, ...g };
  const k = Dados.db.conferencias?.[E.vtr]?.[d]; if (k?.itens) return { ...h, ...separa(k, d), log: registros(k) };
  return { ...h, falta: h.ok ? "" : "Sem internet para buscar todos os itens. Mostrando só o que está neste aparelho." };
}
function telaAjustes() {
  const adm = Dados.papel === "admin"; let h = `<h1>Lista de materiais</h1>`;
  if (adm && !vtrs().length) h += `<p>Escolha o arquivo TXT da lista. Isso é feito uma vez só; depois você altera os itens aqui mesmo.</p><button class="pri largo" data-a="importar">Importar lista</button>`;
  else if (adm) {
    if (!Dados.db.lista.vtrs[E.vtrL]) E.vtrL = E.vtr;
    const v = Dados.db.lista.vtrs[E.vtrL];
    h += `<p class="mut">Toque em um material para mudar. Vai sozinho para todos os celulares, sem importar de novo.</p>
    <label>Viatura<select id="vtrL">${vtrs().map(([id, x]) => `<option value="${esc(id)}" ${id === E.vtrL ? "selected" : ""}>${esc(x.nome)}</option>`).join("")}</select></label>
    <div class="linha"><button data-a="vtrE">Renomear ou excluir</button><button data-a="vtrN">Nova viatura</button><button data-a="exportar">Compartilhar TXT</button><button data-a="importar">Importar TXT</button></div>` +
    ord(v?.comps).map(([cid, c]) => `<details data-d="${esc(cid)}" ${abertos.has(cid) ? "open" : ""} style="border-bottom:1px solid var(--lin)"><summary style="padding:14px 0;font-weight:700;cursor:pointer">${esc(c.nome)} <span class="mut">(${ord(c.itens).length})</span></summary>
      <div class="linha"><button class="pri" data-a="itN" data-c="${esc(cid)}">Adicionar material</button><button data-a="cpE" data-c="${esc(cid)}">Editar compartimento</button></div>
      ${ord(c.itens).map(([id, it]) => `<div class="item"><button class="toca" data-a="itE" data-c="${esc(cid)}" data-id="${esc(id)}"><span class="nm">${esc(it.n)}${it.g || it.obs ? `<small>${esc([it.g, it.obs].filter(Boolean).join(" · "))}</small>` : ""}</span>${qtd(it.q, it.q)}</button></div>`).join("")}</details>`).join("") +
    `<button class="largo" data-a="cpE">Novo compartimento</button>`;
  } else h += `<p>Só o administrador altera a lista. As mudanças dele aparecem aqui sozinhas.</p>`;
  return h + `<h2 style="margin-top:28px">Aplicativo</h2><p class="mut">${App ? "Versão " + esc(App.versao()) : "Versão web " + (window.VERSAO_WEB || "de teste")}. ${Dados.comServidor ? "Você entrou como " + (adm ? "administrador" : "guarnição") + "." : "Servidor ainda não configurado: os dados ficam só neste aparelho."}</p>
  <div class="linha"><button data-a="verif">Procurar atualização</button>${Dados.comServidor ? `<button data-a="sair">Sair</button>` : ""}</div>`;
}
const telaEntrar = () => `<form class="entrar" id="login"><p class="lema"><img src="icone.png" alt="">Caserna do Dragão</p><h1>Entrar</h1><p class="mut">Precisa de internet só neste primeiro acesso.</p>
  <label>Quem é você<select id="papel"><option value="guarnicao">Guarnição</option><option value="admin">Administrador</option></select></label>
  <label>Senha<input id="senha" type="password" autocomplete="current-password" required></label><p id="erro" class="zero" role="alert"></p><button class="pri largo">Entrar</button></form>`;

const abertos = new Set();
tela.addEventListener("toggle", e => { const d = e.target.dataset?.d; if (d) e.target.open ? abertos.add(d) : abertos.delete(d); }, true);

function render() {
  if (!Dados.db.lista?.vtrs?.[E.vtr]) E.vtr = vtrs()[0]?.[0] || "";
  if (E.vtr) Dados.selecionar(E.vtr, E.data);
  const { busca, vtrL, ...g } = E; guarda.por("tela", g);
  const r = $("#rede"); r.className = "";
  if (!Dados.comServidor) r.textContent = "Só neste aparelho";
  else if (!Dados.papel) r.textContent = "";
  else if (Dados.conectado && !Dados.pendentes) r.textContent = "Sincronizado";
  else { r.textContent = Dados.pendentes ? (Dados.conectado ? "Enviando" : `Sem rede, ${Dados.pendentes} a enviar`) : "Sem rede"; if (!Dados.conectado) r.className = "off"; }
  $("#sub").textContent = [vtr()?.nome, dataBR(E.data), conf().grupo, conf().cmt].filter(Boolean).join(" · ");
  const fora = !Dados.papel; $("#nav").classList.toggle("oculta", fora);
  document.querySelectorAll("nav button").forEach(b => b.dataset.t === E.tela ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  const np = Dados.papel === "admin" ? pedidos().filter(p => !p.s).length : 0; $("nav [data-t=sugestoes]").innerHTML = `Sugestões${np ? ` <em>${np}</em>` : ""}`;
  // não redesenha por cima de quem está digitando
  const a = document.activeElement;
  if (tela.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { adiada = true; if (a.id === "busca" && $("#lst")) $("#lst").innerHTML = listas(); return; }
  adiada = false; usoAntes = usoOutro()?.p || "";
  const chips = $(".chips")?.scrollLeft || 0;
  tela.innerHTML = fora ? telaEntrar() : !vtrs().length && E.tela !== "ajustes" ? telaVazia() : { servico: telaServico, materiais: telaMateriais, historico: telaHistorico, sugestoes: telaSugestoes, ajustes: telaAjustes }[E.tela]();
  const c = $(".chips"); if (c) { c.scrollLeft = chips; const s = c.querySelector("[aria-pressed=true]"); if (s && (s.offsetLeft < c.scrollLeft || s.offsetLeft + s.offsetWidth > c.scrollLeft + c.clientWidth)) c.scrollLeft = s.offsetLeft - 16; }
}
tela.addEventListener("focusout", () => setTimeout(() => adiada && render(), 60));
function ir(t) { E.tela = t; E.busca = ""; E.hist = ""; document.activeElement?.blur(); render(); tela.scrollTop = 0; if (t === "materiais") pedeCmt(); if (t === "historico" && E.vtr) Dados.buscar("historico/" + E.vtr, `&orderBy="$key"&limitToLast=60`).catch(() => {}); }

/* ---- avisos e janelas ---- */
let toastT;
function toast(txt, bt, fn) {
  const t = $("#toast"); t.innerHTML = `<span>${esc(txt)}</span>${bt ? `<button>${esc(bt)}</button>` : ""}`; t.hidden = false;
  if (bt) t.querySelector("button").onclick = () => { t.hidden = true; fn(); };
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 5000);
}
function janela(html, aoOk) {
  dlg.innerHTML = `<form method="dialog">${html}</form>`; dlg.showModal();
  dlg.querySelector("form").onsubmit = e => { e.preventDefault(); if (aoOk?.(e.submitter?.value) !== false) dlg.close(); };
}
dlg.addEventListener("click", e => { if (e.target.closest("[data-x]")) dlg.close(); });
const pes = (ok, cl = "pri") => `<div class="pes"><button type="button" data-x>Cancelar</button><button class="${cl}" value="ok">${ok}</button></div>`;
const confirma = (t, txt, ok, fn) => janela(`<h2>${esc(t)}</h2><p>${esc(txt)}</p>${pes(ok)}`, fn);

/* ---- relatório ---- */
function separa(k, d) {
  const r = { alt: [], ok: [], pend: [], zer: [] };
  for (const [, c] of ord(vtr().comps)) for (const [id, it] of ord(c.itens)) {
    const m = k.itens?.[id], x = { c: c.nome, n: it.n, e: it.q, q: m?.q ?? 0 }, a = abertas()[id]; if (m?.obs) x.obs = m.obs; if (m?.p) { x.p = m.p; if (m.h) x.h = m.h; }
    if (!m) { if (a && a.desde <= d) x.desde = a.desde; r.pend.push(x); }
    else if (mal(it, m)) { x.desde = m.a?.desde || d; r.alt.push(x); }
    else if (!it.q && !m.q) r.zer.push(x); else r.ok.push(x);
  }
  return r;
}
function texto(d, r) {
  const f = (tit, a, l) => a?.length ? `\n\n*${tit}*\n` + a.map(l).join("\n") : "";
  return `*CONFERÊNCIA DE MATERIAIS*\nVTR: ${r.vtr}\nData: ${dataBR(d)}${r.grupo ? `\nGrupo: ${r.grupo}` : ""}\nComandante: ${r.cmt || "não informado"}${r.ps ? `\nConferido por: ${r.ps}` : ""}${r.fim ? "" : "\nCONFERÊNCIA NÃO FINALIZADA"}\nVerificados: ${r.falta ? r.v : (r.alt?.length || 0) + (r.ok?.length || 0) + (r.zer?.length || 0)} de ${r.t}` +
    (r.alt?.length ? "" : "\nSem alteração nos itens verificados.") +
    f("COM ALTERAÇÃO", r.alt, x => `- ${x.n} (${curto(x.c)}): previsto ${x.e}, encontrado ${x.q}${x.obs ? ". " + x.obs : ""}${x.desde && x.desde !== d ? ` (desde ${dataBR(x.desde)})` : ""}${x.p ? `. Por ${x.p}` : ""}`) +
    f("NÃO VERIFICADOS", r.pend, x => `- ${x.n} (${curto(x.c)})${x.desde ? `. ALTERAÇÃO DESDE ${dataBR(x.desde)}` : ""}`) +
    f("MUDANÇAS FEITAS NO DIA", (r.log || []).some(l => l.t !== "fim") ? r.log : [], l => `- ${hora(l.h)} ${l.p}: ${linhaLog(l)}`) +
    f("ZERADOS NA LISTA", r.zer, x => `- ${x.n} (${curto(x.c)})`);
}
function verRelatorio(d) {
  const r = Dados.db.historico?.[E.vtr]?.[d] && detalhe(d); if (!r) return toast("Relatório não encontrado neste aparelho.");
  const t = texto(d, r);
  janela(`<h2>Relatório</h2><pre>${esc(t)}</pre><div class="pes"><button type="button" data-x>Fechar</button><button class="pri" value="ok">Compartilhar</button></div>`, () => {
    if (App) App.compartilhar(t); else if (navigator.share) navigator.share({ text: t }).catch(() => {}); else navigator.clipboard?.writeText(t).then(() => toast("Texto copiado."), () => toast("Não foi possível copiar."));
    return false; });
}

/* ---- ações ---- */
const itemDe = b => vtr().comps[b.dataset.c].itens[b.dataset.id];
const passo = v => `<div class="passo"><button type="button" data-p="-1" aria-label="Menos um">−</button><input id="fq" type="number" inputmode="numeric" min="0" max="9999" required value="${esc(v)}" aria-label="Quantidade"><button type="button" data-p="1" aria-label="Mais um">+</button></div>`;
dlg.addEventListener("click", e => { const p = e.target.closest("[data-p]"); if (p) { const i = $("#fq"); i.value = Math.max(0, (+i.value || 0) + +p.dataset.p); } });
const vL = () => `lista/vtrs/${E.vtrL}/`;
/* ---- lista em TXT ---- */
function listaTxt(id) {
  const v = Dados.db.lista.vtrs[id]; let t = `VTR: ${v.nome}\n`;
  for (const [, c] of ord(v.comps)) {
    t += `\n${/^COMPARTIMENTO/i.test(c.nome) ? "" : "# "}${c.nome}\n`; let g = "";
    for (const [, it] of ord(c.itens)) { if ((it.g || "") !== g) { g = it.g || ""; t += (g || "SEM GRUPO") + "\n"; } t += `Q${String(it.q).padStart(2, "0")} – ${it.n}${it.obs ? ` [${it.obs}]` : ""}\n`; }
  }
  return t;
}
function lerLista(txt) {
  let nome = "", c = null, g = "", n = 0; const cs = [];
  for (const [i, bruta] of txt.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    const l = bruta.replace(/[\s\u00a0]+/g, " ").trim(); if (!l) continue;
    let m;
    if (!cs.length && (m = l.match(/^VTR ?: ?(.+)$/i))) nome = m[1].trim();
    else if ((m = l.match(/^# ?(.+)$/)) || /^COMPARTIMENTO/i.test(l)) { cs.push(c = { nome: (m ? m[1] : l).slice(0, 80), itens: [] }); g = ""; }
    else if (!c) throw Error(`Linha ${i + 1}: falta o nome do compartimento antes de "${l.slice(0, 40)}".`);
    else if (m = l.match(/^[-•*]? ?Q ?(\d{1,4}) ?[-–—:.]? ?(.+)$/i)) {
      const o = m[2].match(/^(.*?) ?\[([^\]]+)\]$/), it = { n: (o ? o[1] : m[2]).slice(0, 400), q: +m[1] }; if (g) it.g = g; if (o) it.obs = o[2].slice(0, 120); c.itens.push(it); n++;
    } else if (/^[-•*]/.test(l)) throw Error(`Linha ${i + 1}: falta a quantidade em "${l.slice(0, 40)}". Escreva, por exemplo, Q01 – NOME.`);
    else g = /^SEM GRUPO$/i.test(l) ? "" : l.replace(/:$/, "").slice(0, 60);
  }
  if (!n) throw Error("Nenhum material encontrado. Os itens precisam começar com a quantidade, por exemplo: Q03 – EXTINTOR.");
  const igual = (a, b) => a.trim().toUpperCase() === b.trim().toUpperCase();
  if (/^ABTS ?0130$/i.test(nome) && !vtrs().some(([, v]) => igual(v.nome, nome)) && vtrs().some(([, v]) => igual(v.nome, "PAC"))) nome = "PAC"; // nome antigo
  let id = nome ? vtrs().find(([, v]) => igual(v.nome, nome))?.[0] : (vtrs().length ? E.vtrL || E.vtr : "");
  if (!nome && !id) throw Error("Escreva na primeira linha o nome da viatura. Exemplo: VTR: ABTS 0130");
  const novaVtr = !id; id ||= novoId("v");
  // reaproveita os códigos dos itens que continuam, para não perder a conferência em andamento
  const velha = vtrs().find(([k]) => k === id)?.[1], antes = ord(velha?.comps).flatMap(([ci, x]) => ord(x.itens).map(([k, it]) => ({ k, it, c: x.nome }))), usados = new Set(), comps = {};
  const acha = (it, cn) => { const x = [y => igual(y.c, cn) && (y.it.g || "") === (it.g || ""), y => igual(y.c, cn), () => true].map(f => antes.find(y => !usados.has(y.k) && igual(y.it.n, it.n) && f(y))).find(Boolean); if (x) usados.add(x.k); return x; };
  let novos = 0, mud = 0; const cids = new Set();
  const casa = cs.map(x => x.itens.map(it => { const y = antes.find(y => !usados.has(y.k) && igual(y.c, x.nome) && igual(y.it.n, it.n) && (y.it.g || "") === (it.g || "")); if (y) usados.add(y.k); return y; }));
  cs.forEach((x, ci) => {
    let cid = ord(velha?.comps).find(([k, y]) => igual(y.nome, x.nome) && !cids.has(k))?.[0] || novoId("c") + ci; cids.add(cid);
    const N = x.nome.toUpperCase(), lado = velha?.comps?.[cid]?.lado || (/DIREIT/.test(N) ? "D" : /ESQUERD/.test(N) ? "E" : /TRASEIR/.test(N) ? "T" : /CABINE/.test(N) ? "C" : "S"), itens = {};
    x.itens.forEach((it, k) => { const y = casa[ci][k] || acha(it, x.nome); if (!y) novos++; else if (y.it.q !== it.q || (y.it.obs || "") !== (it.obs || "") || !igual(y.c, x.nome)) mud++; itens[y?.k || novoId("i") + n + k] = { ...it, o: (k + 1) * 10 }; });
    comps[cid] = { nome: x.nome, lado, o: (ci + 1) * 10, itens };
  });
  const base = "lista/vtrs/" + id, resumo = `${nome || velha.nome}: ${cs.length} compartimentos e ${n} materiais.` + (novaVtr ? "" : ` ${novos} novos, ${mud} alterados, ${antes.length - usados.size} retirados.`);
  return { id, novaVtr, resumo, mudancas: novaVtr ? { [base]: { nome, o: Math.max(0, ...vtrs().map(x => x[1].o || 0)) + 10, comps } } : { [base + "/comps"]: comps } };
}
dlg.addEventListener("change", async e => {
  if (e.target.id !== "ff" || !e.target.files[0]) return; const b = await e.target.files[0].arrayBuffer(); let t;
  try { t = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { t = new TextDecoder("windows-1252").decode(b); }
  $("#fj").value = t; $("#fe").textContent = "";
});

function responde(v, id, s, extra = {}) {
  const o = { ...extra, [`pedidos/${v}/${id}/s`]: s, [`pedidos/${v}/${id}/hs`]: Date.now(), [`pedidos/${v}/atualizado`]: Date.now() };
  for (const [i, p] of Object.entries(Dados.db.pedidos?.[v] || {})) if (p?.s && p.hs < Date.now() - 60 * 864e5) o[`pedidos/${v}/${i}`] = null; // respondidas há mais de 60 dias
  Dados.escrever(o);
}
const acoes = {
  pedir: b => { const t = b.dataset.id, cs = ord(vtr()?.comps); if (!comNome(() => acoes.pedir(b))) return;
    if (t === "tirar" && !cs.some(([, c]) => ord(c.itens).length)) return toast("Ainda não há materiais nesta lista.");
    const comp = `<label>Compartimento<select id="pc">${t === "add" ? `<option value="">Não sei informar</option>` : ""}${cs.map(([k, c]) => `<option value="${esc(k)}" ${k === E.comp ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>`;
    janela(`<h2>${TIPOS[t]}</h2>${t === "add" ? `<label>Material<input id="pn" required maxlength="200"></label><b>Quantidade</b>${passo(1)}${comp}` : t === "tirar" ? `${comp}<label>Material<select id="pi"></select></label>` : ""}<label>${t === "obs" ? "Observação" : "Motivo (opcional)"}<textarea id="px" rows="3" maxlength="500" ${t === "obs" ? "required" : ""}></textarea></label>${pes("Enviar")}`, () => {
      const p = { t, h: Date.now(), p: quem() }, x = $("#px").value.trim(), c = $("#pc")?.value; if (x) p.txt = x; if (t === "obs" && !x) return false;
      if (c) { p.c = c; p.cn = vtr().comps[c]?.nome || ""; }
      if (t === "add") { p.n = $("#pn").value.trim().toUpperCase(); p.q = Math.max(0, Math.floor(+$("#fq").value || 0)); if (!p.n) return false; }
      if (t === "tirar") { p.i = $("#pi").value; const it = vtr().comps[c]?.itens?.[p.i]; if (!it) return false; p.n = it.n; }
      Dados.escrever({ [`pedidos/${E.vtr}/${novoId("p")}`]: p, [`pedidos/${E.vtr}/atualizado`]: Date.now() }); toast("Sugestão enviada ao administrador."); });
    const enche = () => { const s = $("#pi"); if (s) s.innerHTML = ord(vtr().comps[$("#pc").value]?.itens).map(([k, it]) => `<option value="${esc(k)}">${esc(it.n)} (${esc(it.q)})</option>`).join(""); };
    enche(); if (t === "tirar") $("#pc").onchange = enche; },
  pedDel: b => Dados.escrever({ [`pedidos/${b.dataset.v}/${b.dataset.id}`]: null, [`pedidos/${b.dataset.v}/atualizado`]: Date.now() }),
  pedNao: b => { const { v, id } = b.dataset; confirma("Recusar a sugestão?", "Ela fica marcada como recusada para quem pediu.", "Recusar", () => responde(v, id, "nao")); },
  pedSim: b => { const { v, id } = b.dataset, p = Dados.db.pedidos?.[v]?.[id], cs = Dados.db.lista.vtrs[v]?.comps; if (!p) return;
    if (p.t === "obs") return responde(v, id, "ok");
    if (p.t === "tirar") { if (!cs?.[p.c]?.itens?.[p.i]) { toast("Esse material já não está na lista."); return responde(v, id, "ok"); }
      return confirma("Retirar o material?", `${p.n} (${p.cn}) sai da lista de todos os celulares.`, "Retirar", () => responde(v, id, "ok", { [`lista/vtrs/${v}/comps/${p.c}/itens/${p.i}`]: null })); }
    if (!ord(cs).length) return toast("Cadastre antes um compartimento na tela Lista.");
    janela(`<h2>Adicionar material</h2><label>Nome<input id="fn" required maxlength="400" value="${esc(p.n)}"></label><b>Quantidade prevista</b>${passo(p.q)}<label>Compartimento<select id="fc">${ord(cs).map(([k, c]) => `<option value="${esc(k)}" ${k === p.c ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>${pes("Adicionar")}`, () => {
      const n = $("#fn").value.trim(), c = $("#fc").value; if (!n) return false; const its = ord(cs[c].itens), g = its.at(-1)?.[1].g, it = { n, q: Math.max(0, Math.floor(+$("#fq").value || 0)), o: Math.max(0, ...its.map(x => x[1].o || 0)) + 10 };
      if (g) it.g = "OUTROS MATERIAIS"; responde(v, id, "ok", { [`lista/vtrs/${v}/comps/${c}/itens/${novoId("i")}`]: it }); toast("Material adicionado para todos."); }); },
  importar: () => janela(`<h2>Importar lista</h2><p class="mut">Use um arquivo TXT no mesmo formato da lista: nome do compartimento em uma linha e, abaixo, itens como "Q03 – EXTINTOR".</p>
    <label class="arq">Escolher arquivo TXT<input id="ff" type="file" accept=".txt,text/plain"></label><label>Ou cole o texto aqui<textarea id="fj" rows="6"></textarea></label><p id="fe" class="zero" role="alert"></p>${pes("Continuar")}`, () => {
    let r; try { r = lerLista($("#fj").value); } catch (e) { $("#fe").textContent = e.message; return false; }
    setTimeout(() => confirma(r.novaVtr ? "Criar a lista?" : "Substituir a lista?", r.resumo, r.novaVtr ? "Criar" : "Substituir", () => { Dados.escrever(r.mudancas); E.vtrL = r.id; toast("Lista enviada a todos os celulares."); render(); })); }),
  exportar: () => { const t = listaTxt(E.vtrL); if (App) App.compartilhar(t); else if (navigator.share) navigator.share({ text: t }).catch(() => {}); else navigator.clipboard?.writeText(t).then(() => toast("Lista copiada.")); },
  abrir: b => { const i = b.dataset.alt; E.comp = b.dataset.id; E.aba = i && conf().itens?.[i] ? "ver" : "sel"; ir("materiais"); if (i) $(`[data-item="${i}"]`)?.scrollIntoView({ block: "center" }); },
  detalhe: b => { E.hist = b.dataset.id; E.abaH = "ver"; render(); tela.scrollTop = 0; const p = `${E.vtr}/${E.hist}`; if (!Dados.db.detalhes?.[E.vtr]?.[E.hist]) Dados.buscar("detalhes/" + p).then(() => Dados.db.detalhes?.[E.vtr]?.[E.hist] || Dados.buscar("conferencias/" + p)).catch(() => {}); },
  volta: () => { E.hist = ""; render(); tela.scrollTop = 0; },
  abaH: b => { E.abaH = b.dataset.id; render(); },
  comp: b => { E.comp = b.dataset.id; E.aba = "sel"; render(); tela.scrollTop = 0; },
  aba: b => { E.aba = b.dataset.id; if (document.activeElement?.id === "busca") document.activeElement.blur(); render(); },
  marcar: b => { if (!comCmt(() => acoes.marcar(b))) return; const it = itemDe(b), id = b.dataset.id; if (gravaItem(it, id, { q: it.q }) === false) return; toast(`${it.n.split(" (")[0]} verificado`, "Desfazer", () => gravaItem(it, id, null)); },
  voltar: b => { if (comNome(() => acoes.voltar(b))) gravaItem(itemDe(b), b.dataset.id, null); },
  alterar: b => { if (!comCmt(() => acoes.alterar(b))) return; const it = itemDe(b), id = b.dataset.id, m = conf().itens?.[id], a = !m && alt(id), p = m || a;
    janela(`<h2>${esc(it.n)}</h2><p class="mut">Previsto: ${it.q}</p>${a ? `<div class="avisoalt"><strong class="selo">⚠ Com alteração desde ${dataBR(a.desde || a.d)}</strong><p>${esc(txtAlt(a))}${a.p || a.cmt ? `<br>Registrado por ${esc(a.p || a.cmt)}` : ""}</p><button class="largo" value="res">Resolvido, está completo</button></div><p>Se continua assim, confira os dados e toque em Salvar.</p>` : ""}<b>Quantidade encontrada</b>${passo(p ? p.q : it.q)}<label>Observação<input id="fo" maxlength="300" placeholder="Ex.: danificado, em manutenção" value="${esc(p?.obs)}"></label>${pes("Salvar")}`, r => {
      if (r === "res") { gravaItem(it, id, { q: it.q }); return; }
      const o = { q: Math.max(0, Math.floor(+$("#fq").value || 0)) }, t = $("#fo").value.trim(); if (t) o.obs = t; gravaItem(it, id, o); }); },
  finalizar: () => { if (ocupada()) return; if (!comNome(() => acoes.finalizar())) return; const k = conf(), t = total();
    if (!k.cmt) { toast("Preencha o nome do comandante."); $("#cmt").focus(); return; }
    if (!k.grupo) { toast("Escolha o grupo de serviço."); $("#grupo").focus(); return; }
    if (!t.t) return toast("Não há materiais cadastrados nesta seleção.");
    const falta = t.t - t.v;
    confirma("Finalizar conferência?", falta ? `Ainda há ${falta} materiais não verificados. Eles vão aparecer no relatório como não verificados.` : `Todos os ${t.t} materiais foram verificados.`, "Finalizar", () => {
      if (presa() || ocupada()) return; const d = E.data, fim = Date.now(), { alt: al, ...resto } = separa(conf(), d), reg = { t: "fim", h: fim, p: quem() };
      Dados.escrever({ [raizC() + "log/" + novoId("g")]: reg, [raizC() + "uso"]: null, [raizC() + "ult"]: { h: fim, p: quem() }, [raizC() + "fim"]: fim, [raizC() + "atualizado"]: fim, [`historico/${E.vtr}/${d}`]: { cmt: k.cmt, grupo: k.grupo, ps: [...new Set([...pessoas(conf()), quem()])].join(", "), vtr: vtr().nome, fim, ...t, alt: al }, [`detalhes/${E.vtr}/${d}`]: { ...resto, fim, log: [...registros(conf()), reg] } }); setTimeout(() => verRelatorio(d), 50); }); },
  reabrir: () => { const n = conf().reab || 0; if (passado()) return presa(); if (ocupada()) return; if (n >= MAX_REAB) return render();
    janela(`<h2>Reabrir para alterar</h2><p>Será a reabertura ${n + 1} de ${MAX_REAB} permitidas hoje. O que mudar fica registrado no seu nome.</p>${campoNome("", "Quem vai alterar")}${pes("Reabrir")}`, () => {
      if (!$("#fp").value.trim()) return false; if (passado()) { presa(); return; } if (ocupada()) return; if (!conf().fim) { toast("A conferência já foi reaberta."); return; } setQuem($("#fp").value);
      E.edit = chaveEdicao(n + 1);
      Dados.escrever({ [raizC() + "fim"]: null, [raizC() + "ult"]: { h: Date.now(), p: quem() }, [raizC() + "reab"]: n + 1, [raizC() + "ini"]: Date.now(), [raizC() + "atualizado"]: Date.now(), [raizC() + "log/" + novoId("g")]: { t: "reab", h: Date.now(), p: quem() }, [`historico/${E.vtr}/${E.data}/fim`]: null, [raizC() + "uso"]: { p: quem(), d: aparelho, h: Date.now() } }); }); },
  hoje: () => { E.data = E.dia = hoje(); render(); },
  verrel: async () => { if (!Dados.db.historico?.[E.vtr]?.[E.data]) await Dados.buscar(`historico/${E.vtr}/${E.data}`).catch(() => {}); verRelatorio(E.data); },
  rel: b => verRelatorio(b.dataset.id),
  sair: () => confirma("Sair do aplicativo?", Dados.pendentes ? `Há ${Dados.pendentes} mudanças ainda não enviadas. Elas serão enviadas quando alguém entrar de novo neste aparelho.` : "Será preciso digitar a senha para entrar de novo.", "Sair", () => Dados.sair()),
  verif: () => verificar(true),
  itN: b => editarItem(b.dataset.c), itE: b => editarItem(b.dataset.c, b.dataset.id),
  cpE: b => { const id = b.dataset.c, v = Dados.db.lista.vtrs[E.vtrL], c = v.comps?.[id] || { nome: "COMPARTIMENTO ", lado: "D", o: Math.max(0, ...ord(v.comps).map(x => x[1].o || 0)) + 10 };
    janela(`<h2>${id ? "Editar" : "Novo"} compartimento</h2><label>Nome<input id="fn" required maxlength="80" value="${esc(c.nome)}"></label><label>Posição no desenho<select id="fl">${Object.entries({ D: "Lado direito", E: "Lado esquerdo", T: "Traseira", S: "Parte superior", C: "Cabine" }).map(([k, n]) => `<option value="${k}" ${k === c.lado ? "selected" : ""}>${n}</option>`).join("")}</select></label>${id ? `<button class="largo zero" value="del">Excluir compartimento</button>` : ""}${pes("Salvar")}`, r => {
      if (r === "del") { setTimeout(() => confirma("Excluir compartimento?", `${c.nome} e seus ${ord(c.itens).length} materiais saem da lista de todos os celulares.`, "Excluir", () => Dados.escrever({ [vL() + "comps/" + id]: null }))); return; }
      const nome = $("#fn").value.trim(); if (!nome) return false; const p = vL() + "comps/" + (id || novoId("c")) + "/";
      Dados.escrever({ [p + "nome"]: nome, [p + "lado"]: $("#fl").value, [p + "o"]: c.o }); }); },
  vtrE: () => { const v = Dados.db.lista.vtrs[E.vtrL], so = vtrs().length < 2;
    janela(`<h2>Viatura</h2><label>Nome<input id="fn" required maxlength="40" value="${esc(v.nome)}"></label>${so ? "" : `<button class="largo zero" value="del">Excluir viatura</button>`}${pes("Salvar")}`, r => {
      if (r === "del") { setTimeout(() => confirma("Excluir viatura?", `${v.nome} e toda a sua lista saem de todos os celulares.`, "Excluir", () => Dados.escrever({ ["lista/vtrs/" + E.vtrL]: null }))); return; }
      const n = $("#fn").value.trim(); if (!n) return false; Dados.escrever({ [vL() + "nome"]: n }); }); },
  vtrN: () => janela(`<h2>Nova viatura</h2><label>Nome<input id="fn" required maxlength="40" placeholder="Ex.: ABTS 0131"></label><label>Lista de materiais<select id="fc"><option value="">Começar vazia</option>${vtrs().map(([id, v]) => `<option value="${esc(id)}">Copiar de ${esc(v.nome)}</option>`).join("")}</select></label>${pes("Criar")}`, () => {
    const n = $("#fn").value.trim(); if (!n) return false; const id = novoId("v"), o = $("#fc").value;
    Dados.escrever({ ["lista/vtrs/" + id]: { nome: n, o: Math.max(...vtrs().map(x => x[1].o || 0)) + 10, ...(o ? { comps: Dados.db.lista.vtrs[o].comps } : {}) } }); E.vtrL = id; render(); })
};
function editarItem(cid, id) {
  const cs = Dados.db.lista.vtrs[E.vtrL].comps, irm = ord(cs[cid].itens), it = cs[cid].itens?.[id] || { n: "", q: 1 };
  const gs = [...new Set(irm.map(x => x[1].g).filter(Boolean))], i = irm.findIndex(x => x[0] === id);
  janela(`<h2>${id ? "Editar" : "Novo"} material</h2><label>Nome<textarea id="fn" rows="2" required maxlength="400">${esc(it.n)}</textarea></label><b>Quantidade prevista</b>${passo(it.q)}
  <label>Compartimento<select id="fc">${ord(cs).map(([k, c]) => `<option value="${esc(k)}" ${k === cid ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>
  <label>Grupo (opcional)<input id="fg" list="gs" maxlength="60" value="${esc(it.g)}" placeholder="Ex.: CAIXA PRETA 01"></label><datalist id="gs">${gs.map(g => `<option value="${esc(g)}">`).join("")}</datalist>
  <label>Situação fixa (opcional)<input id="fo" maxlength="120" value="${esc(it.obs)}" placeholder="Ex.: BAIXADO"></label>
  ${id ? `<div class="duas"><button value="sobe" ${i < 1 ? "disabled" : ""}>Subir</button><button value="desce" ${i > irm.length - 2 ? "disabled" : ""}>Descer</button></div><button class="largo zero" value="del">Excluir material</button>` : ""}${pes("Salvar")}`, r => {
    const base = vL() + "comps/", aqui = `${base}${cid}/itens/`;
    if (r === "del") { setTimeout(() => confirma("Excluir material?", `${it.n} sai da lista de todos os celulares.`, "Excluir", () => Dados.escrever({ [aqui + id]: null }))); return; }
    if (r === "sobe" || r === "desce") { const o = [...irm], j = i + (r === "sobe" ? -1 : 1); [o[i], o[j]] = [o[j], o[i]]; const m = {}; o.forEach(([k], n) => m[`${aqui}${k}/o`] = (n + 1) * 10); Dados.escrever(m); return; }
    const n = $("#fn").value.trim(), c2 = $("#fc").value; if (!n) return false;
    const g = $("#fg").value.trim(), ob = $("#fo").value.trim(), dest = ord(cs[c2].itens);
    let o = it.o;
    if (!id || c2 !== cid || g !== (it.g || "")) { const mesmo = dest.filter(x => (x[1].g || "") === g && x[0] !== id).pop(); o = mesmo ? mesmo[1].o + 1 : Math.max(0, ...dest.map(x => x[1].o || 0)) + 10; }
    const novo = { n, q: Math.max(0, Math.floor(+$("#fq").value || 0)), o }; if (g) novo.g = g; if (ob) novo.obs = ob;
    const m = { [`${base}${c2}/itens/${id || novoId("i")}`]: novo }; if (id && c2 !== cid) m[aqui + id] = null;
    Dados.escrever(m); toast("Lista atualizada.");
  });
}
tela.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) acoes[b.dataset.a](b); });
$("#nav").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (b) ir(b.dataset.t); });
tela.addEventListener("change", e => {
  const { id, value } = e.target;
  if (id === "cmt" && !presa()) {
    if (value.trim()) gravaC({ cmt: value.trim() });
    else if (conf().cmt) { e.target.value = conf().cmt; toast("O comandante é obrigatório. Para trocar, escreva o outro nome."); }
  }
  if (id === "grupo") { e.target.blur(); if (!presa()) gravaC({ grupo: value || null }); }
  if (id === "quem") { setQuem(value); render(); }
  if (id === "data" && value) { E.data = value > hoje() ? hoje() : value; E.dia = hoje(); }
  if (id === "vtr") { E.vtr = value; E.hist = ""; }
  if (id === "vtrL") E.vtrL = value;
  if (/^(data|vtr|vtrL)$/.test(id)) { e.target.blur(); render(); }
});
tela.addEventListener("input", e => { if (e.target.id === "busca") { E.busca = e.target.value; $("#lst").innerHTML = listas(); } });
tela.addEventListener("submit", async e => {
  e.preventDefault(); const b = e.target.querySelector("button"), er = $("#erro"); b.disabled = true; er.textContent = "";
  try { document.activeElement?.blur(); await Dados.entrar($("#papel").value, $("#senha").value); E.tela = "servico"; render(); }
  catch (x) { b.disabled = false; er.textContent = /INVALID|EMAIL|PASSWORD/.test(x.message) ? "Senha incorreta." : /TOO_MANY/.test(x.message) ? "Muitas tentativas. Espere alguns minutos." : "Não foi possível entrar. Confira a internet e tente de novo."; }
});

/* ---- versão nova do APK ---- */
// As telas novas vêm do site do projeto e são trocadas dentro do app, sem instalar nada.
// Só quando a parte Android muda (apkMin) é que o APK precisa ser baixado.
const site = () => { const [dono, rep] = App.repo().split("/"); return window.CONFIG.siteURL || `https://${dono}.github.io/${rep}/`; };
async function verificar(manual) {
  if (!App) return verificarWeb(manual);
  if (!App.repo()) { if (manual) toast("Endereço de atualização não configurado."); return; }
  if (!manual && !versao && Date.now() - guarda.ler("procurou", 0) < 5 * 60e3) return;
  guarda.por("procurou", Date.now());
  try {
    const r = await fetch(site() + "versao.json?" + Date.now(), { cache: "no-store" }); if (!r.ok) throw 0;
    const j = await r.json();
    if (j.n > App.numero()) { versao = { n: j.n, txt: j.novidades || "", apk: App.codigo() < (j.apkMin || 0) }; $("#avisoTxt").textContent = "O Seu Guerreiro, atualize o Aplicativo!!"; $("#aviso").hidden = false; if (manual || guarda.ler("visto") !== j.n) { guarda.por("visto", j.n); abrirVersao(); } }
    else if (manual) toast("Você já está na versão mais nova.");
  } catch { if (manual) toast("Não foi possível verificar. Confira a internet."); }
}
async function baixarVersao() {
  if (versao.apk) { App.atualizar(`https://github.com/${App.repo()}/releases/download/v${versao.n}/checklist-abts.apk`, versao.n); toast("Baixando. O Android vai pedir para instalar."); return; }
  toast("Atualizando...");
  try {
    const r = await fetch(site() + "pacote.json?" + versao.n, { cache: "no-store" }); if (!r.ok) throw 0;
    const t = await r.text(); if (JSON.parse(t).n !== versao.n) throw 0;
    Dados.salvarJa(); if (!App.trocarTelas(versao.n, t)) throw 0;
  } catch { toast("Não foi possível atualizar agora. Confira a internet e tente de novo."); }
}
function abrirVersao() { if (dlg.open) return; janela(`<h2>O Seu Guerreiro, atualize o Aplicativo!!</h2>${versao.txt ? `<b>O que mudou</b><pre>${esc(versao.txt)}</pre>` : ""}<p class="mut">Os dados são mantidos.</p><div class="pes"><button type="button" data-x>Depois</button><button class="pri" value="ok">Atualizar</button></div>`, () => { if (versao.sw) { trocando = true; versao.sw.postMessage("trocar"); return; } baixarVersao(); }); }
// iPhone e navegador: a versão nova chega pelo próprio site
let reg = null, trocando = false;
if (!App && "serviceWorker" in navigator && /^http/.test(location.protocol)) {
  navigator.serviceWorker.addEventListener("controllerchange", () => trocando && location.reload());
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => {
    reg = r; const olha = async s => { if (!s || !navigator.serviceWorker.controller) return;
      const txt = await fetch("novidades.txt?" + Date.now()).then(x => x.ok ? x.text() : "").catch(() => "");
      versao = { sw: s, txt }; $("#avisoTxt").textContent = "O Seu Guerreiro, atualize o Aplicativo!!"; $("#aviso").hidden = false; abrirVersao(); };
    olha(r.waiting);
    r.addEventListener("updatefound", () => { const s = r.installing; s.addEventListener("statechange", () => s.state === "installed" && olha(s)); });
  }).catch(() => {});
}
async function verificarWeb(manual) {
  if (!reg) return;
  try { await reg.update(); if (manual && !reg.installing && !reg.waiting) toast("Você já está na versão mais nova."); if (manual && versao) abrirVersao(); } catch { if (manual) toast("Não foi possível verificar. Confira a internet."); }
}
$("#avisoBt").onclick = abrirVersao;

/* chamadas feitas pelo Android */
window.voltar = () => { if (dlg.open) { dlg.close(); return true; } if (E.hist) { acoes.volta(); return true; } if (E.tela !== "servico" && Dados.papel) { ir("servico"); return true; } return false; };
document.addEventListener("visibilitychange", () => { if (!document.hidden && !App) retomar(); });
window.retomar = () => { if (E.dia !== hoje()) { E.data = E.dia = hoje(); render(); } Dados.conectar(); verificar(); };

const br = $("#brasao"); const mostra = () => br.hidden = !br.naturalWidth; br.complete ? mostra() : br.onload = mostra;
// Ajuste único, feito pelo administrador: ABTS 0130 passa a se chamar PAC e entram DISEP e SEDE.
function ajustaSelecao() {
  if (Dados.papel !== "admin" || Dados.comServidor && !Dados.conectado || !vtrs().length || Dados.db.lista.ajuste) return;
  const o = { "lista/ajuste": 1 }, tem = n => vtrs().some(([, v]) => v.nome.trim().toUpperCase() === n), v = vtrs().find(([, x]) => /^ABTS ?0130$/i.test(x.nome.trim()));
  let ordem = Math.max(...vtrs().map(x => x[1].o || 0));
  if (v && !tem("PAC")) o[`lista/vtrs/${v[0]}/nome`] = "PAC";
  for (const n of ["DISEP", "SEDE"]) if (!tem(n)) o["lista/vtrs/" + novoId("v") + n.toLowerCase()] = { nome: n, o: ordem += 10 };
  Dados.escrever(o);
}
Dados.aoMudar = () => { ajustaSelecao(); notificar(); render(); }; Dados.aoErro = t => toast(t);
render(); Dados.conectar(); verificar(); setInterval(verificar, 30 * 60e3);
App?.abriu?.();
