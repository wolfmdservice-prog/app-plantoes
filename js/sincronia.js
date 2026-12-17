// Junta os dados de vários aparelhos sem perder alterações.
// O estado é quebrado em "unidades": cada serviço, plantão, plantão fixo e recebimento
// pelo id, cada ajuste pelo nome, a lista de feriados municipais inteira e as marcas do topo.
// Cada unidade guarda o momento da última alteração (t). Ao juntar dois lados, vale a
// alteração mais recente de cada unidade; uma unidade apagada fica marcada (v: null) para
// que o apagamento também chegue aos outros aparelhos.

export const COLECOES = ['servicos', 'plantoes', 'recorrencias', 'pagamentos', 'calotes'];
const TOPO = ['iniciado', 'exemplo'];

// Mapa chave -> texto JSON de cada unidade do estado.
export function unidades(state) {
  const m = new Map();
  for (const c of COLECOES) {
    for (const item of state[c] || []) {
      if (item && item.id) m.set(`c:${c}:${item.id}`, JSON.stringify(item));
    }
  }
  for (const [k, v] of Object.entries(state.ajustes || {})) {
    if (v !== undefined && v !== null) m.set(`a:${k}`, JSON.stringify(v));
  }
  m.set('f:feriadosExtras', JSON.stringify(state.feriadosExtras || []));
  for (const k of TOPO) {
    if (state[k] !== undefined) m.set(`t:${k}`, JSON.stringify(state[k]));
  }
  return m;
}

export function metaVazia() {
  return { t: {}, apagados: {} };
}

// Marca com `agora` toda unidade nova, alterada ou apagada entre `antes` e `depois`.
export function carimbar(meta, antes, depois, agora) {
  for (const [k, v] of depois) {
    if (antes.get(k) !== v) {
      meta.t[k] = agora;
      delete meta.apagados[k];
    }
  }
  for (const k of antes.keys()) {
    if (!depois.has(k)) {
      meta.apagados[k] = agora;
      delete meta.t[k];
    }
  }
  return meta;
}

// Documento: { chave: { v: valor ou null (apagado), t: momento } }.
export function documento(state, meta) {
  const doc = {};
  for (const [k, txt] of unidades(state)) doc[k] = { v: JSON.parse(txt), t: meta.t[k] || 0 };
  for (const [k, t] of Object.entries(meta.apagados || {})) if (!(k in doc)) doc[k] = { v: null, t };
  return doc;
}

// Junta dois documentos: para cada unidade, vale o lado com t maior; no empate, fica `a`.
export function mesclar(a, b) {
  const r = { ...a };
  for (const [k, ub] of Object.entries(b || {})) {
    const ua = r[k];
    if (!ua || (ub && ub.t > ua.t)) r[k] = ub;
  }
  return r;
}

// Um mesmo dia de um plantão fixo gerado em dois aparelhos antes de sincronizar vira dois
// plantões com ids diferentes. Fica o alterado por último; o outro é marcado como apagado.
export function deduplicar(doc, agora) {
  const porDia = new Map();
  for (const [k, u] of Object.entries(doc)) {
    if (!k.startsWith('c:plantoes:') || !u || !u.v || !u.v.recorrenciaId) continue;
    const chave = `${u.v.recorrenciaId}|${u.v.dataOrigem || u.v.data}`;
    const outro = porDia.get(chave);
    if (!outro) { porDia.set(chave, k); continue; }
    const fica = doc[k].t > doc[outro].t || (doc[k].t === doc[outro].t && k > outro) ? k : outro;
    const sai = fica === k ? outro : k;
    doc[sai] = { v: null, t: agora };
    porDia.set(chave, fica);
  }
  return doc;
}

// Remonta o estado a partir do documento. `ordem` (o estado local) mantém a ordem das listas.
export function montar(doc, base, ordem = null) {
  const st = { ...base, ajustes: { ...base.ajustes } };
  for (const c of COLECOES) {
    const vivos = new Map();
    for (const [k, u] of Object.entries(doc)) {
      if (k.startsWith(`c:${c}:`) && u && u.v) vivos.set(u.v.id, u.v);
    }
    const lista = [];
    for (const item of (ordem && ordem[c]) || []) {
      if (vivos.has(item.id)) { lista.push(vivos.get(item.id)); vivos.delete(item.id); }
    }
    for (const id of [...vivos.keys()].sort()) lista.push(vivos.get(id));
    st[c] = lista;
  }
  for (const [k, u] of Object.entries(doc)) {
    if (!u || u.v === null) continue;
    if (k.startsWith('a:')) st.ajustes[k.slice(2)] = u.v;
    else if (k === 'f:feriadosExtras') st.feriadosExtras = u.v;
    else if (k.startsWith('t:')) st[k.slice(2)] = u.v;
  }
  for (const k of TOPO) {
    const u = doc[`t:${k}`];
    if (u && u.v === null) delete st[k];
  }
  return st;
}

// Meta local que corresponde a um documento (depois de juntar com a nuvem).
export function metaDoDocumento(doc) {
  const meta = metaVazia();
  for (const [k, u] of Object.entries(doc)) {
    if (!u) continue;
    if (u.v === null) meta.apagados[k] = u.t;
    else meta.t[k] = u.t;
  }
  return meta;
}

// Marcas de apagado com mais de 120 dias já chegaram a todos os aparelhos em uso: saem do documento.
export function limparApagados(doc, agora, dias = 120) {
  const limite = agora - dias * 86400000;
  for (const [k, u] of Object.entries(doc)) if (u && u.v === null && u.t < limite) delete doc[k];
  return doc;
}

// Dois documentos são iguais se toda unidade tem o mesmo valor e o mesmo momento.
export function iguais(a, b) {
  const ka = Object.keys(a || {});
  if (ka.length !== Object.keys(b || {}).length) return false;
  for (const k of ka) {
    const x = a[k];
    const y = b[k];
    if (!y || x.t !== y.t || JSON.stringify(x.v) !== JSON.stringify(y.v)) return false;
  }
  return true;
}

// Escolha na primeira conexão de um aparelho que já tem dados próprios.
// 'juntar': une os dois lados; 'nuvem': fica só o que está na nuvem; 'aparelho': o deste aparelho vale mais.
export function primeiraJuncao(local, remoto, modo, agora) {
  if (!remoto || modo === 'aparelho') {
    const r = remoto ? { ...remoto } : {};
    // O que existe só na nuvem e não neste aparelho é apagado lá também.
    for (const k of Object.keys(r)) if (!(k in local)) r[k] = { v: null, t: agora };
    const loc = {};
    for (const [k, u] of Object.entries(local)) loc[k] = { v: u.v, t: agora };
    return mesclar(r, loc);
  }
  if (modo === 'nuvem') return { ...remoto };
  return mesclar(local, remoto);
}
