-- ═══════════════════════════════════════════════════════════════════
--  06 · REIMPORTAR O HISTÓRICO (correção de mapeamento de colunas)
--
--  POR QUE REFAZER
--  A planilha mudou de estrutura em maio de 2025 sem que o cabeçalho
--  acompanhasse:
--
--    fev–abr/2025   I = sintoma · J = STATUS DA OS · K = o que foi feito
--    mai/2025 →     I = sintoma · J = o que foi feito
--                   K = houve indisponibilidade · L = pendência
--
--  A primeira importação leu tudo pelo layout novo. Resultado: 437
--  registros ficaram com "FECHADA" ou "SOLICITADO" no campo de relato,
--  e o texto real do serviço se perdeu. As pendências também não
--  vieram, porque a coluna guarda "Sim. <texto>" ou "Não".
--
--  Este script apaga só o histórico e recarrega do CSV corrigido.
--  Nada que o time apontou pelo site é tocado — esses registros têm
--  origem = 'sistema'.
--
--  Rode um bloco de cada vez, em aba limpa do SQL Editor.
-- ═══════════════════════════════════════════════════════════════════


-- ═══ BLOCO 1 · limpar o histórico anterior ════════════════════════
-- As pendências saem junto, por cascata da chave estrangeira.

delete from atendimentos where origem = 'historico';

select count(*) as sobraram_do_sistema from atendimentos;
-- Deve sobrar apenas o que foi apontado pelo site.


-- ═══ BLOCO 2 · recriar a tabela de pouso ══════════════════════════
-- Agora com status_os, que a versão anterior não tinha.

drop table if exists stage_atendimentos;

create table stage_atendimentos (
  data          date,
  hora          time,
  duracao_min   int,
  tipo          text,
  area          text,
  linha         text,
  equip         text,
  tecnico       text,
  parou_maquina text,   -- 'sim', 'nao' ou vazio
  sintoma       text,
  descricao     text,   -- o que foi feito
  pendencia     text,
  os            text,
  status_os     text    -- só o período antigo traz este campo
);

alter table stage_atendimentos enable row level security;
create policy stage_uso on stage_atendimentos for all to authenticated
  using (true) with check (true);


-- ═══ IMPORTAR O CSV ═══════════════════════════════════════════════
-- Table Editor → stage_atendimentos → Insert → Import data from CSV
-- Arquivo: historico_TA.csv (o novo) · separador: ponto e vírgula
--
-- Confira antes de seguir:
--   select count(*) from stage_atendimentos;   -- deve dar 4397


-- ═══ BLOCO 3 · desligar o gatilho adiado ══════════════════════════
-- Com 4.397 inserções, o constraint trigger acumula eventos pendentes
-- e trava a transação. Sai agora e volta no bloco 6.

drop trigger if exists trg_exige_tecnico on atendimentos;


-- ═══ BLOCO 4 · importar ═══════════════════════════════════════════

with conta as (
  select p.id from perfis p join auth.users u on u.id = p.id
   where p.papel = 'admin' order by p.criado_em limit 1
),
preparado as (
  select
    (s.data + s.hora) at time zone 'America/Sao_Paulo' as inicio_em,
    case when s.duracao_min is not null
         then ((s.data + s.hora) at time zone 'America/Sao_Paulo')
              + make_interval(mins => s.duracao_min) end as fim_em,
    coalesce(s.parou_maquina, '') = 'sim'               as parou,
    coalesce(s.parou_maquina, '') not in ('sim','nao')  as incerta,
    t.id  as tipo_id,
    ar.id as area_id,
    l.id  as linha_id,
    e.id  as equipamento_id,
    coalesce(nullif(trim(s.sintoma), ''), 'Não informado na planilha') as sintoma,
    nullif(trim(s.descricao), '') as descricao,
    nullif(trim(s.os), '')        as os,
    nullif(trim(s.pendencia), '') as pendencia,
    -- status vindo da planilha quando existe; senão, deduzido da OS
    coalesce(nullif(trim(s.status_os), ''),
             case when nullif(trim(s.os), '') is not null then 'fechada' else 'sem_os' end)
      as status_txt,
    coalesce(tec.id, (select id from tecnicos where nome = 'Não informado')) as tecnico_id,
    (select id from conta) as conta_id
  from stage_atendimentos s
  join tipos_atividade t on t.nome = s.tipo
  join areas ar          on ar.nome = s.area
  left join linhas l       on l.area_id = ar.id and upper(l.nome) = upper(trim(s.linha))
  left join equipamentos e on e.area_id = ar.id and upper(e.nome) = upper(trim(s.equip))
  left join tecnicos tec   on tec.nome = trim(s.tecnico)
  where s.data is not null and s.hora is not null
)
insert into atendimentos (
  inicio_em, fim_em, parou_maquina, parada_em, retomada_em, sistema_parada,
  tipo_id, area_id, linha_id, equipamento_id, sintoma, descricao, os, status,
  apontado_por, conta_id, origem, parada_incerta
)
select
  p.inicio_em, p.fim_em, p.parou,
  null, null,                    -- a planilha nunca teve horário de parada
  case when p.parou then 'pendente' else 'nenhum' end::sistema_parada,
  p.tipo_id, p.area_id, p.linha_id, p.equipamento_id,
  p.sintoma, p.descricao,
  -- status só pode existir com OS: é o que a restrição do banco exige
  case when p.os is not null then p.os end,
  case when p.os is null then 'sem_os' else p.status_txt end::status_os,
  p.tecnico_id, p.conta_id, 'historico'::origem_registro, p.incerta
from preparado p;


-- ═══ BLOCO 5 · vincular técnicos e pendências ═════════════════════

insert into atendimento_tecnicos (atendimento_id, tecnico_id)
select id, apontado_por from atendimentos
on conflict do nothing;

-- Pendências: agora só as que têm texto de verdade. O "Sim." da
-- frente já foi removido na exportação, e os "Não" viraram nada.
insert into pendencias (atendimento_id, descricao, responsavel_id, status)
select a.id, trim(s.pendencia), a.apontado_por, 'aberta'::status_pendencia
  from stage_atendimentos s
  join areas ar on ar.nome = s.area
  join atendimentos a
    on a.origem = 'historico'
   and a.area_id = ar.id
   and a.inicio_em = (s.data + s.hora) at time zone 'America/Sao_Paulo'
   and a.sintoma = coalesce(nullif(trim(s.sintoma), ''), 'Não informado na planilha')
 where coalesce(trim(s.pendencia), '') <> '';


-- ═══ BLOCO 6 · recolocar o gatilho ════════════════════════════════
-- Sem ele, apontamento novo pelo site não registra o técnico.

create constraint trigger trg_exige_tecnico
  after insert on atendimentos deferrable initially deferred
  for each row execute function fn_exige_tecnico();


-- ═══ BLOCO 7 · conferência ════════════════════════════════════════

select origem,
       count(*)                                        as registros,
       count(*) filter (where descricao is not null)   as com_relato,
       round(100.0 * count(*) filter (where descricao is not null)
                   / nullif(count(*),0))               as pct_relato,
       count(*) filter (where parou_maquina)           as com_parada,
       count(*) filter (where parada_incerta)          as incertos,
       round(sum(tempo_atividade_min)/60.0)            as horas,
       min(data) as de, max(data) as ate
  from atendimentos group by origem;

-- Esperado no histórico: 4.397 registros, ~91% com relato,
-- 896 com parada, 1.197 incertos.

select count(*) as pendencias_abertas from pendencias where status = 'aberta';
-- Esperado: 304

-- Nenhuma descrição pode ter sobrado como valor de status:
select count(*) as relatos_que_sao_status
  from atendimentos
 where upper(descricao) in ('FECHADA','SOLICITADO','EM ANDAMENTO','ABERTA','AGUARDANDO PCM');
-- Esperado: 0


-- ═══ BLOCO 8 · limpeza ════════════════════════════════════════════
-- Só depois de conferir tudo acima:
-- drop table stage_atendimentos;
