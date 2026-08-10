import Link from 'next/link';
import { notFound } from 'next/navigation';
import { clienteServidor } from '@/lib/supabase/servidor';
import LinhaTempo from '@/componentes/LinhaTempo';
import { dataLonga, dataCurta, duracao, horaLocal } from '@/lib/tempo';
import { STATUS_OS, SISTEMA_PARADA, type Atendimento } from '@/lib/tipos';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await clienteServidor();
  const { data } = await supabase
    .from('vw_atendimentos').select('protocolo').eq('id', id).single();
  return { title: `${data?.protocolo ?? 'Atendimento'} · GATA` };
}

function Campo({ rotulo, valor }: { rotulo: string; valor?: string | null }) {
  return (
    <div>
      <span className="lbl" style={{ display: 'block', marginBottom: 3 }}>{rotulo}</span>
      <span style={{ fontSize: 13.5 }}>{valor || '—'}</span>
    </div>
  );
}

export default async function Detalhe({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await clienteServidor();

  const { data: bruto } = await supabase
    .from('vw_atendimentos').select('*').eq('id', id).single();
  if (!bruto) notFound();
  const a = bruto as Atendimento & { origem?: string; parada_incerta?: boolean };

  const [{ data: pendencias }, { data: trilha }, { data: anterior }, { data: historico }] =
    await Promise.all([
      supabase.from('pendencias')
        .select('id, descricao, prazo, status, resolucao, tecnicos:responsavel_id(nome)')
        .eq('atendimento_id', id),
      supabase.from('log_alteracoes')
        .select('operacao, campos, em').eq('tabela', 'atendimentos').eq('registro', id)
        .order('em', { ascending: true }),
      a.reincidencia_de
        ? supabase.from('vw_atendimentos')
            .select('id, protocolo, data, sintoma').eq('id', a.reincidencia_de).single()
        : Promise.resolve({ data: null }),
      a.equipamento_id
        ? supabase.from('vw_atendimentos')
            .select('id, protocolo, data, sintoma, tempo_parada_min, emergencia')
            .eq('equipamento_id', a.equipamento_id).neq('id', id)
            .order('data', { ascending: false }).limit(6)
        : Promise.resolve({ data: [] }),
    ]);

  const marcas = {
    inicio: horaLocal(a.inicio_em),
    fim: a.fim_em ? horaLocal(a.fim_em) : null,
    parou: a.parou_maquina,
    parada: a.parada_em ? horaLocal(a.parada_em) : null,
    retomada: a.retomada_em ? horaLocal(a.retomada_em) : null,
    qtdTecnicos: a.qtd_tecnicos,
  };

  const doHistorico = a.origem === 'historico';

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                    gap: 14, flexWrap: 'wrap', marginBottom: 16 }}>
        <div>
          <h1 style={{ font: "600 19px 'Archivo', sans-serif", margin: 0 }}>
            {a.protocolo}
            {a.reincidente && <> <span className="selo al">reincidência</span></>}
          </h1>
          <p style={{ fontSize: 12.5, color: 'var(--tinta2)', margin: '3px 0 0' }}>
            {dataLonga(a.data)} · {a.area}
            {a.linha ? ` · ${a.linha}` : ''}
            {a.equipamento ? ` · ${a.equipamento}` : ''}
          </p>
        </div>
        <Link className="btn" href="/registros">Voltar</Link>
      </div>

      {doHistorico && (
        <div className="aviso-nota">
          <b>Registro migrado da planilha.</b> A planilha antiga tinha uma coluna de duração
          só, sem separar tempo de técnico de tempo de máquina parada. Por isso este
          atendimento não tem horário de parada nem tempo de resposta.
          {a.parada_incerta && ' O campo de indisponibilidade também estava em branco na origem.'}
        </div>
      )}

      {/* ── o que aconteceu ── */}
      <div className="cartao">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <span className="etiqueta" style={{ background: a.tipo_cor }}>{a.tipo}</span>
          <span className={a.parou_maquina ? 'selo al' : 'selo vd'}>
            {a.parou_maquina ? 'parou a máquina' : 'sem parada'}
          </span>
          <span className="selo">{STATUS_OS[a.status]}</span>
          {a.os && <span className="selo">OS {a.os}</span>}
        </div>

        <h2>Sintoma relatado</h2>
        <p style={{ fontSize: 15, lineHeight: 1.5, margin: '6px 0 0' }}>{a.sintoma}</p>

        <h2 style={{ marginTop: 20 }}>O que foi feito</h2>
        {a.descricao ? (
          <p style={{ fontSize: 14, lineHeight: 1.6, margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>
            {a.descricao}
          </p>
        ) : (
          <p className="cap" style={{ margin: '6px 0 0' }}>
            Nada registrado neste campo.
            {doHistorico && ' Na planilha, boa parte dos registros trazia só o relato do problema.'}
          </p>
        )}
      </div>

      {/* ── tempos ── */}
      <div className="cartao">
        <h2>Tempos</h2>
        <p className="cap">
          {a.parou_maquina && a.parada_em
            ? 'Tempo de técnico e tempo de produção no mesmo eixo.'
            : 'Duração da atividade do técnico.'}
        </p>
        <div className="tl"><LinhaTempo m={marcas} /></div>

        {a.parou_maquina && (
          <div className="detalhe-grade" style={{ marginTop: 16 }}>
            <Campo rotulo="Parada lançada em" valor={SISTEMA_PARADA[a.sistema_parada]} />
            <Campo rotulo="Máquina parou às"
                   valor={a.parada_em ? horaLocal(a.parada_em) : 'não informado'} />
            <Campo rotulo="Voltou a produzir"
                   valor={a.retomada_em ? horaLocal(a.retomada_em) : 'não informado'} />
          </div>
        )}
      </div>

      {/* ── diagnóstico ── */}
      <div className="cartao">
        <h2>Diagnóstico</h2>
        <p className="cap">O que vira histórico e alimenta o Pareto de falhas</p>
        <div className="detalhe-grade">
          <Campo rotulo="Modo de falha"
                 valor={a.modo_falha ? `${a.categoria_falha} · ${a.modo_falha}` : null} />
          <Campo rotulo="Causa" valor={a.causa} />
          <Campo rotulo="Ação executada" valor={a.acao} />
          <Campo rotulo="Componente atuado" valor={a.componente} />
        </div>

        {anterior && (
          <div className="aviso-nota" style={{ marginTop: 14 }}>
            <b>Reincidência.</b> Mesmo modo de falha neste equipamento em{' '}
            {dataLonga(anterior.data)}:{' '}
            <Link href={`/registros/${anterior.id}`} style={{ color: 'inherit', fontWeight: 600 }}>
              {anterior.protocolo}
            </Link>{' '}
            — {anterior.sintoma}
          </div>
        )}
      </div>

      {/* ── quem e onde ── */}
      <div className="cartao">
        <h2>Registro</h2>
        <div className="detalhe-grade">
          <Campo rotulo="Técnicos" valor={a.tecnicos} />
          <Campo rotulo="Apontado por" valor={a.apontado_por} />
          <Campo rotulo="Área" valor={a.area} />
          <Campo rotulo="Linha" valor={a.linha} />
          <Campo rotulo="Equipamento"
                 valor={a.equipamento ? `${a.equipamento}${a.tag ? ` (${a.tag})` : ''}` : null} />
          <Campo rotulo="Horário"
                 valor={`${horaLocal(a.inicio_em)} – ${a.fim_em ? horaLocal(a.fim_em) : 'em curso'}`} />
          <Campo rotulo="Duração" valor={duracao(a.tempo_atividade_min)} />
        </div>
      </div>

      {/* ── pendências ── */}
      {!!(pendencias ?? []).length && (
        <div className="cartao">
          <h2>Pendências</h2>
          <p className="cap">O que ficou em aberto a partir deste atendimento</p>
          {(pendencias ?? []).map((p) => (
            <div key={p.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--borda2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between',
                            gap: 12, flexWrap: 'wrap' }}>
                <b style={{ fontWeight: 600 }}>{p.descricao}</b>
                <span className={p.status === 'aberta' ? 'selo am' : 'selo vd'}>{p.status}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--tinta2)', marginTop: 3 }}>
                {(p.tecnicos as { nome?: string } | null)?.nome ?? 'sem responsável'}
                {p.prazo ? ` · prazo ${dataCurta(p.prazo)}` : ''}
                {p.resolucao ? ` · resolvida: ${p.resolucao}` : ''}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── histórico do equipamento ── */}
      {!!(historico ?? []).length && (
        <div className="cartao">
          <h2>Outros atendimentos neste equipamento</h2>
          <p className="cap">Os 6 mais recentes, fora este</p>
          <div className="tabela-caixa" style={{ marginBottom: 0 }}>
            <table>
              <thead>
                <tr><th>Protocolo</th><th>Data</th><th>Parada</th><th>Sintoma</th></tr>
              </thead>
              <tbody>
                {(historico ?? []).map((h) => (
                  <tr key={h.id}>
                    <td className="mono">
                      <Link href={`/registros/${h.id}`} style={{ color: 'var(--blueprint)' }}>
                        {h.protocolo}
                      </Link>
                      {h.emergencia && <> <span className="selo al">emerg.</span></>}
                    </td>
                    <td className="mono">{dataCurta(h.data)}</td>
                    <td className="mono">{duracao(h.tempo_parada_min)}</td>
                    <td style={{ maxWidth: 380 }}>{h.sintoma}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── auditoria ── */}
      <div className="cartao">
        <h2>Trilha de auditoria</h2>
        <p className="cap">Quem mexeu no registro e no quê, desde a criação</p>
        {(trilha ?? []).length ? (
          <div className="trilha" style={{ borderTop: 0, paddingTop: 0 }}>
            {(trilha ?? []).map((t, i) => {
              const campos = t.operacao === 'UPDATE' && t.campos
                ? Object.keys(t.campos as Record<string, unknown>).join(', ')
                : null;
              return (
                <div key={i} style={{ padding: '5px 0' }}>
                  {new Date(t.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                  {' · '}
                  {t.operacao === 'INSERT' ? 'registro criado'
                    : t.operacao === 'UPDATE' ? `alterado: ${campos}`
                    : 'apagado'}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="cap" style={{ margin: 0 }}>
            Sem trilha registrada — o gatilho de auditoria fica desligado durante a
            importação em massa do histórico.
          </p>
        )}
      </div>
    </>
  );
}
