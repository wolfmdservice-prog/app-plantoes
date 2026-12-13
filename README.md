# App de Plantões

App pessoal para organizar plantões médicos: calendário com faixas de DIA e NOITE, uma cor por serviço (hospital), valor de cada plantão e data provável de pagamento, para saber quanto entra em cada mês.

Esta é a versão 1, para a web (PWA instalável no celular). A ideia é depois portar para Android nativo.

## Telas

- Calendário: resumo do mês (a receber, recebido, vencido, previsto, produzido, plantões e horas), grade com faixas DIA/NOITE, bolinhas por serviço, `$` nos dias de pagamento, feriados sublinhados, legenda que liga e desliga serviços. Deslize para trocar de mês. Segure uma faixa para lançar um plantão rápido; a faixa LANÇAMENTO RÁPIDO abaixo do calendário escolhe o serviço e se lança dia ou noite (conforme a faixa) ou 24h. Salvar um plantão volta ao calendário do mês dele.
- Dia: plantões do dia separados em DIA e NOITE, com horário, valor, data de pagamento e status.
- Plantão: novo e edição. Serviço, período (dia, noite, 24 h, personalizado), valor sugerido editável, data de pagamento calculada, status, aviso de conflito, duplicar, excluir e Repetir (plantão fixo semanal, por ciclo como 12x36, ou mensal). Mudanças em plantão fixo perguntam: só este, este e os próximos, ou todos. Mudar a data de um plantão fixo move só aquela ocorrência (o dia mostra "movido de"). Dia + noite do mesmo serviço na mesma data viram um plantão de 24h ao salvar (valor de 24h do serviço, ou a soma se algum valor foi digitado); cancelado, trocado e pago ficam de fora, duas séries fixas não se unem, e o aviso traz DESFAZER (lançamento rápido) ou SEPARAR (formulário). Dá para desligar em Ajustes.
- Recebimentos: total bruto ou líquido do mês, pagamentos agrupados por serviço e data, "Marcar recebido" (fica registrado o valor que você digita, e esse valor passa a valer nos totais; opcionalmente registra a diferença do previsto, com motivo), pendências vencidas, produzido por serviço, projeção de 6 meses, total do ano por serviço (produzido, recebido e a receber, para o imposto de renda) e relatório do mês em planilha (.csv).
- Serviços: lista, plantões fixos (pausar, retomar, encerrar) e arquivados.
- Serviço: nome, sigla, cor, local, tipo de pagamento (PJ, Dividendos da Sociedade Médica, Cooperativa, RPA, CLT ou Outro), valores, desconto, regra de pagamento e ajuste de dia útil. Ao mudar a regra, oferece recalcular os plantões ainda não pagos.
- Ajustes: visual (Circuito, o original, e 4 alternativas minimalistas com layout próprio: Papel, Noturno, Terminal e Editorial; só muda a aparência, as funções são as mesmas), horários padrão, unir dia + noite em 24h (liga e desliga), primeiro dia da semana, backup (baixar como arquivo de texto .txt ou .json, ou copiar o texto; importar de .txt, .json ou texto colado), exportar plantões para o Google Agenda (.ics), feriados municipais, apagar dados.

## Contagem de plantões

Plantões são contados sempre em números inteiros: 12 h = 1 plantão, 24 h = 2. Plantão curto conta 1; personalizado arredonda pelas horas (horas ÷ 12).

## Regras de pagamento

1. Dia fixo do mês seguinte.
2. Dia fixo, N meses depois.
3. Fechamento + dia fixo (plantões até o dia de fechamento entram no ciclo do mês; depois dele, no ciclo seguinte).
4. N dias após o plantão.
5. Semanal (um dia da semana, na semana seguinte).

Se a data cair em fim de semana ou feriado, o serviço pode manter, antecipar ou adiar. Feriados nacionais (incluindo Carnaval, Sexta-feira Santa e Corpus Christi) são calculados; municipais entram em Ajustes.

## Escolhas técnicas

- HTML, CSS e JavaScript puros (módulos ES), sem etapa de build e sem dependências em produção. Fácil de abrir, hospedar e depois portar.
- Dados no próprio aparelho (`localStorage`, chave `app-plantoes:v1`). Backup manual em arquivo de texto (.txt).
- Sincronização opcional entre aparelhos pelo Supabase (plano grátis), entrando com código enviado por e-mail. Cada alteração guarda quando foi feita e vale a mais recente; apagar também se propaga. Passo a passo em `SUPABASE.md`.
- Datas sempre como texto `AAAA-MM-DD` no horário local, para não haver erro de fuso.
- Lógica (regras, recorrência, cálculos, estado) em funções puras testadas com o executor de testes do próprio Node.
- Fontes Inter e JetBrains Mono embutidas (licença SIL OFL, em `fonts/`).
- Service worker para abrir sem internet quando o app é servido por HTTPS.

## Rodar

```
npm run serve        # abre em http://localhost:8080
npm test             # testes (Node 20 ou mais novo)
```

## Estrutura

```
index.html, manifest.webmanifest, sw.js
css/app.css
js/util.js, feriados.js, regras.js, recorrencia.js, calculos.js, store.js, exportar.js
js/sincronia.js (juntar dados), nuvem.js (Supabase), config.js (endereço e chave pública)
js/ui.js, app.js
js/views/  calendario, dia, plantao, recebimentos, servicos, servico, ajustes, inicio
tests/
```
