import { clienteServidor } from '@/lib/supabase/servidor';
import { dataCurta, duracao } from '@/lib/tempo';
import type { EquipamentoKPI } from '@/lib/tipos';

export const metadata = { title: 'Equipamentos · GATA' };
export const dynamic = 'force-dynamic';

const CRIT: Record<number, [string, string]> = {
  1: ['selo al', '1 crítico'],
  2: ['selo am', '2 médio'],
  3: ['selo', '3 baixo'],
};

export default async function Equipamentos({
  searchParams,
}: {
  searchParams: Promise<{ area?: string }>;
}) {
  const { area } = await searchParams;
  const supabase = await clienteServidor();

  const [{ data: kpi }, { data: areas }, { data: pareto }] = await Promise.all([
    supabase.from('vw_equipamentos_kpi').select('*').order('horas_parada', { ascending: false, nullsFirst: false }),
    supabase.from('areas').select('id, nome').eq('ativo', true).order('ordem'),
    supabase.from('vw_pareto_falhas').select('*').limit(8),
  ]);

  const nomeArea = area ? (areas ?? []).find((a) => String(a.id) === area)?.nome : null;
  const lista = ((kpi ?? []) as EquipamentoKPI[]).filter((e) => !nomeArea || e.area === nomeArea);
  const maxPareto = Math.max(1, ...(pareto ?? []).map((p) => Number(p.horas_parada) || 0));

  return (
    <>
      <div className="aviso-info">
        <b>MTTR</b> aqui é a média do tempo de <i>máquina parada</i> nas emergências, não do
        tempo de técnico. <b>MTBF</b> é o intervalo médio entre falhas. Nenhum dos dois é
        calculável na planilha atual, porque lá existe uma coluna de duração só.
      </div>

      {!!(pareto ?? []).length && (
        <div className="cartao">
          <h2>Pareto de falhas</h2>
          <p className="cap">Horas de máquina parada por modo de falha — onde atacar primeiro</p>
          <div style={{ display: 'grid', gap: 7 }}>
            {(pareto ?? []).map((p) => (
              <div key={`${p.categoria_falha}-${p.modo_falha}`}
                   style={{ display: 'grid', gridTemplateColumns: '230px 1fr 78px', gap: 11,
                            alignItems: 'center', fontSize: 12.5 }}>
                <div>
                  <b style={{ fontWeight: 600 }}>{p.modo_falha}</b>
                  <div style={{ color: 'var(--tinta2)', fontSize: 11 }}>
                    {p.categoria_falha} · {p.ocorrencias}×
                  </div>
                </div>
                <div style={{ background: '#F0F3F6', height: 15, borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{
                    width: `${Math.max(2, ((Number(p.horas_parada) || 0) / maxPareto) * 100)}%`,
                    height: '100%', background: '#C4362A',
                  }} />
                </div>
                <div className="mono" style={{ textAlign: 'right' }}>
                  {p.horas_parada != null ? `${p.horas_parada} h` : '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <form className="cartao" method="get">
        <div className="grade">
          <div className="campo">
            <label className="lbl" htmlFor="area">Filtrar por área</label>
            <select id="area" name="area" defaultValue={area ?? ''}>
              <option value="">Todas as áreas</option>
              {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
          <div className="campo" style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button className="btn pri" type="submit">Aplicar</button>
          </div>
        </div>
      </form>

      <div className="tabela-caixa">
        <table>
          <thead>
            <tr>
              <th>Equipamento</th><th>Área</th><th>Crit.</th><th>Atend.</th><th>Falhas</th>
              <th>Reinc.</th><th>Horas paradas</th><th>MTTR</th><th>Resposta média</th>
              <th>MTBF</th><th>Último</th>
            </tr>
          </thead>
          <tbody>
            {!lista.length && (
              <tr>
                <td colSpan={11} className="vazio">
                  <b>Nenhum equipamento com histórico ainda</b>
                  Os indicadores aparecem conforme os atendimentos são registrados.
                </td>
              </tr>
            )}
            {lista.map((e) => (
              <tr key={e.id}>
                <td><b style={{ fontWeight: 600 }}>{e.equipamento}</b></td>
                <td>{e.area}</td>
                <td><span className={CRIT[e.criticidade][0]}>{CRIT[e.criticidade][1]}</span></td>
                <td className="mono">{e.atendimentos}</td>
                <td className="mono">{e.falhas}</td>
                <td className="mono">
                  {e.reincidencias ? <span className="parou">{e.reincidencias}</span> : '0'}
                </td>
                <td className="mono">{e.horas_parada != null ? `${e.horas_parada} h` : '—'}</td>
                <td className="mono">{duracao(e.mttr_min)}</td>
                <td className="mono">{duracao(e.resposta_media_min)}</td>
                <td className="mono">{e.mtbf_dias != null ? `${e.mtbf_dias} d` : '—'}</td>
                <td className="mono">{dataCurta(e.ultimo_atendimento)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
