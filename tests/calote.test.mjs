import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estadoVazio, salvarServico, salvarPlantao, marcarRecebido, excluirPlantao, duplicarPlantao, unirNasDatas,
  podeCalote, marcarCalote, tirarCalote, criarGrupoCalote, salvarGrupoCalote, desfazerGrupoCalote, validarBackup, exportar,
} from '../js/store.js';
import { resumoMes, totalAno, pendencias, lotes, resumoCalotes } from '../js/calculos.js';
import { relatorioMesCSV } from '../js/exportar.js';
import { unidades, COLECOES } from '../js/sincronia.js';

const HOJE = '2026-12-17';

function base() {
  const st = estadoVazio(); st.iniciado = true;
  const s = salvarServico(st, { nome: 'Hospital Teste', sigla: 'HTS', cidade: 'Cidade', valores: { dia: 1000, noite: 1200, h24: 2200, hora: 100, adicional: 0 }, descontoPct: 10, regra: { tipo: 'diaFixo', dia: 10 }, ajuste: 'manter' });
  return { st, s };
}

test('pode calote: só trabalhado, que conta e não pago', () => {
  const { st, s } = base();
  const a = salvarPlantao(st, { servicoId: s.id, data: '2026-11-05', periodo: 'dia', status: 'realizado' });
  const fut = salvarPlantao(st, { servicoId: s.id, data: '2026-12-30', periodo: 'dia' });
  const canc = salvarPlantao(st, { servicoId: s.id, data: '2026-11-06', periodo: 'dia', status: 'cancelado' });
  assert.equal(podeCalote(a, HOJE), true);
  assert.equal(podeCalote(fut, HOJE), false);
  assert.equal(podeCalote(canc, HOJE), false);
  marcarRecebido(st, `${s.id}|2026-12-10`, 1000, '2026-12-10');
  assert.equal(podeCalote(a, HOJE), false);
});

test('calote individual: sai do a receber e dos vencidos, continua produzido', () => {
  const { st, s } = base();
  const a = salvarPlantao(st, { servicoId: s.id, data: '2026-10-05', periodo: 'dia', status: 'agendado' });
  salvarPlantao(st, { servicoId: s.id, data: '2026-10-06', periodo: 'noite', status: 'realizado' });
  assert.equal(pendencias(st, HOJE).length, 1); // lote de 10/11 vencido
  const n = marcarCalote(st, [a.id], { obs: 'cobrei por e-mail' }, HOJE);
  assert.equal(n, 1);
  assert.equal(a.status, 'realizado'); // agendado vira realizado
  assert.equal(a.calote.obs, 'cobrei por e-mail');
  assert.equal(a.calote.desde, HOJE);
  const r = resumoMes(st, '2026-10', HOJE);
  assert.equal(r.produzido, 2200);
  assert.equal(r.calote.valor, 1000);
  assert.equal(r.calote.plantoes, 1);
  const l = lotes(st, HOJE).find((x) => x.data === '2026-11-10');
  assert.equal(l.plantoes.length, 1);
  assert.equal(l.bruto, 1200);
  const t = totalAno(st, 2026, HOJE);
  assert.equal(t.total.calote, 1000);
  assert.equal(t.total.produzido, 2200);
  // marcar recebido o lote não mexe no calote
  marcarRecebido(st, `${s.id}|2026-11-10`, 1200, '2026-12-01');
  assert.equal(a.status, 'realizado');
  assert.ok(a.calote);
  tirarCalote(st, [a.id]);
  assert.equal(a.calote, undefined);
});

test('grupo de calote: título, observação, desfazer e limpeza', () => {
  const { st, s } = base();
  const ps = ['2026-09-01', '2026-09-03', '2026-09-05'].map((d) => salvarPlantao(st, { servicoId: s.id, data: d, periodo: 'dia', status: 'realizado' }));
  const g = criarGrupoCalote(st, { titulo: '  Hospital X  ', obs: 'prometeram em junho' }, ps.map((p) => p.id), HOJE);
  assert.equal(g.titulo, 'Hospital X');
  assert.equal(st.calotes.length, 1);
  assert.ok(ps.every((p) => p.calote.grupoId === g.id));
  marcarCalote(st, [ps[0].id], { obs: 'só este teve glosa' }, HOJE);
  assert.equal(ps[0].calote.grupoId, g.id); // obs não tira do grupo
  const rc = resumoCalotes(st);
  assert.equal(rc.grupos.length, 1);
  assert.equal(rc.grupos[0].valor, 3000);
  assert.equal(rc.grupos[0].qtd, 3);
  assert.equal(rc.avulsos.length, 0);
  assert.equal(resumoCalotes(st, 'liquido').valor, 2700);
  salvarGrupoCalote(st, g.id, { titulo: '', obs: 'novo' });
  assert.equal(st.calotes[0].titulo, 'Calote');
  assert.equal(st.calotes[0].obs, 'novo');
  // tirar um do grupo deixa avulso
  marcarCalote(st, [ps[1].id], { grupoId: null }, HOJE);
  assert.equal(resumoCalotes(st).avulsos.length, 1);
  // excluir plantões até o grupo esvaziar apaga o grupo
  excluirPlantao(st, ps[0].id);
  excluirPlantao(st, ps[2].id);
  assert.equal(st.calotes.length, 0);
});

test('desfazer grupo mantendo ou tirando a marca', () => {
  const { st, s } = base();
  const ps = ['2026-09-01', '2026-09-03'].map((d) => salvarPlantao(st, { servicoId: s.id, data: d, periodo: 'dia', status: 'realizado' }));
  let g = criarGrupoCalote(st, { titulo: 'A' }, ps.map((p) => p.id), HOJE);
  desfazerGrupoCalote(st, g.id, false);
  assert.ok(ps.every((p) => p.calote && !p.calote.grupoId));
  g = criarGrupoCalote(st, { titulo: 'B' }, ps.map((p) => p.id), HOJE);
  desfazerGrupoCalote(st, g.id, true);
  assert.ok(ps.every((p) => !p.calote));
  assert.equal(st.calotes.length, 0);
});

test('calote não une dia e noite, não é duplicado e vai no backup e na sincronia', () => {
  const { st, s } = base();
  const d = salvarPlantao(st, { servicoId: s.id, data: '2026-09-01', periodo: 'dia', status: 'realizado' });
  marcarCalote(st, [d.id], {}, HOJE);
  salvarPlantao(st, { servicoId: s.id, data: '2026-09-01', periodo: 'noite', status: 'realizado' });
  unirNasDatas(st, [{ servicoId: s.id, data: '2026-09-01' }]);
  assert.equal(st.plantoes.filter((p) => p.data === '2026-09-01').length, 2);
  const c = duplicarPlantao(st, d.id, '2026-09-08');
  assert.equal(c.calote, undefined);
  criarGrupoCalote(st, { titulo: 'G' }, [d.id, c.id], HOJE);
  const volta = validarBackup(exportar(st));
  assert.equal(volta.calotes.length, 1);
  assert.ok(volta.plantoes.find((p) => p.id === d.id).calote);
  assert.ok(COLECOES.includes('calotes'));
  assert.ok([...unidades(st).keys()].some((k) => k.startsWith('c:calotes:')));
});

test('relatório CSV marca o calote e a observação', () => {
  const { st, s } = base();
  const a = salvarPlantao(st, { servicoId: s.id, data: '2026-09-01', periodo: 'dia', status: 'realizado' });
  const b = salvarPlantao(st, { servicoId: s.id, data: '2026-09-03', periodo: 'dia', status: 'realizado' });
  criarGrupoCalote(st, { titulo: 'G', obs: 'obs do grupo' }, [a.id, b.id], HOJE);
  marcarCalote(st, [a.id], { obs: 'obs do plantão' }, HOJE);
  const csv = relatorioMesCSV(st, '2026-09', HOJE);
  assert.match(csv, /Calote/);
  assert.match(csv, /obs do plantão/);
  assert.match(csv, /obs do grupo/);
});
