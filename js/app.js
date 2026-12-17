// Início do app: carrega os dados, escolhe a tela pelo endereço (#rota) e desenha.

import { store } from './store.js';
import { hoje, chaveMes } from './util.js';
import { aplicarTema, prepararDownloads, aviso } from './ui.js';
import { nuvem } from './nuvem.js';
import * as calendario from './views/calendario.js';
import * as dia from './views/dia.js';
import * as plantao from './views/plantao.js';
import * as recebimentos from './views/recebimentos.js';
import * as calotes from './views/calotes.js';
import * as servicos from './views/servicos.js';
import * as servico from './views/servico.js';
import * as ajustes from './views/ajustes.js';

prepararDownloads();
import * as inicio from './views/inicio.js';

const raiz = document.getElementById('app');

// Rotas: #nome ou #nome-argumento (só letras, números e hífens).
function lerRota() {
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (h === 'servico-novo') return { nome: 'servico', arg: '' };
  const m = /^([a-z]+)(?:-(.+))?$/.exec(h);
  if (!m) return { nome: 'calendario', arg: '' };
  return { nome: m[1], arg: m[2] || '' };
}

const TELAS = {
  calendario, dia, novo: plantao, plantao, recebimentos, calotes, servicos, servico, ajustes, inicio,
};

let ultimaRota = '';
let visita = 0;

function desenhar() {
  const st = store.state;
  let rota = lerRota();
  if (!st.iniciado && rota.nome !== 'inicio') rota = { nome: 'inicio', arg: '' };
  const tela = TELAS[rota.nome] || calendario;
  const chave = rota.nome + '-' + rota.arg;
  const novaTela = chave !== ultimaRota;
  if (novaTela) {
    visita++;
    ultimaRota = chave;
  }
  aplicarTema(st.ajustes && st.ajustes.tema);
  const ctx = { st, rota, visita, hoje: hoje(), mesAtual: chaveMes(hoje()) };
  raiz.innerHTML = tela.render(ctx);
  if (tela.ligar) tela.ligar(raiz, ctx);
  if (novaTela) window.scrollTo(0, 0);
}

store.carregar();
nuvem.iniciar();
const retornoLink = nuvem.lerRetornoDoLink();
store.ouvintes.add(desenhar);
window.addEventListener('hashchange', desenhar);
desenhar();

// Sincronização: redesenha Ajustes quando o status muda (sem atrapalhar quem está digitando).
nuvem.aoStatus = () => {
  if (lerRota().nome !== 'ajustes') return;
  const foco = document.activeElement;
  if (foco && /^(INPUT|TEXTAREA|SELECT)$/.test(foco.tagName)) return;
  desenhar();
};
// Sincronização automática (ao abrir, ao voltar para o app, a cada 2 minutos e depois de cada alteração):
// se aparelho e nuvem mudaram ao mesmo tempo, pergunta o que fica; se só a nuvem mudou, avisa.
let adiadoAte = 0;
nuvem.aoResultado = async (r) => {
  if (!r) return;
  if (r.escolher && r.conflito) {
    if (Date.now() < adiadoAte) return;
    const m = await ajustes.escolherDados(r);
    if (!m) { adiadoAte = Date.now() + 10 * 60000; return aviso('Nada foi mudado. Pergunto de novo em alguns minutos.'); }
    const r2 = await nuvem.sincronizar(m);
    aviso(r2.ok ? `Sincronizado. ${ajustes.resumoDatas(r2.datas)}`.trim() : r2.erro || 'Não sincronizou. Tento de novo em instantes.');
  } else if (r.ok && r.recebeu) {
    aviso(`Atualizado com as alterações de outro aparelho. ${ajustes.resumoDatas(r.datas)}`.trim());
  }
};
nuvem.ligarAutomatico();
if (retornoLink === 'entrou') ajustes.sincronizarAgora(true);
else if (retornoLink === 'erro') desenhar();

// Funciona sem internet depois da primeira visita (quando o navegador permite).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  try {
    const jaTinha = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    // Ao voltar para o app, procura versão nova. Quando ela assume, recarrega se você não estiver
    // no meio de um formulário; se estiver, recarrega ao sair dele.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      navigator.serviceWorker.getRegistration().then((reg) => reg && reg.update()).catch(() => {});
    });
    let recarregar = false;
    const seguro = () => {
      const r = lerRota().nome;
      const foco = document.activeElement;
      return !['novo', 'plantao', 'servico'].includes(r) && !document.querySelector('.fundo-dialogo')
        && !(foco && /^(INPUT|TEXTAREA|SELECT)$/.test(foco.tagName));
    };
    const tentarRecarregar = () => { if (recarregar && seguro()) location.reload(); };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!jaTinha) return;
      recarregar = true;
      tentarRecarregar();
    });
    window.addEventListener('hashchange', () => setTimeout(tentarRecarregar, 300));
  } catch (e) {
    /* prévia sem service worker */
  }
}
