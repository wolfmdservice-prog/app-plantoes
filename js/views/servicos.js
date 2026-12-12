// Lista de serviços (hospitais), plantões fixos e serviços arquivados.

import { store, pausarRecorrencia, retomarRecorrencia, encerrarRecorrencia, nomeTipoPagamento } from '../store.js';
import { descreverRegra } from '../regras.js';
import { descreverRecorrencia, descreverTermino } from '../recorrencia.js';
import { PERIODOS, mapaServicos } from '../calculos.js';
import { dataBR, reaisCurto, esc, hoje } from '../util.js';
import { ICONES, CIRCUITO, cabecalhoSecao, bolinha, barraInferior, confirmar, aviso } from '../ui.js';

let verArquivados = false;

function cartaoServico(s) {
  const v = s.valores || {};
  return `<a class="cartao lateral" href="#servico-${esc(s.id)}" style="border-left-color:${esc(s.cor)}">
    <div class="l1">${bolinha(s.cor, 10)}<span class="sig" style="color:${esc(s.cor)}">${esc(s.sigla || '?')}</span><span>${esc(s.nome)}</span>
      <span class="val sec peq">${esc(nomeTipoPagamento(s.tipoPagamento))}</span></div>
    <div class="trio" style="margin-top:2px">
      <div><span class="rotulo">DIA</span><b>${reaisCurto(v.dia)}</b></div>
      <div><span class="rotulo">NOITE</span><b>${reaisCurto(v.noite)}</b></div>
      <div><span class="rotulo">24H</span><b>${reaisCurto(v.h24 || (Number(v.dia) || 0) + (Number(v.noite) || 0))}</b></div>
    </div>
    <div class="l2"><span>${esc(descreverRegra(s.regra))}</span>${s.descontoPct ? `<span>desconto ${esc(s.descontoPct)}%</span>` : ''}${s.cidade ? `<span>${esc(s.cidade)}</span>` : ''}</div>
  </a>`;
}

export function render(ctx) {
  const { st } = ctx;
  const ativos = st.servicos.filter((s) => s.ativo !== false);
  const arquivados = st.servicos.filter((s) => s.ativo === false);
  const servs = mapaServicos(st);
  const recs = st.recorrencias.slice().sort((a, b) => (a.ativa === b.ativa ? 0 : a.ativa ? -1 : 1));

  const fixos = recs.map((r) => {
    const s = servs.get(r.servicoId) || {};
    const per = PERIODOS.find((p) => p.id === r.periodo);
    const acabou = r.terminoTipo === 'data' && r.dataFim && r.dataFim < ctx.hoje;
    return `<div class="cartao lateral" style="border-left-color:${esc(s.cor || '#8FB8A5')};${r.ativa && !acabou ? '' : 'opacity:.7'}">
      <div class="l1"><span class="sec">${ICONES.repetir}</span><span class="sig" style="color:${esc(s.cor || '#8FB8A5')}">${esc(s.sigla || '?')}</span>
        <span>${esc(descreverRecorrencia(r))}</span><span class="val sec peq">${esc(per ? per.rotulo : '')}</span></div>
      <div class="l2"><span>Desde ${esc(dataBR(r.dataInicio))} · ${esc(descreverTermino(r))}</span>${!r.ativa ? '<span style="color:var(--alerta)">pausado</span>' : ''}${acabou ? '<span>encerrado</span>' : ''}</div>
      ${acabou ? '' : `<div class="acoes">
        ${r.ativa ? `<button type="button" class="btn sec2 peq" data-pausar="${esc(r.id)}">Pausar</button>` : `<button type="button" class="btn sec2 peq" data-retomar="${esc(r.id)}">Retomar</button>`}
        <button type="button" class="btn perigo peq" data-encerrar="${esc(r.id)}">Encerrar</button>
      </div>`}
    </div>`;
  }).join('');

  return `<div class="app">
    ${CIRCUITO}
    <header class="topo">
      <div class="marca">${ICONES.chip}<div><b>SERVIÇOS</b><small>CADA COR DO CALENDÁRIO É UM SERVIÇO</small></div></div>
      <a class="etiqueta-alvo" href="#servico-novo" aria-label="Novo serviço"><span class="etiqueta">+ NOVO</span></a>
    </header>
    <div class="conteudo">
      <section class="secao">
        ${ativos.length ? ativos.map(cartaoServico).join('') : ''}
        <a class="vazio" href="#servico-novo">${ICONES.mais} Adicionar serviço</a>
      </section>
      <section class="secao">
        ${cabecalhoSecao('PLANTÕES FIXOS', recs.length ? String(recs.length) : '')}
        ${fixos || '<div class="peq sec">Nenhum plantão fixo. Para criar, lance um plantão e ligue "Repetir".</div>'}
      </section>
      ${arquivados.length ? `<section class="secao">
        <button type="button" class="opc" data-acao="arquivados" aria-expanded="${verArquivados}" style="justify-content:space-between">
          <span>Serviços arquivados (${arquivados.length})</span><span>${verArquivados ? '▴' : '▾'}</span></button>
        ${verArquivados ? arquivados.map(cartaoServico).join('') : ''}
      </section>` : ''}
    </div>
    ${barraInferior('servicos', `#novo-${ctx.hoje}`)}
  </div>`;
}

export function ligar(raiz) {
  raiz.firstElementChild.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const ds = b.dataset;
    if (ds.acao === 'arquivados') {
      verArquivados = !verArquivados;
      store.mudar(() => {});
      return;
    }
    if (ds.pausar) {
      const ok = await confirmar('PAUSAR PLANTÃO FIXO', 'Os plantões agendados a partir de hoje somem do calendário. Os realizados e pagos ficam. Você pode retomar depois.', 'Pausar');
      if (!ok) return;
      store.mudar((st) => pausarRecorrencia(st, ds.pausar, hoje()));
      aviso('Plantão fixo pausado.');
    }
    if (ds.retomar) {
      store.mudar((st) => retomarRecorrencia(st, ds.retomar, hoje()));
      aviso('Plantão fixo retomado a partir de hoje.');
    }
    if (ds.encerrar) {
      const ok = await confirmar('ENCERRAR PLANTÃO FIXO', 'A série termina ontem. Os plantões agendados de hoje em diante são apagados; o histórico fica.', 'Encerrar', true);
      if (!ok) return;
      store.mudar((st) => encerrarRecorrencia(st, ds.encerrar, hoje()));
      aviso('Plantão fixo encerrado.');
    }
  });
}
