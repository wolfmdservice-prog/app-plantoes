// Início do app: carrega os dados, escolhe a tela pelo endereço (#rota) e desenha.

import { store } from './store.js';
import { hoje, chaveMes } from './util.js';
import { aplicarTema, prepararDownloads } from './ui.js';
import { nuvem } from './nuvem.js';
import * as calendario from './views/calendario.js';
import * as dia from './views/dia.js';
import * as plantao from './views/plantao.js';
import * as recebimentos from './views/recebimentos.js';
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
  calendario, dia, novo: plantao, plantao, recebimentos, servicos, servico, ajustes, inicio,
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
nuvem.ligarAutomatico();
if (retornoLink === 'entrou') ajustes.sincronizarAgora(true);
else if (retornoLink === 'erro') desenhar();

// Funciona sem internet depois da primeira visita (quando o navegador permite).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  try {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  } catch (e) {
    /* prévia sem service worker */
  }
}
