// Recebimentos: total do mês, pagamentos por data, pendências, produzido e projeção.

import { store, marcarRecebido, desmarcarRecebido, nomeTipoPagamento } from '../store.js';
import { resumoMes, pendencias, projecao, mapaServicos, totalAno, contarPlantoes, resumoCalotes } from '../calculos.js';
import { marcarVarios } from './calotes.js';
import { relatorioMesCSV } from '../exportar.js';
import { parseData, somaMesChave, MESES, MESES_CURTOS, dataBR, reais, reaisCurto, esc, pad2, lerValor, valorEditavel, hoje, arred } from '../util.js';
import { ICONES, CIRCUITO, cabecalhoSecao, bolinha, barraInferior, dialogo, aviso, baixarArquivo } from '../ui.js';
import { blocoResumo } from './calendario.js';

function mesDaRota(ctx) {
  return /^\d{4}-\d{2}$/.test(ctx.rota.arg) ? ctx.rota.arg : ctx.mesAtual;
}

function valorLote(l, modo) {
  return modo === 'liquido' ? l.liquido : l.bruto;
}

export function render(ctx) {
  const { st } = ctx;
  const chave = mesDaRota(ctx);
  const [y, m] = chave.split('-').map(Number);
  const modo = st.ajustes.modoValor === 'liquido' ? 'liquido' : 'bruto';
  const servs = mapaServicos(st);
  const r = resumoMes(st, chave, ctx.hoje, modo);
  const pend = pendencias(st, ctx.hoje);

  const linhaLote = (l) => {
    const s = servs.get(l.servicoId) || {};
    const { d, m: mm } = parseData(l.data);
    const v = valorLote(l, modo);
    const estado = l.recebido
      ? `<span class="status pago">RECEBIDO</span>`
      : `<button type="button" class="btn peq${l.vencido ? '' : ' sec2'}" data-receber="${esc(l.id)}">Marcar recebido</button>${l.vencido ? `<button type="button" class="etiqueta-alvo peq btn-calote" data-calote-lote="${esc(l.id)}" style="min-height:36px">${ICONES.caloteP} Calote</button>` : ''}`;
    const reg = l.registro;
    const dif = reg && Number.isFinite(reg.diferenca) && Math.abs(reg.diferenca) > 0.009 ? reg.diferenca : null;
    const sinal = (x) => (x > 0 ? '+' : '−') + reais(Math.abs(x));
    return `<div class="lote" style="${l.vencido ? 'border-color:var(--alerta)' : ''}">
      <div class="data"><b style="${l.vencido ? 'color:var(--alerta)' : ''}">${pad2(d)}</b><small>${MESES_CURTOS[mm - 1]}</small></div>
      <div class="meio">
        <span class="t">${bolinha(s.cor || '#8FB8A5')}<b class="mono">${esc(s.sigla || '?')}</b> ${esc(s.nome || '')}</span>
        <span>${contarPlantoes(l.plantoes)} ${contarPlantoes(l.plantoes) === 1 ? 'plantão' : 'plantões'} · ${l.plantoes.map((p) => p.data.slice(8, 10) + '/' + p.data.slice(5, 7)).join(', ')}</span>
        ${reg ? `<span>Recebido ${reais(reg.valorRecebido)} em ${esc(dataBR(reg.dataRecebida))}</span>` : ''}
        ${dif !== null ? `<span style="color:${dif < 0 ? 'var(--alerta)' : 'var(--verde)'}">Diferença ${sinal(dif)} do previsto (${reais(reg.previsto)})${reg.motivo ? ` · ${esc(reg.motivo)}` : ''}</span>` : ''}
        ${l.vencido ? '<span style="color:var(--alerta)">Vencido</span>' : ''}
      </div>
      <div class="dir"><b>${reaisCurto(v)}</b>${estado}
        ${l.recebido ? `<button type="button" class="etiqueta-alvo peq sec" data-desfazer="${esc(l.id)}" style="min-height:32px">Desfazer</button>` : ''}</div>
    </div>`;
  };

  const pendHtml = pend.length ? `<div class="alerta-box" role="status">
      <span class="ex">!</span>
      <div class="txt"><b>${pend.length} ${pend.length === 1 ? 'pagamento vencido' : 'pagamentos vencidos'}</b>
        ${pend.slice(0, 4).map((l) => {
          const s = servs.get(l.servicoId) || {};
          return `<span class="sec">${esc(s.nome || '?')} · ${reaisCurto(valorLote(l, modo))} · previsto para ${esc(dataBR(l.data).slice(0, 5))}</span>`;
        }).join('')}
      </div>
      ${pend.length === 1 ? `<button type="button" class="btn peq" data-receber="${esc(pend[0].id)}" style="width:auto">Marcar recebido</button>` : ''}
    </div>` : '';

  const rc = resumoCalotes(st, modo);
  const calMes = r.calote && r.calote.plantoes ? r.calote : null;
  const caloteHtml = `<section class="secao">
        <div class="cab-secao"><span class="ic-cor">${ICONES.caloteP}</span><h2>CALOTES</h2><span class="linha"></span>${rc.total ? `<span class="cont">${rc.qtd}</span>` : ''}</div>
        <a class="cartao lateral bloco-calote" href="#calotes">
          <div class="l1"><span class="ic-cor">${ICONES.caloteP}</span><span>${rc.total ? `${rc.qtd} ${rc.qtd === 1 ? 'plantão' : 'plantões'} com calote${rc.grupos.length ? ` · ${rc.grupos.length} ${rc.grupos.length === 1 ? 'grupo' : 'grupos'}` : ''}` : 'Nenhum plantão com calote'}</span><span class="val txt-calote">${reaisCurto(rc.valor)}</span></div>
          ${calMes ? `<div class="l2"><span>Trabalhados em ${MESES[m - 1].toLowerCase()}: ${calMes.plantoes} ${calMes.plantoes === 1 ? 'plantão' : 'plantões'} · ${reais(calMes.valor)}</span></div>` : ''}
          <div class="l3"><span>${rc.total ? 'Ver grupos e observações' : 'Marcar plantões que não foram pagos'}</span><span>${ICONES.avancar}</span></div>
        </a>
      </section>`;

  const totP = r.porServico.reduce((t, x) => t + x.plantoes, 0);
  const tabela = r.porServico.length ? `<div class="tabela" role="table" aria-label="Produzido por serviço">
      <div class="tr" role="row"><span role="columnheader">SERVIÇO</span><span class="n" role="columnheader">PLANT.</span><span class="n" role="columnheader">HORAS</span><span class="n" role="columnheader">VALOR</span></div>
      ${r.porServico.sort((a, b) => b.valor - a.valor).map((x) => {
        const s = servs.get(x.servicoId) || {};
        return `<div class="tr" role="row"><span class="nome" role="cell">${bolinha(s.cor || '#8FB8A5')}${esc(s.sigla || '?')}</span><span class="n" role="cell">${x.plantoes}</span><span class="n" role="cell">${Number(x.horas.toFixed(1)).toLocaleString('pt-BR')} h</span><span class="n" role="cell">${reaisCurto(x.valor)}</span></div>`;
      }).join('')}
      <div class="tr tot" role="row"><span role="cell">TOTAL</span><span class="n" role="cell">${totP}</span><span class="n" role="cell">${Number(r.horas.toFixed(1)).toLocaleString('pt-BR')} h</span><span class="n" role="cell">${reaisCurto(r.produzido)}</span></div>
    </div>` : '<div class="vazio" style="cursor:default">Nenhum plantão neste mês.</div>';

  const proj = projecao(st, chave, 6, ctx.hoje, modo);
  const max = Math.max(1, ...proj.map((p) => p.total));
  const barras = proj.map((p, i) => {
    const h = Math.round((p.total / max) * 100);
    const futuro = p.chave > ctx.mesAtual;
    return `<div class="${i === 0 ? 'atual' : ''}"><span class="v">${p.total >= 1000 ? (p.total / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : reaisCurto(p.total).replace('R$ ', '')}</span>
      <span class="b" style="height:${h}%;${futuro && i > 0 ? 'background:repeating-linear-gradient(135deg,var(--trilha) 0 4px,transparent 4px 8px)' : ''}"></span></div>`;
  }).join('');
  const rotulos = proj.map((p) => `<span>${MESES_CURTOS[Number(p.chave.slice(5)) - 1]}</span>`).join('');

  const ta = totalAno(st, y, ctx.hoje, modo);
  const num = (v) => (Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  const tabelaAno = ta.linhas.length ? `<div class="tabela ano" role="table" aria-label="Total do ano por serviço">
      <div class="tr" role="row"><span role="columnheader">SERVIÇO</span><span class="n" role="columnheader">PLANT.</span><span class="n" role="columnheader">PRODUZ.</span><span class="n" role="columnheader">RECEB.</span><span class="n" role="columnheader">A REC.</span></div>
      ${ta.linhas.map((x) => {
        const s = servs.get(x.servicoId) || {};
        return `<div class="tr" role="row"><span class="nome" role="cell">${bolinha(s.cor || '#8FB8A5')}${esc(s.sigla || '?')}</span><span class="n" role="cell">${x.plantoes}</span><span class="n" role="cell">${num(x.produzido)}</span><span class="n" role="cell">${num(x.recebido)}</span><span class="n" role="cell">${num(x.aReceber)}</span></div>`;
      }).join('')}
      <div class="tr tot" role="row"><span role="cell">TOTAL</span><span class="n" role="cell">${ta.total.plantoes}</span><span class="n" role="cell">${num(ta.total.produzido)}</span><span class="n" role="cell">${num(ta.total.recebido)}</span><span class="n" role="cell">${num(ta.total.aReceber)}</span></div>
    </div>` : `<div class="vazio" style="cursor:default">Nenhum plantão em ${y}.</div>`;

  return `<div class="app">
    ${CIRCUITO}
    <header class="topo">
      <div class="marca">${ICONES.chip}<div><b>RECEBIMENTOS</b><small>QUANTO ENTRA E QUANDO</small></div></div>
      <div class="seg" role="radiogroup" aria-label="Mostrar valores" style="flex-wrap:nowrap">
        <button type="button" role="radio" aria-checked="${modo === 'bruto'}" data-modo="bruto" style="min-height:36px">BRUTO</button>
        <button type="button" role="radio" aria-checked="${modo === 'liquido'}" data-modo="liquido" style="min-height:36px">LÍQUIDO</button>
      </div>
    </header>
    <div class="navmes">
      <a class="btn-icone" href="#recebimentos-${somaMesChave(chave, -1)}" aria-label="Mês anterior">${ICONES.voltar}</a>
      <div class="titulo">${MESES[m - 1].toUpperCase()} <span>${y}</span></div>
      <a class="btn-icone" href="#recebimentos-${somaMesChave(chave, 1)}" aria-label="Próximo mês">${ICONES.avancar}</a>
    </div>
    ${blocoResumo(r, `A RECEBER EM ${MESES[m - 1].toUpperCase()}`, modo)}
    <div class="conteudo" style="padding-top:16px">
      ${pendHtml}
      <section class="secao">
        ${cabecalhoSecao('PAGAMENTOS DO MÊS', r.lotes.length ? String(r.lotes.length) : '')}
        ${r.lotes.length ? r.lotes.map(linhaLote).join('') : '<div class="vazio" style="cursor:default">Nenhum pagamento previsto neste mês.</div>'}
        ${modo === 'liquido' ? '<span class="peq sec">Líquido = valor menos o desconto de cada serviço (cooperativa, impostos).</span>' : ''}
      </section>
      ${caloteHtml}
      <section class="secao">
        ${cabecalhoSecao(`PRODUZIDO EM ${MESES[m - 1].toUpperCase()}`)}
        ${tabela}
        <span class="peq sec">Produzido é o que você trabalhou no mês, mesmo que receba depois.</span>
      </section>
      <section class="secao">
        ${cabecalhoSecao('A RECEBER · PRÓXIMOS MESES')}
        <div class="barras" aria-label="Projeção de recebimentos">${barras}</div>
        <div class="meses-rot" aria-hidden="true">${rotulos}</div>
        <span class="peq sec">Barras listradas: só plantões já lançados e fixos. O valor cresce conforme você adiciona plantões.</span>
      </section>
      <section class="secao">
        ${cabecalhoSecao(`TOTAL DE ${y} POR SERVIÇO`)}
        ${tabelaAno}
        ${ta.porTipo.length > 1 ? `<div class="peq" style="display:flex;flex-direction:column;gap:2px">${ta.porTipo.map((x) => `<span><span class="sec">${esc(nomeTipoPagamento(x.tipo))}:</span> <span class="mono">produzido ${num(x.produzido)} · recebido ${num(x.recebido)} · a receber ${num(x.aReceber)}</span></span>`).join('')}</div>` : ''}
        ${ta.total.calote > 0 ? `<span class="peq txt-calote">Calote em ${y}: ${reais(ta.total.calote)}. Já está no produzido e fora do a receber.</span>` : ''}
        <span class="peq sec">Valores em reais${modo === 'liquido' ? ', líquidos' : ', brutos'}. Produzido: plantões trabalhados em ${y}. Recebido: pagamentos marcados como recebidos em ${y}, pelo valor que caiu na conta. A receber: pagamentos previstos para ${y} ainda não marcados. Para o imposto de renda, confira com os informes de rendimentos de cada serviço.</span>
      </section>
      <section class="secao">
        ${cabecalhoSecao('RELATÓRIO')}
        <button type="button" class="btn sec2" data-acao="relatorio">${ICONES.download || ''} BAIXAR RELATÓRIO DE ${MESES[m - 1].toUpperCase()} (PLANILHA)</button>
        <span class="peq sec">Arquivo .csv que abre no Excel e no Google Planilhas: cada plantão do mês, o produzido por serviço e os pagamentos do mês.</span>
      </section>
    </div>
    ${barraInferior('recebimentos', `#novo-${ctx.hoje}`)}
  </div>`;
}

export function ligar(raiz, ctx) {
  const app = raiz.firstElementChild;
  app.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.modo) {
      store.mudar((st) => { st.ajustes.modoValor = b.dataset.modo; });
      return;
    }
    if (b.dataset.receber) return receber(b.dataset.receber);
    if (b.dataset.caloteLote) {
      const [sid, data] = b.dataset.caloteLote.split('|');
      const ids = store.state.plantoes.filter((p) => p.servicoId === sid && p.dataPagamento === data && !p.calote).map((p) => p.id);
      return marcarVarios({ preIds: ids });
    }
    if (b.dataset.acao === 'relatorio') {
      const chave = mesDaRota(ctx);
      baixarArquivo(`plantoes-relatorio-${chave}.csv`, relatorioMesCSV(store.state, chave, hoje()), 'text/csv;charset=utf-8').then((res) => {
        aviso(res === 'salvo' ? 'Relatório baixado. Procure nos downloads.' : res === 'recusado' ? 'Download cancelado.' : 'Não consegui baixar o arquivo aqui.');
      });
      return;
    }
    if (b.dataset.desfazer) {
      const id = b.dataset.desfazer;
      store.mudar((st) => desmarcarRecebido(st, id, hoje()));
      aviso('Pagamento voltou para "a receber".');
    }
  });
}

async function receber(loteId) {
  const st = store.state;
  const [servicoId, data] = loteId.split('|');
  const s = st.servicos.find((x) => x.id === servicoId) || {};
  const plantoes = st.plantoes.filter((p) => p.servicoId === servicoId && p.dataPagamento === data && p.status !== 'cancelado' && p.status !== 'trocado');
  const bruto = plantoes.reduce((t, p) => t + (Number(p.valor) || 0), 0);
  const liq = bruto * (1 - (Number(s.descontoPct) || 0) / 100);
  const esperado = arred(s.descontoPct ? liq : bruto);
  const r = await dialogo({
    titulo: 'MARCAR RECEBIDO',
    texto: `${s.nome || 'Serviço'} · ${contarPlantoes(plantoes)} ${contarPlantoes(plantoes) === 1 ? 'plantão' : 'plantões'} · previsto para ${dataBR(data)}.`,
    conteudo: `<div class="campo"><label for="rc-v">VALOR QUE CAIU NA CONTA</label>
        <input id="rc-v" class="entrada mono" inputmode="decimal" value="${esc(valorEditavel(esperado))}">
        <span class="peq sec">Previsto ${reais(esperado)}${s.descontoPct ? ` (líquido; bruto ${reais(bruto)})` : ''}. Fica registrado o valor que você digitar aqui.</span></div>
      <div class="campo"><label for="rc-d">DATA EM QUE RECEBEU</label>
        <input id="rc-d" class="entrada mono" type="date" value="${esc(hoje())}"></div>
      <label class="interruptor" style="cursor:pointer"><span>Registrar a diferença do previsto<br><span class="peq sec" id="rc-dif">Diferença: ${reais(0)}</span></span>
        <input type="checkbox" id="rc-reg" style="width:22px;height:22px;accent-color:var(--verde)"></label>
      <div class="campo" id="rc-mot-c" hidden><label for="rc-mot">MOTIVO (OPCIONAL)</label>
        <input id="rc-mot" class="entrada" maxlength="120" placeholder="Ex.: glosa, imposto retido, atraso"></div>`,
    aoAbrir: (el) => {
      const v = el.querySelector('#rc-v'), cx = el.querySelector('#rc-reg');
      const atual = () => {
        const d = arred(lerValor(v.value) - esperado);
        el.querySelector('#rc-dif').textContent = `Diferença: ${d > 0 ? '+' : d < 0 ? '−' : ''}${reais(Math.abs(d))}`;
        el.querySelector('#rc-mot-c').hidden = !cx.checked;
      };
      v.addEventListener('input', atual);
      cx.addEventListener('change', atual);
      atual();
    },
    opcoes: [{ valor: 'ok', texto: 'Confirmar recebimento' }],
    coletar: (el) => ({
      valor: lerValor(el.querySelector('#rc-v').value),
      data: el.querySelector('#rc-d').value || hoje(),
      registrarDiferenca: el.querySelector('#rc-reg').checked,
      motivo: el.querySelector('#rc-mot').value,
    }),
  });
  if (!r || !r.dados) return;
  const { valor, data: dataRec, registrarDiferenca, motivo } = r.dados;
  store.mudar((stt) => marcarRecebido(stt, loteId, valor, dataRec, { previsto: esperado, registrarDiferenca, motivo }));
  aviso('Recebimento registrado.', { texto: 'DESFAZER', fazer: () => store.mudar((stt) => desmarcarRecebido(stt, loteId, hoje())) });
}
