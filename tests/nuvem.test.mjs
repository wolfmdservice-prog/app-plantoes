import test from 'node:test';
import assert from 'node:assert/strict';

// Armazenamento e servidor do Supabase de mentira, para testar sem internet.
const guardado = new Map();
globalThis.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => guardado.set(k, String(v)),
  removeItem: (k) => guardado.delete(k),
};

const servidor = { linha: null, pedidos: [], codigo: '123456', conflitoUmaVez: false };
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url);
  const corpo = op.body ? JSON.parse(op.body) : null;
  servidor.pedidos.push(`${op.method || 'GET'} ${u.pathname}`);
  const resp = (status, dados) => ({ ok: status < 300, status, text: async () => (dados === undefined ? '' : JSON.stringify(dados)) });
  if (u.pathname === '/auth/v1/otp') return resp(200, {});
  if (u.pathname === '/auth/v1/verify') {
    if (corpo.token_hash) {
      if (corpo.token_hash !== 'hash-bom') return resp(403, { msg: 'Email link is invalid or has expired' });
      return resp(200, { access_token: 'acesso', refresh_token: 'renova', expires_in: 3600, user: { id: 'u1', email: 'pessoa@exemplo.com' } });
    }
    if (corpo.token !== servidor.codigo) return resp(403, { msg: 'Token has expired or is invalid' });
    return resp(200, { access_token: 'acesso', refresh_token: 'renova', expires_in: 3600, user: { id: 'u1', email: corpo.email } });
  }
  if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') {
    if (corpo.password !== servidor.senha) return resp(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
    return resp(200, { access_token: 'acesso', refresh_token: 'renova', expires_in: 3600, user: { id: 'u1', email: corpo.email } });
  }
  if (u.pathname === '/auth/v1/user' && op.method === 'PUT') {
    assert.equal(op.headers.Authorization, 'Bearer acesso');
    servidor.senha = corpo.password;
    return resp(200, { id: 'u1' });
  }
  if (u.pathname === '/auth/v1/settings') return resp(200, { disable_signup: servidor.cadastroFechado === true });
  if (u.pathname === '/rest/v1/estados') {
    if (!op.headers.Authorization) {
      if (servidor.semTabela) return resp(404, { code: 'PGRST205', message: 'Could not find the table' });
      return resp(401, { code: '42501', message: 'permission denied for table estados' });
    }
    assert.equal(op.headers.Authorization, 'Bearer acesso');
    const m = op.method || 'GET';
    if (m === 'GET') return resp(200, servidor.linha ? [structuredClone(servidor.linha)] : []);
    if (m === 'POST') {
      if (servidor.linha) return resp(409, { message: 'duplicate key' });
      servidor.linha = { dados: corpo.dados, versao: 1 };
      return resp(201);
    }
    if (m === 'PATCH') {
      const v = Number(u.searchParams.get('versao').replace('eq.', ''));
      if (servidor.conflitoUmaVez) {
        servidor.conflitoUmaVez = false;
        servidor.linha.versao += 1;
        servidor.linha.dados['c:servicos:outro'] = { v: { id: 'outro', nome: 'Outro aparelho' }, t: Date.now() };
        return resp(200, []);
      }
      if (!servidor.linha || servidor.linha.versao !== v) return resp(200, []);
      servidor.linha = { dados: corpo.dados, versao: corpo.versao };
      return resp(200, [servidor.linha]);
    }
  }
  return resp(404, { message: 'não achei' });
};

const { store, estadoVazio } = await import('../js/store.js');
const { nuvem } = await import('../js/nuvem.js');

test('entrar com código, subir os dados, receber de outro aparelho e juntar no conflito', async () => {
  store.carregar();
  const st = estadoVazio();
  st.iniciado = true;
  st.servicos = [{ id: 's1', nome: 'Hospital Exemplo', cor: '#123' }];
  store.substituir(st);

  nuvem.iniciar();
  assert.equal(nuvem.configurada(), false);
  nuvem.definirProjeto('https://exemplo.supabase.co/', 'chave-publica-de-teste-bem-comprida');
  assert.equal(nuvem.configurada(), true);
  await assert.rejects(nuvem.enviarCodigo('sem-arroba'));
  await nuvem.enviarCodigo('Pessoa@Exemplo.com');
  await assert.rejects(nuvem.confirmarCodigo('000000'), /vencido ou já usado/);
  await nuvem.confirmarCodigo('123 456');
  assert.equal(nuvem.conectado(), true);
  assert.equal(nuvem.cfg.sessao.email, 'pessoa@exemplo.com');

  // primeira vez, nuvem vazia: sobe o que está no aparelho
  let r = await nuvem.sincronizar();
  assert.equal(r.ok, true);
  assert.equal(servidor.linha.versao, 1);
  assert.equal(servidor.linha.dados['c:servicos:s1'].v.nome, 'Hospital Exemplo');

  // outro aparelho apaga o serviço e cria um plantão
  servidor.linha.versao = 2;
  servidor.linha.dados['c:servicos:s1'] = { v: null, t: Date.now() + 5 };
  servidor.linha.dados['c:plantoes:p7'] = { v: { id: 'p7', servicoId: 's2', data: '2026-12-20', inicio: '07:00', fim: '19:00' }, t: Date.now() + 5 };
  r = await nuvem.sincronizar();
  assert.equal(r.ok, true);
  assert.equal(store.state.servicos.length, 0);
  assert.deepEqual(store.state.plantoes.map((p) => p.id), ['p7']);

  // só a nuvem mudou: atualiza sem perguntar
  servidor.linha.versao += 1;
  servidor.linha.dados['a:moeda'] = { v: 'BRL', t: Date.now() + 6 };
  r = await nuvem.sincronizar();
  assert.equal(r.ok, true);
  assert.equal(r.recebeu, true);

  // alteração local enquanto outro aparelho grava no meio: os dois mudaram, então pergunta
  store.mudar((s) => { s.ajustes.tema = 'ambar'; });
  servidor.conflitoUmaVez = true;
  r = await nuvem.sincronizar();
  assert.equal(r.escolher, true);
  assert.equal(r.conflito, true);
  assert.ok(r.pendentes >= 1);
  r = await nuvem.sincronizar('juntar');
  assert.equal(r.ok, true);
  assert.equal(store.state.ajustes.tema, 'ambar');
  assert.ok(store.state.servicos.some((s) => s.id === 'outro'));
  assert.equal(servidor.linha.dados['a:tema'].v, 'ambar');

  // sem internet: guarda o erro e não perde nada
  const fetchBom = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
  nuvem.cfg.sessao.expira = Date.now() + 3600000;
  r = await nuvem.sincronizar();
  assert.equal(r.ok, false);
  assert.match(nuvem.cfg.erro, /Sem conexão/);
  globalThis.fetch = fetchBom;

  await nuvem.sair();
  assert.equal(nuvem.conectado(), false);
  assert.equal(store.state.ajustes.tema, 'ambar');
  clearTimeout(nuvem.timer);
});

test('primeira conexão de um aparelho com dados próprios pede a escolha', async () => {
  servidor.linha = { versao: 1, dados: { 'c:servicos:R': { v: { id: 'R', nome: 'Da nuvem' }, t: 50 }, 't:iniciado': { v: true, t: 50 } } };
  const st = estadoVazio();
  st.iniciado = true;
  st.servicos = [{ id: 'L', nome: 'Deste aparelho' }];
  store.substituir(st);
  await nuvem.enviarCodigo('pessoa@exemplo.com');
  await nuvem.confirmarCodigo('123456');
  let r = await nuvem.sincronizar();
  assert.equal(r.escolher, true);
  r = await nuvem.sincronizar('juntar');
  assert.equal(r.ok, true);
  assert.deepEqual(store.state.servicos.map((s) => s.id).sort(), ['L', 'R']);
  clearTimeout(nuvem.timer);
});

test('entra colando o link do e-mail, e avisa quando o link venceu', async () => {
  await nuvem.sair().catch(() => {});
  nuvem.cfg.emailPendente = 'pessoa@exemplo.com';
  await assert.rejects(
    nuvem.confirmarCodigo('https://x.supabase.co/auth/v1/verify?token=velho&type=magiclink&redirect_to=https://a.b/'),
    /MAIS NOVO/,
  );
  await assert.rejects(nuvem.confirmarCodigo('https://exemplo.com/sem-token'), /não parece/);
  await nuvem.confirmarCodigo('https://x.supabase.co/auth/v1/verify?token=hash-bom&type=magiclink&redirect_to=https://a.b/');
  assert.equal(nuvem.conectado(), true);
  assert.equal(nuvem.cfg.emailPendente, undefined);
  await nuvem.sair().catch(() => {});
  assert.equal(nuvem.entrarPeloHash('error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'), 'erro');
  assert.match(nuvem.cfg.erro, /MAIS NOVO/);
  assert.equal(nuvem.conectado(), false);
});


test('cria a senha no aparelho conectado e entra com ela em outro', async () => {
  await nuvem.sair().catch(() => {});
  nuvem.cfg.emailPendente = 'pessoa@exemplo.com';
  await nuvem.confirmarCodigo(servidor.codigo);
  await assert.rejects(nuvem.definirSenha('curta'), /8 caracteres/);
  await nuvem.definirSenha('senha-boa-123');
  assert.equal(nuvem.cfg.temSenha, true);
  await nuvem.sair().catch(() => {});
  await assert.rejects(nuvem.entrarComSenha('pessoa@exemplo.com', 'errada'), /senha errados/);
  await nuvem.entrarComSenha('Pessoa@Exemplo.com ', 'senha-boa-123');
  assert.equal(nuvem.conectado(), true);
  assert.equal(nuvem.cfg.sessao.email, 'pessoa@exemplo.com');
});

test('dados diferentes: ficar com a nuvem ou com o aparelho', async () => {
  const st = estadoVazio();
  st.iniciado = true;
  st.servicos = [{ id: 'a1', nome: 'Aparelho', cor: '#123' }];
  store.substituir(st);
  servidor.linha = null;
  servidor.cadastroFechado = false;
  nuvem.cfg.emailPendente = 'pessoa@exemplo.com';
  await nuvem.confirmarCodigo(servidor.codigo);
  let r = await nuvem.sincronizar();
  assert.equal(r.ok, true);
  const conflito = async () => {
    await new Promise((ok) => setTimeout(ok, 5));
    store.mudar((s) => { s.servicos.push({ id: 'l' + Date.now(), nome: 'Novo aqui', cor: '#111' }); });
    servidor.linha.versao += 1;
    servidor.linha.dados['c:servicos:n' + Date.now()] = { v: { id: 'n', nome: 'Novo lá', cor: '#222' }, t: Date.now() + 10 };
    const x = await nuvem.sincronizar();
    assert.equal(x.conflito, true);
    assert.ok(x.datas.aparelho && x.datas.nuvem);
    assert.ok(x.datas.nuvem > x.datas.aparelho, 'a nuvem foi alterada por último');
  };
  await conflito();
  r = await nuvem.sincronizar('nuvem');
  assert.equal(r.ok, true);
  assert.ok(r.datas && r.datas.nuvem);
  assert.deepEqual(nuvem.cfg.datas, r.datas);
  assert.deepEqual(store.state.servicos.map((s) => s.nome).sort(), ['Aparelho', 'Novo lá']);
  await conflito();
  r = await nuvem.sincronizar('aparelho');
  assert.equal(r.ok, true);
  const nomesNuvem = Object.entries(servidor.linha.dados).filter(([k, u]) => k.startsWith('c:servicos:') && u.v).map(([, u]) => u.v.nome).sort();
  assert.deepEqual(nomesNuvem, store.state.servicos.map((s) => s.nome).sort());
  assert.ok(nomesNuvem.includes('Novo aqui'));
  // depois de escolher, a próxima sincronização não pergunta de novo
  r = await nuvem.sincronizar();
  assert.equal(r.ok, true);
  await nuvem.sair();
  clearTimeout(nuvem.timer);
});
