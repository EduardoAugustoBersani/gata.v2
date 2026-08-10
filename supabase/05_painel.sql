-- ═══════════════════════════════════════════════════════════════════
--  05 · FUNÇÕES DO PAINEL
--  Rodar depois de 04_historico.sql.
--
--  Por que agregar no banco e não no navegador: a API do Supabase
--  devolve no máximo 1.000 linhas por consulta, e a base já tem
--  4.397 atendimentos. Puxar tudo para somar no cliente daria número
--  errado sem avisar — o corte é silencioso. Aqui cada função volta
--  algumas dezenas de linhas já somadas.
--
--  Todas são STABLE e SECURITY INVOKER: respeitam o RLS de quem
--  consulta e podem ser chamadas por supabase.rpc().
-- ═══════════════════════════════════════════════════════════════════


-- ── Horas por mês, separadas por tipo de atividade ────────────────
-- O gráfico que conta a história do time: quanto do tempo é
-- emergencial e como isso anda mês a mês.
create or replace function painel_horas_por_mes(
  p_de date default null,
  p_ate date default null,
  p_area smallint default null
)
returns table (
  mes date,
  tipo text,
  cor text,
  emergencia boolean,
  horas numeric,
  atendimentos bigint
)
language sql stable security invoker as $$
  select date_trunc('month', v.data)::date,
         v.tipo, v.tipo_cor, v.emergencia,
         round(sum(v.tempo_atividade_min) / 60.0, 1),
         count(*)
    from vw_atendimentos v
   where (p_de   is null or v.data >= p_de)
     and (p_ate  is null or v.data <= p_ate)
     and (p_area is null or v.area_id = p_area)
     and v.tempo_atividade_min is not null
   group by 1, 2, 3, 4
   order by 1, 2
$$;


-- ── Pareto de equipamentos ────────────────────────────────────────
-- Responde "onde eu ataco primeiro". Devolve também o acumulado,
-- que é o que transforma um ranking em Pareto de verdade.
create or replace function painel_pareto_equipamentos(
  p_de date default null,
  p_ate date default null,
  p_area smallint default null,
  p_limite int default 12
)
returns table (
  equipamento text,
  area text,
  horas numeric,
  atendimentos bigint,
  emergenciais bigint,
  pct numeric,
  pct_acumulado numeric
)
language sql stable security invoker as $$
  with base as (
    select v.equipamento, v.area,
           sum(v.tempo_atividade_min) as min_total,
           count(*) as n,
           count(*) filter (where v.emergencia) as n_emerg
      from vw_atendimentos v
     where (p_de   is null or v.data >= p_de)
       and (p_ate  is null or v.data <= p_ate)
       and (p_area is null or v.area_id = p_area)
       and v.tempo_atividade_min is not null
       and v.equipamento is not null
     group by 1, 2
  ), com_total as (
    select *, sum(min_total) over () as geral,
           sum(min_total) over (order by min_total desc
                                rows between unbounded preceding and current row) as acum
      from base
  )
  select equipamento, area,
         round(min_total / 60.0, 1),
         n, n_emerg,
         round(100.0 * min_total / nullif(geral, 0), 1),
         round(100.0 * acum      / nullif(geral, 0), 1)
    from com_total
   order by min_total desc
   limit p_limite
$$;


-- ── Pareto por área ───────────────────────────────────────────────
-- No histórico vindo da planilha, a coluna "equipamento" mistura
-- equipamento com nome de linha e tem 638 grafias distintas — o
-- Pareto por equipamento sai diluído. Por área o dado é limpo desde
-- o primeiro dia, então este é o gráfico que decide onde atacar
-- enquanto o cadastro não é revisado.
create or replace function painel_pareto_areas(
  p_de date default null,
  p_ate date default null
)
returns table (
  area text,
  horas numeric,
  atendimentos bigint,
  emergenciais bigint,
  com_parada bigint,
  pct numeric,
  pct_acumulado numeric
)
language sql stable security invoker as $$
  with base as (
    select v.area,
           sum(v.tempo_atividade_min) as min_total,
           count(*) as n,
           count(*) filter (where v.emergencia)    as n_emerg,
           count(*) filter (where v.parou_maquina) as n_parada
      from vw_atendimentos v
     where (p_de  is null or v.data >= p_de)
       and (p_ate is null or v.data <= p_ate)
       and v.tempo_atividade_min is not null
     group by 1
  ), com_total as (
    select *, sum(min_total) over () as geral,
           sum(min_total) over (order by min_total desc
                                rows between unbounded preceding and current row) as acum
      from base
  )
  select area, round(min_total / 60.0, 1), n, n_emerg, n_parada,
         round(100.0 * min_total / nullif(geral, 0), 1),
         round(100.0 * acum      / nullif(geral, 0), 1)
    from com_total
   order by min_total desc
$$;


-- ── Fragmentação do cadastro ──────────────────────────────────────
-- Mede quanto o Pareto por equipamento está diluído. Enquanto a
-- concentração for baixa, o gráfico avisa em vez de fingir precisão.
create or replace function painel_fragmentacao(
  p_de date default null,
  p_ate date default null,
  p_area smallint default null
)
returns table (
  distintos bigint,
  uma_vez bigint,
  pct_top12 numeric
)
language sql stable security invoker as $$
  with base as (
    select v.equipamento, sum(v.tempo_atividade_min) as m, count(*) as n
      from vw_atendimentos v
     where (p_de   is null or v.data >= p_de)
       and (p_ate  is null or v.data <= p_ate)
       and (p_area is null or v.area_id = p_area)
       and v.tempo_atividade_min is not null
       and v.equipamento is not null
     group by 1
  )
  select count(*),
         count(*) filter (where n = 1),
         round(100.0 * (select sum(m) from (select m from base order by m desc limit 12) t)
                     / nullif((select sum(m) from base), 0), 1)
    from base
$$;


-- ── Matriz de turno: hora do dia × dia da semana ──────────────────
-- Mostra quando os chamados chegam. Serve para discutir escala e
-- sobreaviso com dado em vez de percepção.
create or replace function painel_matriz_turno(
  p_de date default null,
  p_ate date default null,
  p_area smallint default null
)
returns table (
  dia_semana int,
  hora int,
  atendimentos bigint,
  emergenciais bigint
)
language sql stable security invoker as $$
  select extract(dow  from v.data)::int,
         -- inicio_em é timestamptz: converter para o fuso da fábrica,
         -- senão o turno da noite aparece na hora errada.
         extract(hour from v.inicio_em at time zone 'America/Sao_Paulo')::int,
         count(*),
         count(*) filter (where v.emergencia)
    from vw_atendimentos v
   where (p_de   is null or v.data >= p_de)
     and (p_ate  is null or v.data <= p_ate)
     and (p_area is null or v.area_id = p_area)
   group by 1, 2
$$;


-- ── Horas por técnico, separadas por tipo ─────────────────────────
create or replace function painel_horas_por_tecnico(
  p_de date default null,
  p_ate date default null,
  p_area smallint default null
)
returns table (
  tecnico text,
  tipo text,
  cor text,
  horas numeric,
  atendimentos bigint
)
language sql stable security invoker as $$
  -- Pela tabela de ligação: um atendimento com dois técnicos conta
  -- para os dois. É homem-hora, não hora de calendário.
  select tec.nome, v.tipo, v.tipo_cor,
         round(sum(v.tempo_atividade_min) / 60.0, 1),
         count(*)
    from vw_atendimentos v
    join atendimento_tecnicos at on at.atendimento_id = v.id
    join tecnicos tec            on tec.id = at.tecnico_id
   where (p_de   is null or v.data >= p_de)
     and (p_ate  is null or v.data <= p_ate)
     and (p_area is null or v.area_id = p_area)
     and v.tempo_atividade_min is not null
   group by 1, 2, 3
   order by 1, 2
$$;


-- ── Números do cabeçalho ──────────────────────────────────────────
create or replace function painel_resumo(
  p_de date default null,
  p_ate date default null,
  p_area smallint default null
)
returns table (
  atendimentos bigint,
  horas numeric,
  horas_emergencial numeric,
  pct_emergencial numeric,
  com_parada bigint,
  equipamentos bigint,
  dias_com_registro bigint,
  primeiro date,
  ultimo date
)
language sql stable security invoker as $$
  select count(*),
         round(sum(v.tempo_atividade_min) / 60.0, 1),
         round(sum(v.tempo_atividade_min) filter (where v.emergencia) / 60.0, 1),
         round(100.0 * sum(v.tempo_atividade_min) filter (where v.emergencia)
                     / nullif(sum(v.tempo_atividade_min), 0), 1),
         count(*) filter (where v.parou_maquina),
         count(distinct v.equipamento_id),
         count(distinct v.data),
         min(v.data), max(v.data)
    from vw_atendimentos v
   where (p_de   is null or v.data >= p_de)
     and (p_ate  is null or v.data <= p_ate)
     and (p_area is null or v.area_id = p_area)
$$;


-- ── Conferência ───────────────────────────────────────────────────
select 'horas por mes'  as funcao, count(*) as linhas from painel_horas_por_mes()
union all select 'pareto equip',  count(*) from painel_pareto_equipamentos()
union all select 'pareto areas',  count(*) from painel_pareto_areas()
union all select 'fragmentacao',  count(*) from painel_fragmentacao()
union all select 'matriz turno',  count(*) from painel_matriz_turno()
union all select 'por tecnico',   count(*) from painel_horas_por_tecnico()
union all select 'resumo',        count(*) from painel_resumo();
