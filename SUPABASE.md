# Sincronização entre aparelhos (Supabase)

O app guarda tudo no próprio aparelho e, se você quiser, sincroniza com um banco de dados seu no
Supabase (plano grátis, sem cartão). Cada pessoa entra com o próprio e-mail e só enxerga a própria
linha da tabela.

## 1. Criar a conta e o projeto

1. Crie uma conta em https://supabase.com (pode entrar com o GitHub).
2. Clique em New project. Escolha um nome (por exemplo `plantoes`), uma senha do banco (guarde,
   mas o app não usa) e a região South America (São Paulo).
3. Espere o projeto ficar pronto (1 a 2 minutos).

## 2. Criar a tabela

No menu da esquerda, abra SQL Editor, clique em New query, cole tudo abaixo e clique em Run:

```sql
create table public.estados (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  dados jsonb not null,
  versao integer not null default 1,
  atualizado_em timestamptz not null default now()
);

alter table public.estados enable row level security;

create policy "dono le" on public.estados
  for select to authenticated using (auth.uid() = user_id);
create policy "dono cria" on public.estados
  for insert to authenticated with check (auth.uid() = user_id);
create policy "dono altera" on public.estados
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.estados to authenticated;
```

Deve aparecer "Success. No rows returned".

## 3. Fazer o e-mail trazer um código

O app entra com um código de 6 números enviado por e-mail (sem senha). Por padrão o Supabase manda
só um link, então:

1. Abra Authentication > Emails (em alguns painéis: Authentication > Email Templates).
2. No modelo Magic Link, troque o texto por:

   ```html
   <h2>Seu código do App de Plantões</h2>
   <p>Digite este código no app: <strong>{{ .Token }}</strong></p>
   ```

3. Faça o mesmo no modelo Confirm signup (é o que chega no primeiro acesso).
4. Salve os dois.

O plano grátis manda poucos e-mails por hora. Se o código não chegar, espere alguns minutos e
veja o spam.

## 4. Pegar o endereço e a chave pública

Em Project Settings > API (ou no botão Connect, no topo):

- Project URL, algo como `https://abcdefgh.supabase.co`
- a chave publishable (`sb_publishable_...`) ou, nos projetos antigos, a chave anon

As duas são públicas por natureza: ficam no app e a proteção vem das regras da tabela.
Nunca use a chave secret / service_role no app.

Você pode colar as duas em Ajustes > Sincronização em cada aparelho, ou colocar em `js/config.js`
para o app já vir configurado.

## 5. Entrar e fechar a porta

1. No app: Ajustes > Sincronização > seu e-mail > Enviar código > digite o código > Entrar.
2. Depois de entrar no primeiro aparelho, no Supabase abra Authentication > Sign In / Providers
   (em alguns painéis: Authentication > Providers > Email) e desligue "Allow new users to sign up".
   Assim ninguém mais cria conta no seu projeto. Você continua entrando normalmente.
3. Nos outros aparelhos, entre com o mesmo e-mail.

## Como os dados se juntam

- Cada serviço, plantão, plantão fixo, recebimento e ajuste guarda quando foi alterado.
- Ao sincronizar, vale a alteração mais recente de cada item. Apagar num aparelho apaga nos outros.
- O app sincroniza ao abrir, ao voltar para ele, ao voltar a internet, a cada 2 minutos e
  logo depois de cada alteração. Sem internet, tudo continua funcionando e sobe depois.
- Na primeira vez em que um aparelho que já tem dados entra numa conta que também tem, o app
  pergunta: juntar os dois, ficar só com os da conta ou só com os do aparelho.
- O backup em .txt continua valendo como cópia de segurança.
