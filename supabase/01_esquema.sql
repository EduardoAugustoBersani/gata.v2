-- ═══════════════════════════════════════════════════════════════════
--  APONTAMENTO DE ATIVIDADES — TIME DE AUTOMAÇÃO
--  Supabase / Postgres 15+
--
--  Rodar em: Supabase → SQL Editor → colar tudo → Run.
--  Depois rodar 02_seed.sql.
--
--  MODELO DE ACESSO: CONTA ÚNICA DO TIME
--  O time entra com um login só (ta.do@premierpet.com.br). Por isso
--  "quem apontou" NÃO pode vir do usuário autenticado — seria sempre
--  a mesma pessoa e a rastreabilidade morreria aí.
--
--  A solução é separar as duas coisas:
--    auth.users  → quem tem permissão de entrar no sistema
--    tecnicos    → quem executou o trabalho
--
--  A interface pede "quem está apontando" e grava isso em cada
--  registro. Quando quiserem migrar para uma conta por pessoa, basta
--  preencher tecnicos.usuario_id — nada mais muda.
-- ═══════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";


-- ═══ 1. ACESSO E PESSOAS ═══════════════════════════════════════════

create type papel_usuario as enum ('operacao','coordenador','leitura','admin');

-- Perfil da CONTA de acesso. Senha fica em auth.users (hash bcrypt),
-- gerenciada pelo Supabase Auth. Nunca aqui.
create table perfis (
  id        uuid primary key references auth.users(id) on delete cascade,
  nome      text not null,
  papel     papel_usuario not null default 'operacao',
  ativo     boolean not null default true,
  criado_em timestamptz not null default now()
);

create or replace function fn_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, nome, papel)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)),
          coalesce((new.raw_user_meta_data->>'papel')::papel_usuario, 'operacao'));
  return new;
end $$;

create trigger trg_novo_usuario after insert on auth.users
  for each row execute function fn_novo_usuario();

-- PESSOAS que executam o trabalho. Independente do login.
create table tecnicos (
  id         smallserial primary key,
  nome       text not null unique,
  matricula  text,
  ativo      boolean not null default true,
  usuario_id uuid references auth.users(id),  -- para o dia da conta por pessoa
  criado_em  timestamptz not null default now()
);

create or replace function esta_logado() returns boolean
language sql stable as $$ select auth.uid() is not null $$;


-- ═══ 2. CADASTROS ══════════════════════════════════════════════════
-- Fim do texto livre: na planilha atual "área" tem 23 grafias para
-- 8 áreas reais. O time pode criar item novo durante o apontamento,
-- mas ele nasce 'pendente' e alguém revisa depois.

create type origem_cadastro  as enum ('sistema','usuario');
create type revisao_cadastro as enum ('aprovado','pendente','fundido');

create table areas (
  id      smallserial primary key,
  nome    text not null unique,
  ativo   boolean not null default true,
  ordem   smallint not null default 100,
  origem  origem_cadastro  not null default 'sistema',
  revisao revisao_cadastro not null default 'aprovado',
  criado_em timestamptz not null default now()
);

create table linhas (
  id      serial primary key,
  area_id smallint not null references areas(id),
  nome    text not null,
  ativo   boolean not null default true,
  origem  origem_cadastro  not null default 'sistema',
  revisao revisao_cadastro not null default 'aprovado',
  criado_em timestamptz not null default now(),
  unique (area_id, nome)
);

create table equipamentos (
  id       serial primary key,
  area_id  smallint not null references areas(id),
  linha_id int references linhas(id),
  nome     text not null,
  tag      text,
  criticidade smallint not null default 2 check (criticidade between 1 and 3),
              -- 1 derruba a linha · 2 média · 3 baixa
  ativo    boolean not null default true,
  origem   origem_cadastro  not null default 'sistema',
  revisao  revisao_cadastro not null default 'aprovado',
  criado_em timestamptz not null default now(),
  unique (area_id, nome)
);
create index on equipamentos (area_id);
create index on equipamentos (linha_id);

create table tipos_atividade (
  id         smallserial primary key,
  nome       text not null unique,
  cor        text not null default '#7A8794',
  emergencia boolean not null default false,
  exige_os   boolean not null default false,
  ativo      boolean not null default true,
  ordem      smallint not null default 100
);

-- Taxonomia de falha (ISO 14224 adaptada). Três perguntas curtas em
-- lista fechada: o que a máquina fez, por que, e o que foi feito.
create table modos_falha (
  id smallserial primary key,
  categoria text not null,
  nome text not null,
  ativo boolean not null default true,
  unique (categoria, nome)
);
create table causas_falha (
  id smallserial primary key, nome text not null unique, ativo boolean not null default true);
create table acoes_manutencao (
  id smallserial primary key, nome text not null unique, ativo boolean not null default true);


-- ═══ 3. ATENDIMENTOS ═══════════════════════════════════════════════

create type status_os      as enum ('sem_os','aberta','em_andamento','aguardando_pcm','fechada');
create type sistema_parada as enum ('nenhum','pcfactory','prodwin','pendente');

create sequence seq_protocolo;

create table atendimentos (
  id        uuid primary key default gen_random_uuid(),
  protocolo text not null unique
            default 'AT-' || to_char(now() at time zone 'America/Sao_Paulo','YYYY') || '-' ||
                    lpad(nextval('seq_protocolo')::text, 5, '0'),

  -- ── Tempo de ATIVIDADE: quanto o técnico ficou no chamado ──
  inicio_em timestamptz not null,
  fim_em    timestamptz,
  tempo_atividade_min int generated always as (
    case when fim_em is null then null
         else (extract(epoch from (fim_em - inicio_em)) / 60)::int end) stored,

  -- ── Tempo de MÁQUINA PARADA: quanto a produção ficou fora ──
  -- Grandeza diferente da de cima. A máquina pode parar 40 min antes
  -- de alguém ser chamado e voltar a produzir enquanto o técnico
  -- ainda fecha a OS. Misturar as duas — como a planilha faz —
  -- inviabiliza MTTR, disponibilidade e a conversa com a produção.
  parou_maquina boolean not null,
  parada_em     timestamptz,
  retomada_em   timestamptz,
  tempo_parada_min int generated always as (
    case when parada_em is null or retomada_em is null then null
         else (extract(epoch from (retomada_em - parada_em)) / 60)::int end) stored,
  -- Separa "demoramos a chegar" de "demoramos a consertar".
  tempo_resposta_min int generated always as (
    case when parada_em is null then null
         else (extract(epoch from (inicio_em - parada_em)) / 60)::int end) stored,
  sistema_parada sistema_parada not null default 'nenhum',

  data date not null,                    -- preenchida por trigger

  tipo_id        smallint not null references tipos_atividade(id),
  area_id        smallint not null references areas(id),
  linha_id       int      references linhas(id),
  equipamento_id int      references equipamentos(id),

  -- ── Rastreabilidade ──
  sintoma    text not null,
  modo_id    smallint references modos_falha(id),
  causa_id   smallint references causas_falha(id),
  acao_id    smallint references acoes_manutencao(id),
  componente text,
  descricao  text,
  reincidencia_de uuid references atendimentos(id),

  os     text,
  status status_os not null default 'sem_os',

  -- Quem apontou (pessoa) x qual conta gravou (auditoria de acesso).
  apontado_por smallint not null references tecnicos(id),
  conta_id     uuid     not null references perfis(id),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  constraint ck_atividade      check (fim_em is null or fim_em > inicio_em),
  constraint ck_atividade_max  check (tempo_atividade_min is null or tempo_atividade_min <= 960),
  constraint ck_parada_ordem   check (retomada_em is null or parada_em is null or retomada_em > parada_em),
  constraint ck_parou_tem_hora check (not parou_maquina or parada_em is not null),
  constraint ck_nao_parou      check (parou_maquina or (parada_em is null and retomada_em is null)),
  constraint ck_sistema        check (parou_maquina or sistema_parada = 'nenhum'),
  constraint ck_os_status      check (status = 'sem_os' or os is not null),
  constraint ck_nao_pai_de_si  check (reincidencia_de is null or reincidencia_de <> id)
);

create index on atendimentos (data desc);
create index on atendimentos (equipamento_id, data desc);
create index on atendimentos (area_id, data desc);
create index on atendimentos (apontado_por, data desc);
create index on atendimentos (modo_id);
create index on atendimentos (reincidencia_de);
create index on atendimentos (parou_maquina) where parou_maquina;
create index on atendimentos (id) where fim_em is null;   -- chamados em curso

-- Um atendimento, N técnicos. A planilha de hoje copia a linha
-- inteira por técnico e conta as horas em dobro quando dois atendem
-- juntos — este é o ponto que corrige isso.
create table atendimento_tecnicos (
  atendimento_id uuid     not null references atendimentos(id) on delete cascade,
  tecnico_id     smallint not null references tecnicos(id),
  primary key (atendimento_id, tecnico_id)
);
create index on atendimento_tecnicos (tecnico_id);

create or replace function fn_atendimento_before() returns trigger
language plpgsql as $$
begin
  new.data := (new.inicio_em at time zone 'America/Sao_Paulo')::date;
  new.atualizado_em := now();
  return new;
end $$;

create trigger trg_atendimento_before before insert or update on atendimentos
  for each row execute function fn_atendimento_before();

-- Quem apontou entra automaticamente na lista de executantes.
create or replace function fn_exige_tecnico() returns trigger
language plpgsql as $$
begin
  insert into atendimento_tecnicos (atendimento_id, tecnico_id)
  values (new.id, new.apontado_por)
  on conflict do nothing;
  return null;
end $$;

create constraint trigger trg_exige_tecnico
  after insert on atendimentos deferrable initially deferred
  for each row execute function fn_exige_tecnico();


-- ═══ 4. PENDÊNCIAS ═════════════════════════════════════════════════
-- Na planilha é uma coluna de texto: ninguém sabe o que segue aberto,
-- de quem é, nem desde quando.

create type status_pendencia as enum ('aberta','resolvida','cancelada');

create table pendencias (
  id uuid primary key default gen_random_uuid(),
  atendimento_id uuid not null references atendimentos(id) on delete cascade,
  descricao      text not null,
  responsavel_id smallint references tecnicos(id),
  prazo          date,
  status         status_pendencia not null default 'aberta',
  resolucao      text,
  resolvido_por  smallint references tecnicos(id),
  resolvido_em   timestamptz,
  criado_em      timestamptz not null default now(),
  constraint ck_resolucao check (status <> 'resolvida' or resolucao is not null)
);
create index on pendencias (status, prazo);


-- ═══ 5. AUDITORIA ══════════════════════════════════════════════════
-- Com conta compartilhada isto deixa de ser opcional: é o único
-- lugar que registra que um valor mudou depois de gravado.

create table log_alteracoes (
  id       bigserial primary key,
  tabela   text not null,
  registro text not null,
  operacao text not null,
  campos   jsonb,
  conta    uuid,
  em       timestamptz not null default now()
);
create index on log_alteracoes (tabela, registro, em desc);

create or replace function fn_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare diff jsonb := '{}'::jsonb; a jsonb; d jsonb; k text;
begin
  if tg_op = 'DELETE' then
    insert into log_alteracoes(tabela, registro, operacao, campos, conta)
    values (tg_table_name, old.id::text, 'DELETE', to_jsonb(old), auth.uid());
    return old;
  end if;
  if tg_op = 'UPDATE' then
    a := to_jsonb(old); d := to_jsonb(new);
    for k in select jsonb_object_keys(d) loop
      if k <> 'atualizado_em' and (a->k) is distinct from (d->k) then
        diff := diff || jsonb_build_object(k, jsonb_build_array(a->k, d->k));
      end if;
    end loop;
    if diff = '{}'::jsonb then return new; end if;
  end if;
  insert into log_alteracoes(tabela, registro, operacao, campos, conta)
  values (tg_table_name, new.id::text, tg_op,
          case when tg_op='UPDATE' then diff else to_jsonb(new) end, auth.uid());
  return new;
end $$;

create trigger trg_log_atend after insert or update or delete on atendimentos
  for each row execute function fn_log();
create trigger trg_log_pend after insert or update or delete on pendencias
  for each row execute function fn_log();


-- ═══ 6. SEGURANÇA (RLS) ════════════════════════════════════════════
-- Obrigatório: a anon key roda no navegador. Sem RLS, qualquer pessoa
-- com o endereço do projeto lê a base inteira pela API REST, sem login.
--
-- Como o acesso é por conta única, a regra é simples: quem está
-- autenticado trabalha; quem não está não vê nada.

do $$ declare t text;
begin
  foreach t in array array['perfis','tecnicos','areas','linhas','equipamentos',
                           'tipos_atividade','modos_falha','causas_falha',
                           'acoes_manutencao','atendimentos','atendimento_tecnicos',
                           'pendencias','log_alteracoes'] loop
    execute format('alter table %I enable row level security', t);
  end loop;

  -- Leitura e escrita para sessão autenticada.
  foreach t in array array['tecnicos','areas','linhas','equipamentos','tipos_atividade',
                           'modos_falha','causas_falha','acoes_manutencao',
                           'atendimentos','atendimento_tecnicos','pendencias'] loop
    execute format('create policy %I_uso on %I for all to authenticated
                    using (esta_logado()) with check (esta_logado())', t, t);
  end loop;
end $$;

create policy perfis_ler on perfis for select to authenticated using (esta_logado());
-- O log é só leitura pela aplicação: nem a conta do time apaga trilha.
create policy log_ler    on log_alteracoes for select to authenticated using (esta_logado());


-- ═══ 7. VISÕES DE ANÁLISE ══════════════════════════════════════════

create view vw_atendimentos with (security_invoker = true) as
select a.id, a.protocolo, a.data, a.inicio_em, a.fim_em,
       a.tempo_atividade_min, a.parou_maquina, a.parada_em, a.retomada_em,
       a.tempo_parada_min, a.tempo_resposta_min, a.sistema_parada,
       t.nome as tipo, t.cor as tipo_cor, t.emergencia,
       ar.id as area_id, ar.nome as area,
       l.nome as linha, e.id as equipamento_id, e.nome as equipamento,
       e.tag, e.criticidade,
       m.categoria as categoria_falha, m.nome as modo_falha,
       c.nome as causa, ac.nome as acao, a.componente,
       a.sintoma, a.descricao, a.os, a.status,
       a.reincidencia_de, a.reincidencia_de is not null as reincidente,
       tec.nome as apontado_por,
       (select string_agg(x.nome, ', ' order by x.nome)
          from atendimento_tecnicos at join tecnicos x on x.id = at.tecnico_id
         where at.atendimento_id = a.id) as tecnicos,
       (select count(*) from atendimento_tecnicos at where at.atendimento_id = a.id) as qtd_tecnicos
from atendimentos a
join tipos_atividade t on t.id = a.tipo_id
join areas ar on ar.id = a.area_id
join tecnicos tec on tec.id = a.apontado_por
left join linhas l            on l.id  = a.linha_id
left join equipamentos e      on e.id  = a.equipamento_id
left join modos_falha m       on m.id  = a.modo_id
left join causas_falha c      on c.id  = a.causa_id
left join acoes_manutencao ac on ac.id = a.acao_id;

-- MTTR aqui é tempo de PARADA nas emergências, não tempo de técnico.
-- É o número que a produção enxerga.
create view vw_equipamentos_kpi with (security_invoker = true) as
with base as (
  select e.id, e.nome as equipamento, ar.nome as area, e.criticidade,
         v.data, v.emergencia, v.tempo_parada_min, v.tempo_atividade_min,
         v.tempo_resposta_min, v.reincidente
  from equipamentos e
  join areas ar on ar.id = e.area_id
  join vw_atendimentos v on v.equipamento_id = e.id
), falhas as (
  select id, count(*) filter (where emergencia) as n,
         min(data) filter (where emergencia) as primeira,
         max(data) filter (where emergencia) as ultima
  from base group by id
)
select b.id, b.equipamento, b.area, b.criticidade,
       count(*)                                                      as atendimentos,
       count(*) filter (where b.emergencia)                          as falhas,
       count(*) filter (where b.reincidente)                         as reincidencias,
       round(sum(b.tempo_parada_min)/60.0, 1)                        as horas_parada,
       round(avg(b.tempo_parada_min)   filter (where b.emergencia))  as mttr_min,
       round(avg(b.tempo_resposta_min) filter (where b.emergencia))  as resposta_media_min,
       round(sum(b.tempo_atividade_min)/60.0, 1)                     as horas_atividade,
       case when f.n > 1 then round((f.ultima - f.primeira)::numeric / (f.n - 1), 1) end as mtbf_dias,
       max(b.data) as ultimo_atendimento
from base b join falhas f on f.id = b.id
group by b.id, b.equipamento, b.area, b.criticidade, f.n, f.primeira, f.ultima;

create view vw_pareto_falhas with (security_invoker = true) as
select categoria_falha, modo_falha,
       count(*)                             as ocorrencias,
       round(sum(tempo_parada_min)/60.0, 1) as horas_parada,
       round(avg(tempo_parada_min))         as mttr_min
from vw_atendimentos where modo_falha is not null
group by 1,2 order by horas_parada desc nulls last;

create view vw_pendencias_abertas with (security_invoker = true) as
select p.id, p.descricao, p.prazo, v.protocolo, v.data as data_atendimento,
       v.area, v.linha, v.equipamento, r.nome as responsavel,
       (current_date - v.data) as dias_em_aberto,
       case when p.prazo is null            then 'sem prazo'
            when p.prazo < current_date     then 'atrasada'
            when p.prazo <= current_date + 3 then 'vence em breve'
            else 'no prazo' end as situacao
from pendencias p
join vw_atendimentos v on v.id = p.atendimento_id
left join tecnicos r on r.id = p.responsavel_id
where p.status = 'aberta'
order by p.prazo nulls last, v.data;


-- ═══ 8. APOIO À INTERFACE ══════════════════════════════════════════
-- Chamadas por supabase.rpc() quando o técnico escolhe o equipamento.

create or replace function historico_equipamento(p_equip int, p_dias int default 180)
returns table (id uuid, protocolo text, data date, modo text, sintoma text,
               tempo_parada_min int, tecnicos text)
language sql stable security invoker as $$
  select v.id, v.protocolo, v.data, v.modo_falha, v.sintoma, v.tempo_parada_min, v.tecnicos
  from vw_atendimentos v
  where v.equipamento_id = p_equip and v.data >= current_date - p_dias
  order by v.data desc, v.inicio_em desc
$$;

-- Mesmo equipamento, mesmo modo, últimos 30 dias: a tela sugere o
-- vínculo em vez de depender da boa memória de quem aponta.
create or replace function possivel_reincidencia(p_equip int, p_modo smallint)
returns table (id uuid, protocolo text, data date, sintoma text, dias int)
language sql stable security invoker as $$
  select v.id, v.protocolo, v.data, v.sintoma, (current_date - v.data)::int
  from vw_atendimentos v
  join atendimentos a on a.id = v.id
  where v.equipamento_id = p_equip and a.modo_id = p_modo
    and v.data >= current_date - 30
  order by v.data desc limit 1
$$;
