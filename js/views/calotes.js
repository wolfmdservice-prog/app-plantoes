// Calotes: plantões trabalhados que não foram pagos.
// Grupos juntam vários plantões com um título e uma observação em comum;
// cada plantão continua com a sua própria observação.

import { store, podeCalote, marcarCalote, tirarCalote, criarGrupoCalote, salvarGrupoCalote, desfazerGrupoCalote } from '../store.js';
import { resumoCalotes, mapaServicos } from '../calculos.js';
import { dataBR, reais, reaisCurto, esc, hoje } from '../util.js';
import { ICONES, CIRCUITO, topoInterno, bolinha, barraInferior, dialogo, aviso } from '../ui.js';

function periodoTxt(p) {
  if (p.periodo === '24h') return '24h';
  if (p.periodo === 'noite') return 'noite';
  if (p.periodo === 'dia') return 'dia';
  return `${p.inicio || ''}–${p.fim || ''}`;
}

function linhaPlantao(p, s, grupoId) {
  return `<div class="linha-cal">
    <a class="lc-link" href="#plantao-${esc(p.id)}">
      <span class="lc-l1">${bolinha((s && s.cor) || '#8FB8A5')}<b class="mono">${esc((s && s.sigla) || '?')}</b><span>${esc(dataBR(p.data))}</span><span class="sec">${esc(periodoTxt(p))}</span><span class="val mono">${reais(p.valor)}</span></span>
      ${p.calote && p.calote.obs ? `<span class="lc-obs">${esc(p.calote.obs)}</span>` : ''}
    </a>
    ${grupoId ? `<button type="button" class="btn-icone" data-tirar="${esc(p.id)}" aria-label="Tirar do grupo">${ICONES.fechar}</button>` : ''}
  </div>`;
}

export function render(ctx) {
  const { st } = ctx;
  const modo = st.ajustes.modoValor === 'liquido' ? 'liquido' : 'bruto';
  const servs = mapaServicos(st);
  const r = resumoCalotes(st, modo);

  const grupos = r.grupos.map((g) => `<section class="secao grupo-cal" aria-label="Grupo ${esc(g.titulo)}">
      <div class="cab-secao"><span class="ic-cor">${ICONES.caloteP}</span><h2>${esc(g.titulo)}</h2><span class="linha"></span><span class="cont">${g.qtd} · ${reaisCurto(g.valor)}</span></div>
      ${g.obs ? `<div class="obs-grupo">${esc(g.obs)}</div>` : '<span class="peq sec">Sem observação do grupo.</span>'}
      <div class="lista-cal">${g.plantoes.map((p) => linhaPlantao(p, servs.get(p.servicoId), g.id)).join('')}</div>
      <div class="acoes">
        <button type="button" class="btn sec2 peq" data-editar="${esc(g.id)}">${ICONES.editar} EDITAR</button>
        <button type="button" class="btn sec2 peq" data-adicionar="${esc(g.id)}">ADICIONAR</button>
        <button type="button" class="btn sec2 peq" data-desfazer-grupo="${esc(g.id)}">DESFAZER</button>
      </div>
    </section>`).join('');

  const avulsos = r.avulsos.length ? `<section class="secao">
      <div class="cab-secao"><span class="ic-cor">${ICONES.caloteP}</span><h2>PLANTÕES AVULSOS</h2><span class="linha"></span><span class="cont">${r.avulsos.length}</span></div>
      <div class="lista-cal">${r.avulsos.map((p) => linhaPlantao(p, servs.get(p.servicoId), null)).join('')}</div>
      <span class="peq sec">Toque num plantão para mudar a observação dele ou tirar a marca de calote.</span>
    </section>` : '';

  const vazio = r.total ? '' : `<div class="vazio" style="cursor:default;flex-direction:column;gap:8px"><span class="ic-cor">${ICONES.calote}</span>Nenhum plantão marcado como calote.</div>`;

  return `<div class="app">
    ${CIRCUITO}
    ${topoInterno('CALOTES', '#recebimentos')}
    <div class="conteudo">
      <section class="chip" style="margin:0" aria-label="Resumo dos calotes">
        <div class="borda"><div class="miolo">
          <div class="trio">
            <div><span class="rotulo">CALOTE</span><b class="txt-calote">${reaisCurto(r.valor)}</b></div>
            <div><span class="rotulo">PLANTÕES</span><b>${r.qtd}</b></div>
            <div><span class="rotulo">GRUPOS</span><b>${r.grupos.length}</b></div>
          </div>
        </div></div>
      </section>
      <button type="button" class="btn" data-acao="varios">${ICONES.caloteP} MARCAR CALOTE EM PLANTÕES</button>
      ${vazio}
      ${grupos}
      ${avulsos}
      <p class="peq sec" style="margin:0">Plantão com calote continua contando como trabalhado (produzido, horas e contagem), mas sai do "a receber" e dos vencidos. Valores ${modo === 'liquido' ? 'líquidos' : 'brutos'}.</p>
    </div>
    ${barraInferior('recebimentos', `#novo-${ctx.hoje}`)}
  </div>`;
}

export function ligar(raiz) {
  raiz.firstElementChild.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const ds = b.dataset;
    if (ds.acao === 'varios') return marcarVarios();
    if (ds.adicionar) return marcarVarios({ grupoId: ds.adicionar });
    if (ds.editar) return editarGrupo(ds.editar);
    if (ds.desfazerGrupo) return desfazerGrupo(ds.desfazerGrupo);
    if (ds.tirar) return tirarDoGrupo(ds.tirar);
  });
}

// Diálogo para marcar calote em vários plantões (ou adicionar a um grupo).
// preIds: plantões que já vêm marcados (ex.: um pagamento vencido).
export async function marcarVarios({ preIds = [], grupoId = null } = {}) {
  const st = store.state;
  const h = hoje();
  const servs = mapaServicos(st);
  const grupo = grupoId ? (st.calotes || []).find((g) => g.id === grupoId) : null;
  if (grupoId && !grupo) return;
  const pre = new Set(preIds);
  const eleg = st.plantoes
    .filter((p) => podeCalote(p, h) && (!p.calote || !p.calote.grupoId))
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  if (!eleg.length) {
    aviso('Nenhum plantão pode entrar. Só plantões já trabalhados e ainda não pagos.');
    return;
  }
  // Os já escolhidos vêm primeiro.
  const ordem = [...eleg.filter((p) => pre.has(p.id)), ...eleg.filter((p) => !pre.has(p.id))].slice(0, 400);
  const usados = [...new Set(ordem.map((p) => p.servicoId))];
  const itens = ordem.map((p) => {
    const s = servs.get(p.servicoId) || {};
    return `<label class="marcar-item" data-serv="${esc(p.servicoId)}">
      <input type="checkbox" value="${esc(p.id)}" data-valor="${Number(p.valor) || 0}"${pre.has(p.id) ? ' checked' : ''}>
      <span class="mi-t">${bolinha(s.cor || '#8FB8A5')}<b class="mono">${esc(s.sigla || '?')}</b> ${esc(dataBR(p.data))} · ${esc(periodoTxt(p))}${p.calote ? ' · já é calote' : ''}</span>
      <span class="mono">${reaisCurto(p.valor)}</span>
    </label>`;
  }).join('');

  const r = await dialogo({
    titulo: grupo ? `ADICIONAR A ${grupo.titulo.toUpperCase()}` : 'MARCAR CALOTE',
    texto: grupo
      ? 'Escolha os plantões que entram neste grupo.'
      : 'Escolha os plantões trabalhados que não foram pagos. Com dois ou mais, eles formam um grupo com título e observação em comum.',
    conteudo: `${usados.length > 1 ? `<div class="campo"><label for="mv-s">SERVIÇO</label>
        <select id="mv-s" class="entrada"><option value="">Todos</option>${usados.map((id) => `<option value="${esc(id)}">${esc((servs.get(id) || {}).nome || '?')}</option>`).join('')}</select></div>` : ''}
      <div class="marcar-lista">${itens}</div>
      <span class="peq sec" id="mv-cont"></span>
      ${grupo ? '' : `<div class="campo"><label for="mv-t">TÍTULO DO GRUPO</label>
        <input id="mv-t" class="entrada" maxlength="80" placeholder="Ex.: Hospital X, março a maio"></div>
      <div class="campo"><label for="mv-o">OBSERVAÇÃO</label>
        <textarea id="mv-o" class="entrada" maxlength="1000" placeholder="Ex.: cobrei três vezes, prometeram pagar em junho"></textarea>
        <span class="peq sec">Com um plantão só, a observação fica nele, sem grupo.</span></div>`}`,
    aoAbrir: (el) => {
      const sel = el.querySelector('#mv-s');
      const atual = () => {
        const cs = [...el.querySelectorAll('.marcar-item input:checked')].filter((c) => !c.closest('.marcar-item').hidden);
        const v = cs.reduce((t, c) => t + Number(c.dataset.valor), 0);
        el.querySelector('#mv-cont').textContent = cs.length
          ? `${cs.length} ${cs.length === 1 ? 'plantão escolhido' : 'plantões escolhidos'} · ${reais(v)}`
          : 'Nenhum plantão escolhido.';
      };
      el.querySelectorAll('.marcar-item input').forEach((c) => c.addEventListener('change', atual));
      if (sel) {
        sel.addEventListener('change', () => {
          el.querySelectorAll('.marcar-item').forEach((l) => { l.hidden = !!sel.value && l.dataset.serv !== sel.value; });
          atual();
        });
      }
      atual();
    },
    opcoes: [{ valor: 'ok', texto: grupo ? 'Adicionar ao grupo' : 'Marcar como calote' }],
    coletar: (el) => ({
      ids: [...el.querySelectorAll('.marcar-item input:checked')].filter((c) => !c.closest('.marcar-item').hidden).map((c) => c.value),
      titulo: el.querySelector('#mv-t') ? el.querySelector('#mv-t').value : '',
      obs: el.querySelector('#mv-o') ? el.querySelector('#mv-o').value : '',
    }),
  });
  if (!r || r.valor !== 'ok') return;
  const { ids, titulo, obs } = r.dados;
  if (!ids.length) return aviso('Nenhum plantão escolhido.');
  const antes = store.foto();
  const n = store.mudar((s) => {
    if (grupo) return marcarCalote(s, ids, { grupoId: grupo.id }, h);
    if (ids.length === 1) return marcarCalote(s, ids, { obs: obs.trim() ? obs : undefined }, h);
    const g = criarGrupoCalote(s, { titulo, obs }, ids, h);
    return g ? s.plantoes.filter((p) => p.calote && p.calote.grupoId === g.id).length : 0;
  });
  if (!n) return aviso('Nenhum plantão pôde ser marcado.');
  aviso(`${n} ${n === 1 ? 'plantão marcado' : 'plantões marcados'} como calote.`, { texto: 'DESFAZER', fazer: () => store.voltar(antes) });
  if (location.hash !== '#calotes') location.hash = '#calotes';
}

async function editarGrupo(id) {
  const g = (store.state.calotes || []).find((x) => x.id === id);
  if (!g) return;
  const r = await dialogo({
    titulo: 'EDITAR GRUPO',
    conteudo: `<div class="campo"><label for="eg-t">TÍTULO</label>
        <input id="eg-t" class="entrada" maxlength="80" value="${esc(g.titulo)}"></div>
      <div class="campo"><label for="eg-o">OBSERVAÇÃO DO GRUPO</label>
        <textarea id="eg-o" class="entrada" maxlength="1000" placeholder="Opcional">${esc(g.obs || '')}</textarea></div>`,
    opcoes: [{ valor: 'ok', texto: 'Salvar' }],
    coletar: (el) => ({ titulo: el.querySelector('#eg-t').value, obs: el.querySelector('#eg-o').value }),
  });
  if (!r || r.valor !== 'ok') return;
  store.mudar((s) => salvarGrupoCalote(s, id, r.dados));
  aviso('Grupo salvo.');
}

async function desfazerGrupo(id) {
  const g = (store.state.calotes || []).find((x) => x.id === id);
  if (!g) return;
  const v = await dialogo({
    titulo: 'DESFAZER GRUPO',
    texto: `O grupo "${g.titulo}" e a observação dele saem. E os plantões?`,
    opcoes: [
      { valor: 'manter', texto: 'Continuam como calote, sem grupo' },
      { valor: 'tirar', texto: 'Não são mais calote', estilo: 'perigo' },
    ],
  });
  if (!v) return;
  const antes = store.foto();
  store.mudar((s) => desfazerGrupoCalote(s, id, v === 'tirar'));
  aviso(v === 'tirar' ? 'Grupo desfeito. Os plantões voltaram para "a receber".' : 'Grupo desfeito. Os plantões continuam como calote.', { texto: 'DESFAZER', fazer: () => store.voltar(antes) });
}

async function tirarDoGrupo(pid) {
  const v = await dialogo({
    titulo: 'TIRAR DO GRUPO',
    texto: 'Este plantão sai do grupo. Ele continua como calote?',
    opcoes: [
      { valor: 'avulso', texto: 'Sim, fica como calote avulso' },
      { valor: 'tirar', texto: 'Não, não é mais calote', estilo: 'perigo' },
    ],
  });
  if (!v) return;
  const antes = store.foto();
  store.mudar((s) => (v === 'tirar' ? tirarCalote(s, [pid]) : marcarCalote(s, [pid], { grupoId: null })));
  aviso('Plantão tirado do grupo.', { texto: 'DESFAZER', fazer: () => store.voltar(antes) });
}
