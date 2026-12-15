// Ajustes: horários padrão, início da semana, feriados municipais, backup e apagar dados.

import { store, exportar, textoBackup, validarBackup, estadoVazio, dadosExemplo, gerarOcorrencias } from '../store.js';
import { feriadosNacionais } from '../feriados.js';
import { esc, dataBR, hoje, difDias, SEMANA } from '../util.js';
import { ICONES, CIRCUITO, cabecalhoSecao, barraInferior, dialogo, confirmar, aviso, baixarArquivo, TEMAS } from '../ui.js';
import { gerarICS } from '../exportar.js';
import { nuvem } from '../nuvem.js';

function diasDesdeBackup(st) {
  if (!st.ajustes.ultimoBackup) return null;
  return difDias(st.ajustes.ultimoBackup.slice(0, 10), hoje());
}

export function render(ctx) {
  const { st } = ctx;
  const a = st.ajustes;
  const dias = diasDesdeBackup(st);
  const lembrar = dias === null ? st.plantoes.length > 0 : dias >= 30;
  const ano = Number(ctx.hoje.slice(0, 4));
  const nac = [...feriadosNacionais(ano).entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1));
  const extras = (st.feriadosExtras || []).slice().sort((x, y) => (x.data < y.data ? -1 : 1));

  return `<div class="app">
    ${CIRCUITO}
    <header class="topo">
      <div class="marca">${ICONES.chip}<div><b>AJUSTES</b><small>PREFERÊNCIAS E BACKUP</small></div></div>
    </header>
    <div class="conteudo">
      ${store.semArmazenamento ? '<div class="aviso amarelo">Este navegador não deixa o app guardar dados. O que você lançar some ao fechar. Na versão instalada isso não acontece.</div>' : ''}

      <section class="secao">
        ${cabecalhoSecao('VISUAL')}
        <div class="temas" role="radiogroup" aria-label="Visual do app">${TEMAS.map((t) => `<button type="button" class="tema-op" role="radio" data-tema="${t.id}" aria-checked="${(a.tema || 'circuito') === t.id}">
          <span class="amostra" aria-hidden="true">${t.cores.map((c) => `<span style="background:${c}"></span>`).join('')}</span>
          <b>${esc(t.nome)}</b><small>${esc(t.desc)}</small></button>`).join('')}</div>
        <span class="peq sec">Muda só a aparência. Telas, botões e funções continuam os mesmos.</span>
      </section>

      <section class="secao">
        ${cabecalhoSecao('HORÁRIOS PADRÃO')}
        <div class="linha2">
          <div class="mini"><label for="aj-dia">${ICONES.sol} Dia começa às</label><input id="aj-dia" class="entrada mono" type="time" value="${esc(a.diaInicio)}" data-ajuste="diaInicio"></div>
          <div class="mini"><label for="aj-noite">${ICONES.lua} Noite começa às</label><input id="aj-noite" class="entrada mono" type="time" value="${esc(a.noiteInicio)}" data-ajuste="noiteInicio"></div>
        </div>
        <span class="peq sec">Dia vai de ${esc(a.diaInicio)} a ${esc(a.noiteInicio)}; noite de ${esc(a.noiteInicio)} a ${esc(a.diaInicio)}. Vale para os próximos lançamentos.</span>
      </section>

      <section class="secao">
        ${cabecalhoSecao('DIA + NOITE NO MESMO DIA')}
        <div class="interruptor"><div><div>Unir em plantão de 24h</div><div class="peq sec">Dia e noite do mesmo serviço na mesma data viram um plantão de 24h ao salvar.</div></div>
          <button type="button" role="switch" aria-checked="${a.unir24h !== false}" aria-label="Unir dia e noite em 24h" data-acao="unir24h"></button></div>
      </section>

      <section class="secao">
        ${cabecalhoSecao('SEMANA COMEÇA NO')}
        <div class="seg" role="radiogroup" aria-label="Primeiro dia da semana">
          <button type="button" role="radio" aria-checked="${Number(a.semanaComeca) === 0}" data-semana="0">DOMINGO</button>
          <button type="button" role="radio" aria-checked="${Number(a.semanaComeca) === 1}" data-semana="1">SEGUNDA</button>
        </div>
      </section>

      ${secaoSincronizacao()}

      <section class="secao">
        ${cabecalhoSecao('BACKUP')}
        ${lembrar ? `<div class="aviso amarelo">${dias === null ? 'Você ainda não fez nenhum backup.' : `Último backup há ${dias} dias.`} ${nuvem.conectado() ? 'Mesmo sincronizando, vale guardar uma cópia uma vez por mês.' : 'Os dados ficam só neste aparelho; guarde uma cópia uma vez por mês.'}</div>`
          : `<span class="peq sec">${a.ultimoBackup ? `Último backup em ${esc(dataBR(a.ultimoBackup.slice(0, 10)))}.` : 'Nenhum backup feito ainda.'}</span>`}
        <div class="acoes">
          <button type="button" class="btn" data-acao="exportar">EXPORTAR BACKUP</button>
          <button type="button" class="btn sec2" data-acao="importar">IMPORTAR BACKUP</button>
        </div>
        <span class="peq sec">O backup sai como arquivo de texto (.txt) com serviços, plantões, plantões fixos e recebimentos. Dá para salvar no Drive ou mandar para você mesmo, e importar de volta em qualquer aparelho.</span>
      </section>

      <section class="secao">
        ${cabecalhoSecao('GOOGLE AGENDA')}
        <button type="button" class="btn sec2" data-acao="agenda">${ICONES.download} EXPORTAR PLANTÕES (.ICS)</button>
        <span class="peq sec">Gera um arquivo com seus plantões (sem cancelados e trocados) para importar no Google Agenda.</span>
      </section>

      <section class="secao">
        ${cabecalhoSecao('FERIADOS', String(ano))}
        <span class="peq sec">Os nacionais já estão no calendário. Adicione os da sua cidade para o ajuste de dia útil e o adicional de feriado.</span>
        ${extras.map((x) => `<div class="cartao" style="flex-direction:row;align-items:center;justify-content:space-between;padding:6px 6px 6px 14px">
          <span><span class="mono">${esc(dataBR(x.data))}</span> · ${esc(x.nome)}</span>
          <button type="button" class="btn-icone" data-remover-feriado="${esc(x.data)}" aria-label="Remover ${esc(x.nome)}">${ICONES.lixo}</button></div>`).join('')}
        <button type="button" class="vazio" data-acao="feriado">${ICONES.mais} Adicionar feriado municipal</button>
        <details><summary class="peq sec" style="cursor:pointer;min-height:36px;display:flex;align-items:center">Ver feriados nacionais de ${ano}</summary>
          <div class="peq sec" style="display:flex;flex-direction:column;gap:4px;padding-top:6px">${nac.map(([d, n]) => `<span><span class="mono">${esc(dataBR(d).slice(0, 5))}</span> ${esc(n)}</span>`).join('')}</div>
        </details>
      </section>

      <section class="secao">
        ${cabecalhoSecao('DADOS')}
        ${st.exemplo ? '<div class="aviso">Você está usando dados de exemplo.</div>' : ''}
        <div class="acoes">
          ${st.exemplo ? '<button type="button" class="btn" data-acao="zerar">COMEÇAR DO ZERO</button>' : ''}
          <button type="button" class="btn perigo" data-acao="apagar">APAGAR TODOS OS DADOS</button>
        </div>
      </section>

      <p class="peq sec" style="margin:0">Plantãozão · versão 1 · ${nuvem.conectado() ? 'dados sincronizados pela sua conta' : 'os dados ficam só neste aparelho'}. Primeiro dia da semana: ${SEMANA[Number(a.semanaComeca) || 0]}.</p>
    </div>
    ${barraInferior('ajustes', `#novo-${ctx.hoje}`)}
  </div>`;
}

export function ligar(raiz) {
  const app = raiz.firstElementChild;
  app.querySelectorAll('[data-ajuste]').forEach((el) => el.addEventListener('change', () => {
    if (!el.value) return;
    store.mudar((st) => { st.ajustes[el.dataset.ajuste] = el.value; });
    aviso('Horário salvo.');
  }));
  app.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const ds = b.dataset;
    if (ds.tema) {
      const t = TEMAS.find((x) => x.id === ds.tema);
      store.mudar((st) => { st.ajustes.tema = ds.tema; });
      return aviso(`Visual ${t ? t.nome : ''} aplicado.`);
    }
    if (ds.semana) return store.mudar((st) => { st.ajustes.semanaComeca = Number(ds.semana); });
    if (ds.removerFeriado) {
      return store.mudar((st) => { st.feriadosExtras = st.feriadosExtras.filter((x) => x.data !== ds.removerFeriado); });
    }
    switch (ds.acao) {
      case 'unir24h': {
        const ligar = store.state.ajustes.unir24h === false;
        store.mudar((st) => { st.ajustes.unir24h = ligar; });
        return aviso(ligar ? 'Dia + noite do mesmo serviço vão virar 24h.' : 'Dia e noite ficam separados.');
      }
      case 'nv-projeto': {
        const url = app.querySelector('#nv-url').value;
        const chave = app.querySelector('#nv-chave').value;
        nuvem.definirProjeto(url, chave);
        if (!nuvem.configurada()) return aviso('Confira o endereço (começa com https://) e a chave pública.');
        aviso('Projeto salvo. Agora entre com seu e-mail.');
        return store.mudar(() => {});
      }
      case 'nv-enviar': {
        const email = app.querySelector('#nv-email').value;
        b.disabled = true;
        try {
          await nuvem.enviarCodigo(email);
          aviso('E-mail enviado. Veja a caixa de entrada (e o spam).');
        } catch (err) {
          aviso(err.message);
        }
        b.disabled = false;
        return;
      }
      case 'nv-trocar': {
        delete nuvem.cfg.emailPendente;
        return nuvem.gravar();
      }
      case 'nv-entrar': {
        const cod = app.querySelector('#nv-cod').value;
        b.disabled = true;
        try {
          await nuvem.confirmarCodigo(cod);
        } catch (err) {
          b.disabled = false;
          return aviso(err.message);
        }
        return sincronizarAgora(true);
      }
      case 'nv-entrar-senha': {
        const email = app.querySelector('#nv-email').value;
        const senha = app.querySelector('#nv-senha').value;
        b.disabled = true;
        try {
          await nuvem.entrarComSenha(email, senha);
        } catch (err) {
          b.disabled = false;
          return aviso(err.message);
        }
        return sincronizarAgora(true);
      }
      case 'nv-senha': return criarSenha();
      case 'nv-sync': return sincronizarAgora(false);
      case 'nv-sair': {
        const ok = await confirmar('SAIR DESTE APARELHO', 'Para de sincronizar este aparelho. Os dados continuam aqui e na sua conta.', 'Sair', false);
        if (!ok) return;
        await nuvem.sair();
        return aviso('Este aparelho parou de sincronizar.');
      }
      case 'exportar': return exportarBackup();
      case 'importar': return importarBackup();
      case 'feriado': return novoFeriado();
      case 'agenda': return exportarAgenda();
      case 'zerar': {
        const ok = await confirmar('COMEÇAR DO ZERO', 'Apaga os dados de exemplo e deixa o app vazio para você cadastrar seus serviços.', 'Começar do zero', true);
        if (!ok) return;
        const st = estadoVazio();
        st.iniciado = true;
        store.substituir(st);
        location.hash = '#servico-novo';
        return;
      }
      case 'apagar': {
        const ok = await confirmar('APAGAR TODOS OS DADOS', nuvem.conectado() ? 'Apaga serviços, plantões e recebimentos deste aparelho, da sua conta e de todos os aparelhos que sincronizam com ela. Faça um backup antes se quiser guardar.' : 'Apaga serviços, plantões e recebimentos deste aparelho. Faça um backup antes se quiser guardar.', 'Apagar tudo', true);
        if (!ok) return;
        store.substituir(estadoVazio());
        location.hash = '#inicio';
        return;
      }
      default:
    }
  });
}

function horaBR(ms, segundos) {
  const d = new Date(ms);
  const p2 = (n) => String(n).padStart(2, '0');
  const dia = `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
  return `${dia} às ${p2(d.getHours())}:${p2(d.getMinutes())}${segundos ? `:${p2(d.getSeconds())}` : ''}`;
}

// Compara a última alteração do aparelho e da nuvem. Devolve qual é a mais recente e as horas
// já escritas (com segundos quando as duas caem no mesmo minuto).
export function compararDatas(d) {
  const a = d && d.aparelho;
  const n = d && d.nuvem;
  const mesmoMinuto = a && n && Math.floor(a / 60000) === Math.floor(n / 60000);
  return {
    aparelho: a ? horaBR(a, mesmoMinuto) : null,
    nuvem: n ? horaBR(n, mesmoMinuto) : null,
    recente: a && n ? (a > n ? 'aparelho' : n > a ? 'nuvem' : 'iguais') : a ? 'aparelho' : n ? 'nuvem' : null,
  };
}

// Linhas para mostrar: a mais recente sempre primeiro, marcada como MAIS RECENTE.
export function linhasDatas(d) {
  const c = compararDatas(d);
  if (!c.recente) return [];
  if (c.recente === 'iguais') return [`Aparelho e nuvem com a mesma última alteração: ${c.nuvem}.`];
  const nome = { aparelho: 'ESTE APARELHO', nuvem: 'NUVEM' };
  const outro = c.recente === 'nuvem' ? 'aparelho' : 'nuvem';
  const linhas = [`${nome[c.recente]}: última alteração em ${c[c.recente]}. É A MAIS RECENTE.`];
  if (c[outro]) linhas.push(`${nome[outro]}: última alteração em ${c[outro]}. É a mais antiga.`);
  else linhas.push(`${nome[outro]}: sem dados.`);
  return linhas;
}

// Frase curta para o aviso depois de sincronizar.
export function resumoDatas(d) {
  const c = compararDatas(d);
  if (!c.recente) return '';
  if (c.recente === 'iguais') return `Aparelho e nuvem iguais, última alteração em ${c.nuvem}.`;
  const outro = c.recente === 'nuvem' ? 'aparelho' : 'nuvem';
  const nome = { aparelho: 'este aparelho', nuvem: 'a nuvem' };
  return `Mais recente: ${nome[c.recente]} (${c[c.recente]}). Mais antiga: ${nome[outro]} (${c[outro] || 'sem dados'}).`;
}

function htmlDatas(d) {
  const l = linhasDatas(d);
  if (!l.length) return '';
  return `<div class="datas-sync">${l.map((x, i) => `<div class="${i === 0 ? 'mais-recente' : ''}">${esc(x)}</div>`).join('')}</div>`;
}

export function textoStatusSync() {
  const c = nuvem.cfg;
  if (c.erro) return `Não sincronizou: ${c.erro}`;
  if (c.ultima) return `Última sincronização: ${horaBR(c.ultima)}.`;
  return 'Ainda não sincronizou.';
}

function secaoSincronizacao() {
  const c = nuvem.cfg;
  let corpo;
  if (!nuvem.configurada()) {
    corpo = `<span class="peq sec">Para ver os mesmos dados no celular e no computador, crie um projeto grátis no Supabase e cole aqui o endereço e a chave pública dele.</span>
      <div class="campo"><label for="nv-url">ENDEREÇO DO PROJETO</label><input id="nv-url" class="entrada mono" inputmode="url" autocomplete="off" placeholder="https://xxxx.supabase.co" value="${esc(c.url || '')}"></div>
      <div class="campo"><label for="nv-chave">CHAVE PÚBLICA (ANON / PUBLISHABLE)</label><input id="nv-chave" class="entrada mono" autocomplete="off" value="${esc(c.chave || '')}"></div>
      <button type="button" class="btn sec2" data-acao="nv-projeto">SALVAR PROJETO</button>`;
  } else if (!nuvem.conectado()) {
    // Entrada com senha sempre à mostra; o link do e-mail fica como reserva.
    const pend = c.emailPendente;
    corpo = `${c.erro ? `<div class="aviso amarelo">${esc(c.erro)}</div>` : ''}<span class="peq sec">Entre com o mesmo e-mail e senha em todos os aparelhos. A senha é criada no aparelho que já está conectado, em Criar senha.</span>
      <div class="campo"><label for="nv-email">E-MAIL</label><input id="nv-email" class="entrada" type="email" inputmode="email" autocomplete="username" value="${esc(pend || (c.sessao && c.sessao.email) || c.ultimoEmail || '')}"></div>
      <div class="campo"><label for="nv-senha">SENHA</label><input id="nv-senha" class="entrada" type="password" autocomplete="current-password"></div>
      <div class="acoes">
        <button type="button" class="btn" data-acao="nv-entrar-senha">ENTRAR</button>
        <button type="button" class="btn sec2" data-acao="nv-enviar">RECEBER LINK NO E-MAIL</button>
      </div>
      ${pend ? `<span class="peq sec">Link enviado para ${esc(pend)}. Se o link abrir no navegador e não aqui, segure o link no e-mail, copie sem abrir e cole abaixo. Só o e-mail MAIS NOVO vale.</span>
      <div class="campo"><label for="nv-cod">LINK DO E-MAIL OU CÓDIGO</label><input id="nv-cod" class="entrada mono" autocomplete="off" autocapitalize="off" spellcheck="false"></div>
      <div class="acoes">
        <button type="button" class="btn sec2" data-acao="nv-entrar">ENTRAR COM O LINK</button>
        <button type="button" class="btn sec2" data-acao="nv-trocar">CANCELAR LINK</button>
      </div>` : ''}`;
  } else {
    corpo = `<span class="peq sec">Conectado como ${esc((c.sessao && c.sessao.email) || '')}. Sincroniza sozinho ao abrir o app e depois de cada alteração.</span>
      <div class="${c.erro ? 'aviso amarelo' : 'peq sec'}" data-sync-status>${esc(textoStatusSync())}</div>
      ${c.datas ? `<span class="peq sec">Na última sincronização:</span>${htmlDatas(c.datas)}<span class="peq sec">Em cada item fica sempre a alteração mais recente, seja do aparelho ou da nuvem.</span>` : ''}
      <div class="acoes">
        <button type="button" class="btn" data-acao="nv-sync">SINCRONIZAR AGORA</button>
        <button type="button" class="btn sec2" data-acao="nv-sair">SAIR DESTE APARELHO</button>
      </div>
      ${c.temSenha ? '' : '<span class="peq sec">Crie uma senha para entrar nos outros aparelhos sem depender do link do e-mail.</span>'}
      <button type="button" class="btn sec2" data-acao="nv-senha">${c.temSenha ? 'TROCAR SENHA' : 'CRIAR SENHA'}</button>`;
  }
  return `<section class="secao">${cabecalhoSecao('SINCRONIZAÇÃO')}${corpo}</section>`;
}

// Pergunta o que manter quando aparelho e conta têm dados diferentes. Devolve o modo ou null.
let perguntando = false;
export async function escolherDados(r) {
  if (perguntando) return null;
  perguntando = true;
  try {
    const n = r.pendentes || 0;
    const c = compararDatas(r.datas);
    const rotulo = (lado) => (c.recente === lado ? 'MAIS RECENTE' : c.recente === 'iguais' ? 'mesma hora' : 'mais antiga');
    const opNuvem = { valor: 'nuvem', texto: `${r.conflito ? 'Ficar com os da nuvem' : 'Ficar só com os da conta'}${c.nuvem ? ` (${rotulo('nuvem')}, ${c.nuvem})` : ''}`, estilo: 'sec2' };
    const opAparelho = { valor: 'aparelho', texto: `${r.conflito ? 'Ficar com os deste aparelho' : 'Ficar só com os deste aparelho'}${c.aparelho ? ` (${rotulo('aparelho')}, ${c.aparelho})` : ''}`, estilo: 'sec2' };
    const lados = c.recente === 'aparelho' ? [opAparelho, opNuvem] : [opNuvem, opAparelho];
    const modo = await dialogo({
      titulo: r.conflito ? 'DADOS DIFERENTES' : 'JUNTAR OS DADOS',
      texto: r.conflito
        ? `Este aparelho tem ${n} ${n === 1 ? 'alteração que ainda não foi' : 'alterações que ainda não foram'} para a nuvem, e a nuvem recebeu alterações de outro aparelho.`
        : store.state.exemplo
          ? 'Este aparelho e a sua conta já têm dados. Se aqui só tem os dados de exemplo, escolha ficar só com os da conta.'
          : 'Este aparelho e a sua conta já têm dados.',
      conteudo: `${htmlDatas(r.datas)}<p class="peq sec">Recomendado: manter a alteração mais recente de cada item. Onde só um lado mudou, nada se perde. Se escolher um lado inteiro, o outro é apagado.</p>`,
      opcoes: [
        { valor: 'juntar', texto: 'Manter a mais recente de cada item (recomendado)' },
        ...lados,
      ],
    });
    return typeof modo === 'string' ? modo : (modo && modo.valor) || null;
  } finally {
    perguntando = false;
  }
}

export async function sincronizarAgora(primeira) {
  let r = await nuvem.sincronizar();
  if (r.escolher) {
    const m = await escolherDados(r);
    if (!m) return aviso('Nada foi mudado. Pergunto de novo na próxima sincronização.');
    r = await nuvem.sincronizar(m);
  }
  if (r.ok) return aviso(`${primeira ? 'Pronto: este aparelho está sincronizado.' : 'Sincronizado.'} ${resumoDatas(r.datas)}`.trim());
  if (r.erro) return aviso(r.erro);
  return null;
}

async function exportarBackup() {
  const r = await dialogo({
    titulo: 'BACKUP',
    texto: 'Escolha como guardar. O arquivo de texto (.txt) abre em qualquer celular ou computador e é o mesmo que você usa para importar.',
    opcoes: [
      { valor: 'txt', texto: 'Baixar arquivo de texto (.txt)' },
      { valor: 'json', texto: 'Baixar arquivo .json', estilo: 'sec2' },
      { valor: 'copiar', texto: 'Copiar o texto', estilo: 'sec2' },
    ],
  });
  if (!r) return;
  const escolha = typeof r === 'string' ? r : r.valor;
  const txt = textoBackup(store.state);
  let ok = false;
  if (escolha === 'copiar') {
    try {
      await navigator.clipboard.writeText(txt);
      ok = true;
      aviso('Backup copiado. Cole numa nota ou num e-mail para você.');
    } catch (e) {
      return mostrarTextoBackup(txt, 'Não consegui copiar sozinho. Selecione o texto abaixo e copie.');
    }
  } else {
    const nome = `plantaozao-backup-${hoje()}.${escolha === 'json' ? 'json' : 'txt'}`;
    const res = await baixarArquivo(nome, escolha === 'json' ? exportar(store.state) : txt, escolha === 'json' ? 'application/json' : 'text/plain;charset=utf-8');
    if (res === 'salvo') {
      ok = true;
      aviso(`Backup salvo: ${nome}. Procure nos downloads.`);
    } else if (res === 'recusado') {
      return aviso('Download cancelado. Nada foi salvo.');
    } else {
      return mostrarTextoBackup(txt, 'Não consegui baixar aqui. Copie o texto abaixo e guarde numa nota ou num e-mail para você.');
    }
  }
  if (ok) store.mudar((st) => { st.ajustes.ultimoBackup = new Date().toISOString(); });
}

async function mostrarTextoBackup(txt, texto) {
  const r = await dialogo({
    titulo: 'BACKUP EM TEXTO',
    texto,
    conteudo: `<textarea class="entrada mono" readonly rows="8" style="font-size:11px" aria-label="Texto do backup">${esc(txt)}</textarea>`,
    opcoes: [{ valor: 'ok', texto: 'Já guardei' }],
  });
  if (r) store.mudar((st) => { st.ajustes.ultimoBackup = new Date().toISOString(); });
}

async function importarBackup() {
  const r = await dialogo({
    titulo: 'IMPORTAR BACKUP',
    texto: 'Escolha o arquivo do backup (.txt ou .json) ou cole o texto. Os dados atuais deste aparelho serão substituídos.',
    conteudo: `<input type="file" accept=".txt,.json,text/plain,application/json" class="entrada" id="imp-arq" aria-label="Arquivo do backup">
      <textarea class="entrada mono" id="imp-txt" rows="5" style="font-size:11px" placeholder="…ou cole aqui o texto do backup" aria-label="Texto do backup"></textarea>`,
    aoAbrir: (el) => {
      el.querySelector('#imp-arq').addEventListener('change', async (e) => {
        const arq = e.target.files && e.target.files[0];
        if (arq) el.querySelector('#imp-txt').value = await arq.text();
      });
    },
    opcoes: [{ valor: 'ok', texto: 'Importar e substituir', estilo: 'perigo' }],
    coletar: (el) => el.querySelector('#imp-txt').value,
  });
  if (!r || !r.dados || !r.dados.trim()) return;
  try {
    const novo = validarBackup(r.dados);
    gerarOcorrencias(novo);
    store.substituir(novo);
    aviso(`Backup importado: ${novo.servicos.length} serviços e ${novo.plantoes.length} plantões.`);
    location.hash = '#calendario';
  } catch (e) {
    aviso(e.message);
  }
}

async function novoFeriado() {
  const r = await dialogo({
    titulo: 'FERIADO MUNICIPAL',
    conteudo: `<div class="campo"><label for="fe-d">DATA</label><input id="fe-d" class="entrada mono" type="date"></div>
      <div class="campo"><label for="fe-n">NOME</label><input id="fe-n" class="entrada" placeholder="Aniversário da cidade"></div>
      <label class="interruptor" style="cursor:pointer"><span>Repete todo ano</span><input type="checkbox" id="fe-a" checked style="width:22px;height:22px;accent-color:var(--verde)"></label>`,
    opcoes: [{ valor: 'ok', texto: 'Adicionar' }],
    coletar: (el) => ({ data: el.querySelector('#fe-d').value, nome: el.querySelector('#fe-n').value.trim(), anual: el.querySelector('#fe-a').checked }),
  });
  if (!r || !r.dados || !r.dados.data) return;
  const { data, nome, anual } = r.dados;
  store.mudar((st) => {
    const lista = [];
    const y0 = Number(data.slice(0, 4));
    const anos = anual ? [y0, y0 + 1, y0 + 2] : [y0];
    for (const y of anos) lista.push({ data: `${y}${data.slice(4)}`, nome: nome || 'Feriado municipal' });
    const existentes = new Set(st.feriadosExtras.map((x) => x.data));
    st.feriadosExtras = [...st.feriadosExtras, ...lista.filter((x) => !existentes.has(x.data))];
  });
  aviso('Feriado adicionado. Datas de pagamento novas já consideram ele.');
}

async function exportarAgenda() {
  const escolha = await dialogo({
    titulo: 'EXPORTAR PARA A AGENDA',
    texto: 'Quais plantões entram no arquivo?',
    opcoes: [{ valor: 'futuros', texto: 'De hoje em diante' }, { valor: 'todos', texto: 'Todos, inclusive os passados', estilo: 'sec2' }],
  });
  if (!escolha) return;
  const { texto, quantidade } = gerarICS(store.state, escolha === 'futuros' ? { desde: hoje() } : {});
  if (!quantidade) return aviso('Nenhum plantão para exportar.');
  const nome = `plantoes-${hoje()}.ics`;
  const res = await baixarArquivo(nome, texto, 'text/calendar;charset=utf-8');
  if (res === 'recusado') return aviso('Download cancelado. Nada foi salvo.');
  const ok = res === 'salvo';
  await dialogo({
    titulo: ok ? 'ARQUIVO PRONTO' : 'NÃO CONSEGUI BAIXAR',
    texto: ok
      ? `${quantidade} ${quantidade === 1 ? 'plantão' : 'plantões'} em ${nome}. O app do Google Agenda no celular não importa arquivos: abra calendar.google.com no computador, vá em Configurações › Importar e exportar e escolha o arquivo. Dica: crie antes uma agenda chamada Plantões e importe nela; se lançar de novo, dá para apagar essa agenda e importar outra vez sem misturar.`
      : 'Este navegador não deixou baixar o arquivo. Tente pelo app instalado ou por outro navegador.',
    opcoes: [{ valor: 'ok', texto: 'Entendi' }],
  });
}

export { dadosExemplo };

// Criar ou trocar a senha da conta, no aparelho que já está conectado.
async function criarSenha() {
  const r = await dialogo({
    titulo: nuvem.cfg.temSenha ? 'TROCAR SENHA' : 'CRIAR SENHA',
    texto: 'Com a senha, os outros aparelhos entram direto, sem link no e-mail. Use pelo menos 8 caracteres.',
    conteudo: `<div class="campo"><label for="dlg-senha">SENHA NOVA</label><input id="dlg-senha" class="entrada" type="password" autocomplete="new-password"></div>
      <div class="campo"><label for="dlg-senha2">REPITA A SENHA</label><input id="dlg-senha2" class="entrada" type="password" autocomplete="new-password"></div>`,
    opcoes: [{ texto: 'Salvar senha', valor: true }],
    coletar: (el) => ({ a: el.querySelector('#dlg-senha').value, b: el.querySelector('#dlg-senha2').value }),
  });
  if (!r || !r.valor) return;
  if (r.dados.a !== r.dados.b) return aviso('As duas senhas não são iguais. Tente de novo.');
  try {
    await nuvem.definirSenha(r.dados.a);
  } catch (err) {
    return aviso(err.message);
  }
  aviso('Senha salva. Nos outros aparelhos, entre com e-mail e senha.');
}
