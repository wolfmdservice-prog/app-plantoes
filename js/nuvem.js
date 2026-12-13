// Sincronização com o Supabase: entrar com código enviado por e-mail, enviar e receber os dados.
// Fala direto com a API do Supabase (sem biblioteca). Os dados de todos os aparelhos ficam numa
// linha da tabela `estados`, só da pessoa que entrou (regras em SUPABASE.md).

import { store } from './store.js';
import { documento, mesclar, deduplicar, limparApagados, iguais, primeiraJuncao } from './sincronia.js';
import { SUPABASE_URL, SUPABASE_CHAVE } from './config.js';

const CHAVE = 'app-plantoes:nuvem';

function ler() {
  try {
    return JSON.parse(globalThis.localStorage.getItem(CHAVE)) || {};
  } catch (e) {
    return {};
  }
}

function lerJWT(t) {
  try {
    const b = String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const txt = decodeURIComponent(Array.from(atob(b + '==='.slice((b.length + 3) % 4)), (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
    return JSON.parse(txt) || {};
  } catch (e) {
    return {};
  }
}

export const nuvem = {
  cfg: {},
  ocupado: false,
  pendente: false,
  timer: null,
  aoStatus: null,

  iniciar() {
    this.cfg = ler();
    return this;
  },

  gravar() {
    try {
      globalThis.localStorage.setItem(CHAVE, JSON.stringify(this.cfg));
    } catch (e) {
      /* sem armazenamento */
    }
    if (typeof this.aoStatus === 'function') this.aoStatus();
  },

  url() {
    return String(this.cfg.url || SUPABASE_URL || '').trim().replace(/\/+$/, '');
  },
  chave() {
    return String(this.cfg.chave || SUPABASE_CHAVE || '').trim();
  },
  configurada() {
    return /^https:\/\/[a-z0-9.-]+$/i.test(this.url()) && this.chave().length > 20;
  },
  conectado() {
    return !!(this.cfg.sessao && this.cfg.sessao.refresh);
  },

  definirProjeto(url, chave) {
    this.cfg.url = String(url || '').trim().replace(/\/+$/, '');
    this.cfg.chave = String(chave || '').trim();
    this.gravar();
  },

  async req(caminho, { method = 'GET', body, token, prefer } = {}) {
    const h = { apikey: this.chave(), 'Content-Type': 'application/json' };
    // A chave pública vai só em apikey (a chave nova sb_publishable_ não é aceita como Bearer).
    if (token) h.Authorization = `Bearer ${token}`;
    if (prefer) h.Prefer = prefer;
    let r;
    try {
      r = await fetch(this.url() + caminho, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      const err = new Error('Sem conexão com a internet. Tento de novo quando voltar.');
      err.rede = true;
      throw err;
    }
    const txt = await r.text();
    let dados = null;
    try { dados = txt ? JSON.parse(txt) : null; } catch (e) { dados = txt; }
    if (!r.ok) {
      const msg = (dados && (dados.msg || dados.message || dados.error_description || dados.error)) || `Erro ${r.status}`;
      const err = new Error(String(msg));
      err.status = r.status;
      err.dados = dados;
      throw err;
    }
    return dados;
  },

  // ---------- Entrar ----------
  async enviarCodigo(email) {
    const e = String(email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('Confira o e-mail.');
    // O e-mail padrão do Supabase traz um link; ele volta para este endereço já com a entrada feita.
    const volta = typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? location.origin + location.pathname : '';
    const q = volta ? `?redirect_to=${encodeURIComponent(volta)}` : '';
    await this.req('/auth/v1/otp' + q, { method: 'POST', body: { email: e, create_user: true } });
    this.cfg.emailPendente = e;
    this.cfg.erro = null;
    this.gravar();
  },

  // Aceita o código de 6 números, o link do e-mail colado, ou o endereço que o link abriu.
  async confirmarCodigo(codigo) {
    const texto = String(codigo || '').trim();
    if (/access_token=|error=/.test(texto)) {
      const r = this.entrarPeloHash(texto.slice(texto.indexOf('#') + 1));
      if (r !== 'entrou') throw new Error(this.cfg.erro || 'Esse link não valeu. Peça outro.');
      return;
    }
    let corpo;
    const link = /^https?:\/\//i.test(texto) ? texto : '';
    if (link) {
      let u;
      try { u = new URL(link); } catch (e) { throw new Error('Esse link não parece o do e-mail.'); }
      const th = u.searchParams.get('token') || u.searchParams.get('token_hash');
      if (!th) throw new Error('Esse link não parece o do e-mail. Copie o link do botão do e-mail.');
      let tipo = u.searchParams.get('type') || 'email';
      if (!/^(magiclink|signup|email|invite)$/.test(tipo)) tipo = 'email';
      corpo = { type: tipo, token_hash: th };
    } else {
      const email = this.cfg.emailPendente;
      const token = texto.replace(/\D/g, '');
      if (!email) throw new Error('Peça o código primeiro.');
      if (token.length < 6) throw new Error('Cole o link do e-mail ou digite o código.');
      corpo = { type: 'email', email, token };
    }
    let s;
    try {
      s = await this.req('/auth/v1/verify', { method: 'POST', body: corpo });
    } catch (e) {
      if (e.status && e.status < 500) throw new Error('Link ou código vencido ou já usado. Só o e-mail MAIS NOVO vale, uma vez. Peça outro.');
      throw e;
    }
    this.guardarSessao(s, this.cfg.emailPendente);
    delete this.cfg.emailPendente;
    this.cfg.jaSincronizou = false;
    this.cfg.erro = null;
    this.gravar();
  },

  // Ao abrir pelo link do e-mail, o endereço chega com #access_token=...&refresh_token=...
  // Guarda a entrada e limpa o endereço. Devolve 'entrou', 'erro' ou null.
  lerRetornoDoLink() {
    if (typeof location === 'undefined') return null;
    const h = location.hash.replace(/^#/, '');
    if (!/(^|&)(access_token|error_description|error)=/.test(h)) return null;
    const r = this.entrarPeloHash(h);
    try { history.replaceState(null, '', location.pathname + location.search + '#ajustes'); } catch (e) { location.hash = '#ajustes'; }
    return r;
  },

  entrarPeloHash(h) {
    const p = new URLSearchParams(h);
    if (!p.get('access_token') || !p.get('refresh_token') || !lerJWT(p.get('access_token')).sub) {
      const venceu = /expired|invalid/i.test(`${p.get('error_code') || ''} ${p.get('error_description') || ''}`);
      this.cfg.erro = venceu
        ? 'Esse link venceu ou já foi usado. Cada pedido novo cancela o link anterior: use só o e-mail MAIS NOVO.'
        : 'O link do e-mail não valeu. Peça outro.';
      this.gravar();
      return 'erro';
    }
    const dados = lerJWT(p.get('access_token'));
    this.guardarSessao({
      access_token: p.get('access_token'),
      refresh_token: p.get('refresh_token'),
      expires_in: p.get('expires_in'),
      user: { id: dados.sub, email: dados.email },
    }, this.cfg.emailPendente);
    delete this.cfg.emailPendente;
    this.cfg.jaSincronizou = false;
    this.cfg.erro = null;
    this.gravar();
    return 'entrou';
  },

  guardarSessao(s, email) {
    this.cfg.sessao = {
      acesso: s.access_token,
      refresh: s.refresh_token,
      expira: Date.now() + (Number(s.expires_in) || 3600) * 1000,
      uid: (s.user && s.user.id) || (this.cfg.sessao && this.cfg.sessao.uid),
      email: (s.user && s.user.email) || email || (this.cfg.sessao && this.cfg.sessao.email),
    };
  },

  async token() {
    const s = this.cfg.sessao;
    if (!s) throw new Error('Entre com seu e-mail para sincronizar.');
    if (s.expira - 60000 > Date.now()) return s.acesso;
    try {
      const n = await this.req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh } });
      this.guardarSessao(n);
      this.gravar();
      return this.cfg.sessao.acesso;
    } catch (e) {
      if (e.rede) throw e;
      this.cfg.sessao = null;
      this.gravar();
      throw new Error('Sua entrada venceu. Entre de novo com o código do e-mail.');
    }
  },

  async sair() {
    const s = this.cfg.sessao;
    this.cfg.sessao = null;
    this.cfg.jaSincronizou = false;
    this.cfg.ultima = null;
    this.cfg.erro = null;
    this.gravar();
    if (s && s.acesso) this.req('/auth/v1/logout', { method: 'POST', token: s.acesso }).catch(() => {});
  },

  // ---------- Dados ----------
  // ---------- Autoteste ----------
  // Confere passo a passo o que a sincronização precisa. Cada item: { ok: true | false | null, titulo, detalhe }.
  // null = só informação ou algo que o app não consegue conferir sozinho.
  async diagnostico() {
    const itens = [];
    const add = (ok, titulo, detalhe = '') => itens.push({ ok, titulo, detalhe });
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    add(online, 'Internet', online ? 'Conectado.' : 'Sem internet agora. Conecte e teste de novo.');

    const chave = this.chave();
    if (!this.url() && !chave) {
      add(false, 'Projeto do Supabase', 'Ainda não configurado. Cole o endereço e a chave pública acima e toque em Salvar projeto.');
      return itens;
    }
    const papel = chave.split('.').length === 3 ? lerJWT(chave).role : '';
    if (/^sb_secret_/i.test(chave) || papel === 'service_role') {
      add(false, 'Chave do projeto', 'Esta é a chave SECRETA. Troque já pela chave pública (sb_publishable_ ou anon) e, no Supabase, gere uma secreta nova.');
      return itens;
    }
    if (!this.configurada()) {
      add(false, 'Projeto do Supabase', 'Endereço ou chave incompletos. O endereço é https://xxxx.supabase.co e a chave começa com sb_publishable_ (ou é a anon).');
      return itens;
    }
    add(true, 'Projeto do Supabase', this.url());

    let ajustesAuth = null;
    try {
      ajustesAuth = await this.req('/auth/v1/settings');
      add(true, 'Projeto responde e aceita a chave');
    } catch (e) {
      if (e.rede) add(false, 'Projeto responde', 'Não respondeu. Confira o endereço. Se o projeto ficou 7 dias sem uso, ele pausa: no painel do Supabase, toque em Restore.');
      else add(false, 'Chave aceita', `O Supabase recusou a chave (${e.status}). Copie de novo a chave pública em Project Settings > API Keys.`);
      return itens;
    }

    try {
      await this.req('/rest/v1/estados?select=user_id&limit=1');
      add(true, 'Tabela de dados (estados)', 'Existe.');
    } catch (e) {
      const cod = (e.dados && e.dados.code) || '';
      if (cod === '42501' || e.status === 401) add(true, 'Tabela de dados (estados)', 'Existe e está protegida.');
      else if (cod === 'PGRST205' || cod === '42P01' || e.status === 404) add(false, 'Tabela de dados (estados)', 'Não existe. Rode o SQL do passo 1 no SQL Editor do Supabase.');
      else add(null, 'Tabela de dados (estados)', `Não consegui conferir (${e.status || ''} ${e.message}).`);
    }

    const conectado = this.conectado();
    const cadastroAberto = !(ajustesAuth && ajustesAuth.disable_signup);
    if (!cadastroAberto) add(true, 'Cadastro de contas novas', 'Fechado. Só a sua conta entra.');
    else if (conectado) add(false, 'Cadastro de contas novas', 'Ainda aberto. Feche em Authentication > Sign In / Providers > Allow new users to sign up.');
    else add(null, 'Cadastro de contas novas', 'Aberto. Feche só DEPOIS de entrar pela primeira vez.');

    if (!conectado) {
      add(null, 'Retorno do link do e-mail', `Confira em Authentication > URL Configuration: Site URL e Redirect URL = ${typeof location !== 'undefined' ? location.origin + location.pathname : 'endereço do app'}`);
      add(false, 'Entrada neste aparelho', this.cfg.emailPendente
        ? `Esperando o link enviado para ${this.cfg.emailPendente}. Use só o e-mail MAIS NOVO.`
        : 'Ainda não entrou. Digite seu e-mail e toque em Enviar código, uma vez só.');
      return itens;
    }

    let token;
    try {
      token = await this.token();
      add(true, 'Entrada neste aparelho', `Conectado como ${this.cfg.sessao.email || 'sua conta'}. A entrada se renova sozinha.`);
    } catch (e) {
      add(false, 'Entrada neste aparelho', e.message);
      return itens;
    }
    try {
      const linha = await this.puxar(token);
      const n = linha && linha.dados ? Object.entries(linha.dados).filter(([k, u]) => k.startsWith('c:') && u && u.v).length : 0;
      add(true, 'Leitura da sua conta', linha ? `A conta guarda ${n} itens (serviços, plantões e recebimentos).` : 'Conta ainda vazia. Ela recebe os dados na primeira sincronização.');
    } catch (e) {
      add(false, 'Leitura da sua conta', `Não consegui ler (${e.message}). Confira se o SQL do passo 1 rodou inteiro.`);
    }
    if (this.cfg.erro) add(false, 'Última sincronização', this.cfg.erro);
    else if (this.cfg.ultima) add(true, 'Última sincronização', new Date(this.cfg.ultima).toLocaleString('pt-BR'));
    else add(null, 'Última sincronização', 'Ainda não sincronizou. Toque em Sincronizar agora.');
    return itens;
  },

  async puxar(token) {
    const uid = this.cfg.sessao.uid;
    const linhas = await this.req(`/rest/v1/estados?select=dados,versao&user_id=eq.${encodeURIComponent(uid)}`, { token });
    return Array.isArray(linhas) && linhas[0] ? linhas[0] : null;
  },

  async enviar(token, doc, remoto) {
    const uid = this.cfg.sessao.uid;
    if (!remoto) {
      try {
        await this.req('/rest/v1/estados', { method: 'POST', token, prefer: 'return=minimal', body: { user_id: uid, dados: doc, versao: 1 } });
        return true;
      } catch (e) {
        if (e.status === 409) return false; // outro aparelho criou antes: junta de novo
        throw e;
      }
    }
    const r = await this.req(`/rest/v1/estados?user_id=eq.${encodeURIComponent(uid)}&versao=eq.${remoto.versao}`, {
      method: 'PATCH', token, prefer: 'return=representation',
      body: { dados: doc, versao: remoto.versao + 1, atualizado_em: new Date().toISOString() },
    });
    return Array.isArray(r) && r.length > 0; // vazio: outro aparelho gravou no meio; junta de novo
  },

  // Tem dados neste aparelho. Mesmo os que começaram como exemplo podem já ter sido editados,
  // então nunca são descartados sem perguntar.
  temDadosProprios() {
    const st = store.state;
    return !!(st.iniciado && (st.servicos.length || st.plantoes.length || st.recorrencias.length || st.pagamentos.length));
  },

  // modo só na primeira vez, quando este aparelho e a nuvem já têm dados: 'juntar', 'nuvem' ou 'aparelho'.
  async sincronizar(modo) {
    if (!this.configurada() || !this.conectado()) return { ok: false };
    if (this.ocupado) { this.pendente = true; return { ok: false, ocupado: true }; }
    this.ocupado = true;
    try {
      const token = await this.token();
      for (let tentativa = 0; tentativa < 4; tentativa++) {
        const agora = Date.now();
        const remoto = await this.puxar(token);
        const local = documento(store.state, store.meta);
        let doc;
        if (!this.cfg.jaSincronizou) {
          if (remoto && this.temDadosProprios() && !modo) return { ok: false, escolher: true };
          if (remoto && !this.temDadosProprios()) doc = { ...remoto.dados };
          else doc = primeiraJuncao(local, remoto && remoto.dados, remoto ? (modo || 'juntar') : 'aparelho', agora);
        } else {
          doc = mesclar(local, (remoto && remoto.dados) || {});
        }
        deduplicar(doc, agora);
        limparApagados(doc, agora);
        if (!remoto || !iguais(doc, remoto.dados)) {
          const foi = await this.enviar(token, doc, remoto);
          if (!foi) continue;
        }
        if (!iguais(doc, local)) store.aplicarDocumento(doc);
        this.cfg.jaSincronizou = true;
        this.cfg.ultima = Date.now();
        this.cfg.erro = null;
        this.gravar();
        return { ok: true };
      }
      throw new Error('Outro aparelho estava gravando ao mesmo tempo. Tento de novo em instantes.');
    } catch (e) {
      this.cfg.erro = e.message;
      this.gravar();
      return { ok: false, erro: e.message, rede: !!e.rede };
    } finally {
      this.ocupado = false;
      if (this.pendente) {
        this.pendente = false;
        this.agendar(1500);
      }
    }
  },

  // Sincroniza logo depois de uma alteração (espera um pouco para juntar várias).
  agendar(ms = 2500) {
    if (!this.conectado() || !this.cfg.jaSincronizou) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.sincronizar(), ms);
  },

  // Liga os gatilhos: ao abrir, ao voltar para o app, ao voltar a internet e a cada 2 minutos.
  ligarAutomatico() {
    store.aoGravar = () => this.agendar();
    const tentar = () => { if (this.conectado() && this.cfg.jaSincronizou) this.sincronizar(); };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', tentar);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tentar(); });
      setInterval(() => { if (document.visibilityState === 'visible') tentar(); }, 120000);
    }
    tentar();
  },
};
