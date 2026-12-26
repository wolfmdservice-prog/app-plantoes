// Detalhe de um dia: plantões separados em DIA e NOITE.

import { mapaServicos, faixaDoPlantao, horasDoPlantao, contaNoTotal, horariosPadrao, STATUS, contarPlantoes } from '../calculos.js';
import { nomeFeriado } from '../feriados.js';
import { REGRA_PADRAO } from '../regras.js';
import { parseData, somaDias, chaveMes, diaSemana, SEMANA, MESES, MESES_CURTOS, dataBR, reais, reaisCurto, esc, pad2 } from '../util.js';
import { ICONES, CIRCUITO, topoInterno, cabecalhoSecao, barraInferior } from '../ui.js';

const NOME_STATUS = Object.fromEntries(STATUS.map((s) => [s.id, s.nome]));

function horas(h) {
  return `${Number(h.toFixed(1)).toLocaleString('pt-BR')} h`;
}

function notaRegra(p, s) {
  const r = { ...REGRA_PADRAO, ...(s && s.regra) };
  if (!s || r.tipo !== 'fechamento') return '';
  const { d, m } = parseData(p.data);
  if (d <= r.fecha) return '';
  const mesPg = MESES[parseData(p.dataPagamento).m - 1];
  return `Depois do fechamento de ${pad2(r.fecha)}/${pad2(m)}, entra no ciclo pago em ${mesPg}.`;
}

export function cartaoPlantao(p, s, ctx, comData = false) {
  const cor = (s && s.cor) || '#8FB8A5';
  const h = horasDoPlantao(p);
  const pers = p.periodo === 'pers';
  const statusTxt = (NOME_STATUS[p.status] || p.status).toUpperCase();
  const cal = p.calote && contaNoTotal(p) ? p.calote : null;
  const vencido = !cal && p.status !== 'pago' && contaNoTotal(p) && p.dataPagamento < ctx.hoje;
  const grupo = cal && cal.grupoId ? ((ctx.st && ctx.st.calotes) || []).find((g) => g.id === cal.grupoId) : null;
  const nota = notaRegra(p, s);
  return `<a class="cartao lateral" href="#plantao-${esc(p.id)}" style="border-left-color:${esc(cor)};${contaNoTotal(p) ? '' : 'opacity:.6'}">
    <div class="l1"><span class="sig" style="color:${esc(cor)}">${esc((s && s.sigla) || '?')}</span><span>${esc((s && s.nome) || 'Serviço removido')}</span>
      ${p.recorrenciaId ? `<span class="sec" title="Plantão fixo" aria-label="Plantão fixo">${ICONES.repetir}</span>` : ''}
      ${cal ? `<span class="ic-cor" title="Calote">${ICONES.caloteP}</span>` : ''}
      <span class="val" style="${contaNoTotal(p) ? '' : 'text-decoration:line-through'}">${reais(p.valor)}</span></div>
    <div class="l2">
      ${comData ? `<span>${esc(dataBR(p.data))}</span>` : ''}
      <span class="mono">${esc(p.inicio)} – ${esc(p.fim)}</span>
      <span>${horas(h)}${pers ? ' · horário personalizado' : p.periodo === '24h' ? ' · 24 horas' : h === 6 ? ' · plantão de 6 horas' : ''}</span>
      ${s && s.cidade ? `<span>${esc(s.cidade)}</span>` : ''}
      ${p.recorrenciaId && p.dataOrigem && p.dataOrigem !== p.data ? `<span>movido de ${esc(dataBR(p.dataOrigem).slice(0, 5))}</span>` : ''}
      ${p.status === 'trocado' && p.trocadoCom ? `<span>trocado com ${esc(p.trocadoCom)}</span>` : ''}
    </div>
    <div class="l3"><span><span style="color:var(--verde);font-weight:700">$</span> PAGAMENTO <span style="color:${vencido ? 'var(--alerta)' : 'var(--texto)'}">${esc(dataBR(p.dataPagamento))}</span></span>
      ${cal ? '<span class="status calote">CALOTE</span>' : `<span class="status ${esc(p.status)}${vencido ? ' vencido' : ''}">${vencido ? 'VENCIDO' : statusTxt}</span>`}</div>
    ${cal && (cal.obs || grupo) ? `<div class="nota-calote">${grupo ? `<span>Grupo: ${esc(grupo.titulo)}</span>` : ''}${cal.obs ? `<span>${esc(cal.obs)}</span>` : ''}</div>` : ''}
    ${nota ? `<div class="peq sec">${esc(nota)}</div>` : ''}
  </a>`;
}

export function render(ctx) {
  const { st } = ctx;
  const data = /^\d{4}-\d{2}-\d{2}$/.test(ctx.rota.arg) ? ctx.rota.arg : ctx.hoje;
  const { y, m, d } = parseData(data);
  const servs = mapaServicos(st);
  const lista = st.plantoes.filter((p) => p.data === data).sort((a, b) => (a.inicio || '').localeCompare(b.inicio || ''));
  const validos = lista.filter(contaNoTotal);
  const totH = validos.reduce((t, p) => t + horasDoPlantao(p), 0);
  const totV = validos.reduce((t, p) => t + (Number(p.valor) || 0), 0);
  const dia = lista.filter((p) => faixaDoPlantao(p, st.ajustes) !== 'noite');
  const noite = lista.filter((p) => faixaDoPlantao(p, st.ajustes) === 'noite');
  const hp = horariosPadrao(st.ajustes);
  const fer = nomeFeriado(data, st.feriadosExtras);

  const bloco = (titulo, icone, horario, itens, periodo) => `<section class="secao">
    <div class="cab-secao"><span style="color:var(--rotulo)">${icone}</span><h2>${titulo}</h2><span class="linha"></span><span class="cont">${horario}</span></div>
    ${itens.map((p) => cartaoPlantao(p, servs.get(p.servicoId), ctx)).join('')}
    <a class="vazio" href="#novo-${data}-${periodo}">${ICONES.mais} Adicionar plantão ${periodo === 'dia' ? 'de dia' : 'de noite'}</a>
  </section>`;

  return `<div class="app">
    ${CIRCUITO}
    ${topoInterno(SEMANA[diaSemana(data)].toUpperCase(), `#calendario-${chaveMes(data)}`)}
    <div class="navmes">
      <a class="btn-icone" href="#dia-${somaDias(data, -1)}" aria-label="Dia anterior">${ICONES.voltar}</a>
      <div class="titulo">${pad2(d)} ${MESES_CURTOS[m - 1]} <span>${y}</span></div>
      <a class="btn-icone" href="#dia-${somaDias(data, 1)}" aria-label="Próximo dia">${ICONES.avancar}</a>
    </div>
    <div class="conteudo">
      ${fer ? `<div class="aviso">Feriado: ${esc(fer)}</div>` : ''}
      <section class="chip" style="margin:0" aria-label="Resumo do dia">
        <div class="borda"><div class="miolo">
          <div class="trio">
            <div><span class="rotulo">PLANTÕES</span><b>${contarPlantoes(validos)}</b></div>
            <div><span class="rotulo">HORAS</span><b>${horas(totH)}</b></div>
            <div><span class="rotulo">VALOR</span><b>${reaisCurto(totV)}</b></div>
          </div>
        </div></div>
      </section>
      ${bloco('DIA', ICONES.sol, `${hp.dia.inicio} – ${hp.dia.fim}`, dia, 'dia')}
      ${bloco('NOITE', ICONES.lua, `${hp.noite.inicio} – ${hp.noite.fim}`, noite, 'noite')}
      <p class="peq sec" style="margin:0">Toque num plantão para editar, mudar o status ou excluir. O plantão noturno conta no dia em que começa.</p>
    </div>
    ${barraInferior('calendario', `#novo-${data}`)}
  </div>`;
}
