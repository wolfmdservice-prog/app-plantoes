// Peças de interface compartilhadas: ícones, cabeçalhos, barra inferior,
// diálogos e aviso flutuante. Sem alert/confirm do navegador.

import { esc } from './util.js';

const sv = (d, w = 20, extra = '') =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" style="stroke-width:1.6px;stroke-linecap:round;stroke-linejoin:round"${extra}>${d}</svg>`;

export const ICONES = {
  calendario: sv('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  recebimentos: sv('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 10v4M18 10v4"/>'),
  mais: sv('<path d="M12 5v14M5 12h14"/>', 24, ' style="stroke-width:2.4px;stroke-linecap:round"'),
  servicos: sv('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 8v6M9 11h6"/>'),
  ajustes: sv('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  voltar: sv('<path d="M15 5l-7 7 7 7"/>', 18, ' style="stroke-width:2px"'),
  avancar: sv('<path d="M9 5l7 7-7 7"/>', 18, ' style="stroke-width:2px"'),
  fechar: sv('<path d="M6 6l12 12M18 6L6 18"/>', 18, ' style="stroke-width:2px"'),
  lixo: sv('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', 18),
  copiar: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', 18),
  download: sv('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 18),
  repetir: sv('<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>', 12, ' style="stroke-width:2px"'),
  mapa: sv('<path d="M12 21s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>', 16),
  editar: sv('<path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/>', 18),
  sol: `<svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true" style="stroke-width:1.8px;stroke-linecap:round"><circle cx="8" cy="8" r="3"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3"/></svg>`,
  lua: `<svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true" style="stroke-width:1.8px"><path d="M13.5 9.8A5.8 5.8 0 1 1 6.2 2.5a4.6 4.6 0 0 0 7.3 7.3z"/></svg>`,
  solMini: `<svg width="8" height="8" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true" style="stroke-width:1.8px;stroke-linecap:round"><circle cx="8" cy="8" r="3"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3"/></svg>`,
  luaMini: `<svg width="8" height="8" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true" style="stroke-width:1.8px"><path d="M13.5 9.8A5.8 5.8 0 1 1 6.2 2.5a4.6 4.6 0 0 0 7.3 7.3z"/></svg>`,
  chip: `<svg class="marca-chip" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" style="stroke-width:1.4px"><rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9.5" y="9.5" width="5" height="5" fill="currentColor" stroke="none"/><path d="M9 2v4M12 2v4M15 2v4M9 18v4M12 18v4M15 18v4M2 9h4M2 12h4M2 15h4M18 9h4M18 12h4M18 15h4"/></svg>`,
};

// Ladrãozinho do calote (com o saco de dinheiro). O desenho fica nas máscaras #mk-calote e
// #mk-calote-mini, postas uma vez no index.html; o ícone só pinta com a cor atual.
const ladrao = (mk, w, rotulo = '') =>
  `<svg class="ladrao" width="${w}" height="${w}" viewBox="0 0 24 24" ${rotulo ? `role="img" aria-label="${rotulo}"` : 'aria-hidden="true"'}><rect width="24" height="24" fill="currentColor" mask="url(#${mk})"/></svg>`;
ICONES.calote = ladrao('mk-calote', 40);
ICONES.caloteP = ladrao('mk-calote', 18);
ICONES.caloteMini = ladrao('mk-calote-mini', 11, 'Calote');

export const CIRCUITO = `<svg class="circuito" aria-hidden="true" width="210" height="120" viewBox="0 0 210 120" fill="none" style="stroke-width:1.2px"><path d="M210 14H160L146 28H104"/><path d="M210 36H174L162 48H120"/><path d="M210 104H186L170 88H134"/><circle cx="101" cy="28" r="3"/><circle cx="117" cy="48" r="3"/><circle cx="131" cy="88" r="3"/></svg>`;

// Visuais do app (Ajustes › Visual). Só as cores mudam.
export const TEMAS = [
  { id: 'circuito', nome: 'Circuito', desc: 'Escuro, verde neon (padrão)', cores: ['#050807', '#0B1210', '#00E676', '#D7F5E6'] },
  { id: 'claro', nome: 'Papel', desc: 'Claro, cartões soltos e redondos', cores: ['#F3F6F5', '#FFFFFF', '#00875A', '#10231B'] },
  { id: 'azul', nome: 'Noturno', desc: 'Azul, formas de pílula, barra flutuante', cores: ['#050A12', '#0B1420', '#4FC3F7', '#DCEBF7'] },
  { id: 'ambar', nome: 'Terminal', desc: 'Âmbar, tudo mono, cantos retos', cores: ['#0A0704', '#140E07', '#FFB300', '#F7EBD3'] },
  { id: 'grafite', nome: 'Editorial', desc: 'Grafite, só linhas finas, serifa', cores: ['#0C0C0E', '#151518', '#8AB4F8', '#E8EAED'] },
];

export function aplicarTema(id) {
  const t = TEMAS.find((x) => x.id === id) || TEMAS[0];
  const html = document.documentElement;
  if (t.id === 'circuito') delete html.dataset.tema; else html.dataset.tema = t.id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.cores[0]);
}

export function bolinha(cor, tam = 8) {
  return `<span class="bol" style="color:${esc(cor)};width:${tam}px;height:${tam}px"></span>`;
}

// Cabeçalho de tela interna: voltar, título e um botão opcional à direita.
export function topoInterno(titulo, voltar, direita = '') {
  return `<header class="topo">
    <a class="btn-icone" href="${esc(voltar)}" aria-label="Voltar">${ICONES.voltar}</a>
    <h1>${esc(titulo)}</h1>
    <div class="lado">${direita}</div>
  </header>`;
}

export function cabecalhoSecao(titulo, contagem = '') {
  return `<div class="cab-secao"><h2>${esc(titulo)}</h2><span class="linha"></span>${contagem ? `<span class="cont">${esc(contagem)}</span>` : ''}</div>`;
}

export function barraInferior(ativo, linkNovo) {
  const item = (id, href, rotulo) =>
    `<a href="${href}" ${ativo === id ? 'aria-current="page"' : ''}>${ICONES[id]}<span>${rotulo}</span></a>`;
  return `<nav class="nav" aria-label="Navegação principal">
    ${item('calendario', '#calendario', 'Calendário')}
    ${item('recebimentos', '#recebimentos', 'Recebimentos')}
    <a class="mais-btn" href="${esc(linkNovo)}" aria-label="Novo plantão">${ICONES.mais}</a>
    ${item('servicos', '#servicos', 'Serviços')}
    ${item('ajustes', '#ajustes', 'Ajustes')}
  </nav>`;
}

// ---------- Diálogos ----------

let dialogoAberto = null;

function fecharDialogo(valor) {
  if (!dialogoAberto) return;
  const { el, resolver, anterior } = dialogoAberto;
  dialogoAberto = null;
  el.remove();
  document.removeEventListener('keydown', teclaDialogo);
  if (anterior && anterior.focus) anterior.focus();
  resolver(valor);
}

function teclaDialogo(e) {
  if (e.key === 'Escape') fecharDialogo(null);
}

// Abre um diálogo. `opcoes`: [{ valor, texto, estilo: ''|'sec2'|'perigo' }]
// `conteudo`: HTML extra; `aoAbrir(el)` permite ligar campos; `coletar(el)` devolve dados com o valor.
export function dialogo({ titulo, texto = '', conteudo = '', opcoes = [], aoAbrir, coletar }) {
  if (dialogoAberto) fecharDialogo(null);
  return new Promise((resolver) => {
    const el = document.createElement('div');
    el.className = 'fundo-dialogo';
    el.innerHTML = `<div class="dialogo" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
      <h2 id="dlg-t">${esc(titulo)}</h2>
      ${texto ? `<p>${esc(texto)}</p>` : ''}
      ${conteudo}
      <div class="acoes" style="flex-direction:column">
        ${opcoes.map((o, i) => `<button type="button" class="btn ${o.estilo || ''}" data-i="${i}">${esc(o.texto)}</button>`).join('')}
        <button type="button" class="btn sec2" data-cancelar>Cancelar</button>
      </div>
    </div>`;
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-cancelar]')) return fecharDialogo(null);
      const b = e.target.closest('[data-i]');
      if (b) {
        const o = opcoes[Number(b.dataset.i)];
        fecharDialogo(coletar ? { valor: o.valor, dados: coletar(el) } : o.valor);
      }
    });
    dialogoAberto = { el, resolver, anterior: document.activeElement };
    document.body.appendChild(el);
    document.addEventListener('keydown', teclaDialogo);
    if (aoAbrir) aoAbrir(el);
    const foco = el.querySelector('input, select, textarea') || el.querySelector('[data-i]');
    if (foco) foco.focus();
  });
}

export async function confirmar(titulo, texto, botao = 'Confirmar', perigo = false) {
  const r = await dialogo({ titulo, texto, opcoes: [{ valor: true, texto: botao, estilo: perigo ? 'perigo' : '' }] });
  return r === true;
}

// ---------- Aviso flutuante ----------

let timerToast = null;
export function aviso(texto, acao) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  clearTimeout(timerToast);
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(texto)}</span>${acao ? `<button type="button">${esc(acao.texto)}</button>` : ''}`;
  if (acao) el.querySelector('button').addEventListener('click', () => { el.remove(); acao.fazer(); });
  document.body.appendChild(el);
  timerToast = setTimeout(() => el.remove(), acao ? 6000 : 3200);
}

// ---------- Baixar arquivo ----------

// Dentro da prévia no Claude, o download passa pelo recurso "downloads" (o navegador comum é bloqueado ali).
// Fora dela (app publicado), usa o link de download normal do navegador.
let recursoDownloads = null;
export function prepararDownloads() {
  if (!recursoDownloads) {
    const c = typeof window !== 'undefined' ? window.claude : null;
    recursoDownloads = c && typeof c.use === 'function' ? Promise.resolve(c.use('downloads')).catch(() => null) : Promise.resolve(null);
  }
  return recursoDownloads;
}

// Devolve 'salvo', 'recusado' ou 'falhou'.
export async function baixarArquivo(nome, texto, tipo = 'text/plain;charset=utf-8') {
  const dl = await Promise.race([prepararDownloads(), new Promise((r) => setTimeout(() => r(null), 1500))]);
  if (dl && typeof dl.save === 'function') {
    try {
      await dl.save({ filename: nome, data: texto });
      return 'salvo';
    } catch (e) {
      return e && e.code === 'declined' ? 'recusado' : 'falhou';
    }
  }
  try {
    const blob = new Blob([texto], { type: tipo });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return 'salvo';
  } catch (e) {
    return 'falhou';
  }
}
