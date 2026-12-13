import test from 'node:test';
import assert from 'node:assert/strict';
import {
  unidades, metaVazia, carimbar, documento, mesclar, deduplicar, montar, metaDoDocumento,
  limparApagados, iguais, primeiraJuncao,
} from '../js/sincronia.js';
import { estadoVazio } from '../js/store.js';

function base() {
  const st = estadoVazio();
  st.iniciado = true;
  st.servicos = [{ id: 's1', nome: 'Hospital Exemplo' }];
  st.plantoes = [{ id: 'p1', servicoId: 's1', data: '2026-12-01' }];
  return st;
}

test('carimbar marca o que mudou, o que entrou e o que saiu', () => {
  const st = base();
  const meta = metaVazia();
  const antes = unidades(st);
  st.plantoes.push({ id: 'p2', servicoId: 's1', data: '2026-12-02' });
  st.servicos[0].nome = 'Hospital Novo';
  st.plantoes = st.plantoes.filter((p) => p.id !== 'p1');
  carimbar(meta, antes, unidades(st), 1000);
  assert.equal(meta.t['c:plantoes:p2'], 1000);
  assert.equal(meta.t['c:servicos:s1'], 1000);
  assert.equal(meta.apagados['c:plantoes:p1'], 1000);
  assert.equal(meta.t['c:plantoes:p1'], undefined);
});

test('juntar: vale a alteração mais recente de cada parte, e apagar chega ao outro lado', () => {
  const a = base();
  const ma = metaVazia();
  carimbar(ma, new Map(), unidades(a), 100);
  const b = structuredClone(a);
  const mb = structuredClone(ma);
  // aparelho A muda o nome; aparelho B apaga o plantão depois e cria outro
  let antes = unidades(a);
  a.servicos[0].nome = 'Nome de A';
  carimbar(ma, antes, unidades(a), 200);
  antes = unidades(b);
  b.plantoes = [{ id: 'p9', servicoId: 's1', data: '2026-12-09' }];
  carimbar(mb, antes, unidades(b), 300);
  const doc = mesclar(documento(a, ma), documento(b, mb));
  const st = montar(doc, estadoVazio(), a);
  assert.equal(st.servicos[0].nome, 'Nome de A');
  assert.deepEqual(st.plantoes.map((p) => p.id), ['p9']);
  assert.equal(doc['c:plantoes:p1'].v, null);
  // a ordem de juntar não muda o resultado
  const doc2 = mesclar(documento(b, mb), documento(a, ma));
  assert.ok(iguais(doc, doc2));
});

test('montar mantém a ordem local e coloca os novos no fim', () => {
  const doc = {
    'c:plantoes:b': { v: { id: 'b' }, t: 1 },
    'c:plantoes:a': { v: { id: 'a' }, t: 1 },
    'c:plantoes:c': { v: { id: 'c' }, t: 1 },
    'a:tema': { v: 'claro', t: 1 },
    't:iniciado': { v: true, t: 1 },
  };
  const st = montar(doc, estadoVazio(), { plantoes: [{ id: 'c' }, { id: 'a' }] });
  assert.deepEqual(st.plantoes.map((p) => p.id), ['c', 'a', 'b']);
  assert.equal(st.ajustes.tema, 'claro');
  assert.equal(st.iniciado, true);
});

test('mesmo dia de plantão fixo criado em dois aparelhos fica uma vez só', () => {
  const doc = {
    'c:plantoes:x1': { v: { id: 'x1', recorrenciaId: 'r1', dataOrigem: '2026-12-05', data: '2026-12-05' }, t: 10 },
    'c:plantoes:x2': { v: { id: 'x2', recorrenciaId: 'r1', dataOrigem: '2026-12-05', data: '2026-12-05', status: 'realizado' }, t: 20 },
    'c:plantoes:x3': { v: { id: 'x3', recorrenciaId: 'r1', dataOrigem: '2026-12-06', data: '2026-12-06' }, t: 10 },
  };
  deduplicar(doc, 99);
  assert.equal(doc['c:plantoes:x1'].v, null);
  assert.equal(doc['c:plantoes:x2'].v.status, 'realizado');
  assert.ok(doc['c:plantoes:x3'].v);
});

test('marcas de apagado antigas saem; meta volta do documento', () => {
  const dia = 86400000;
  const agora = 200 * dia;
  const doc = {
    'c:plantoes:velho': { v: null, t: 10 * dia },
    'c:plantoes:novo': { v: null, t: 150 * dia },
    'c:servicos:s1': { v: { id: 's1' }, t: 5 },
  };
  limparApagados(doc, agora);
  assert.ok(!('c:plantoes:velho' in doc));
  assert.ok('c:plantoes:novo' in doc);
  const meta = metaDoDocumento(doc);
  assert.equal(meta.apagados['c:plantoes:novo'], 150 * dia);
  assert.equal(meta.t['c:servicos:s1'], 5);
});

test('primeira conexão: juntar, só nuvem e só este aparelho', () => {
  const local = { 'c:servicos:L': { v: { id: 'L' }, t: 0 }, 'a:tema': { v: 'azul', t: 0 } };
  const remoto = { 'c:servicos:R': { v: { id: 'R' }, t: 50 }, 'a:tema': { v: 'claro', t: 50 } };
  const j = montar(primeiraJuncao(local, remoto, 'juntar', 100), estadoVazio());
  assert.deepEqual(j.servicos.map((s) => s.id), ['L', 'R']);
  assert.equal(j.ajustes.tema, 'claro');
  const n = montar(primeiraJuncao(local, remoto, 'nuvem', 100), estadoVazio());
  assert.deepEqual(n.servicos.map((s) => s.id), ['R']);
  const docA = primeiraJuncao(local, remoto, 'aparelho', 100);
  const ap = montar(docA, estadoVazio());
  assert.deepEqual(ap.servicos.map((s) => s.id), ['L']);
  assert.equal(ap.ajustes.tema, 'azul');
  assert.equal(docA['c:servicos:R'].v, null);
  // sem nada na nuvem, sobe o deste aparelho
  const vazio = montar(primeiraJuncao(local, null, 'juntar', 100), estadoVazio());
  assert.deepEqual(vazio.servicos.map((s) => s.id), ['L']);
});
