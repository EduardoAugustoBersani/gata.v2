import Link from 'next/link';
import { clienteServidor } from '@/lib/supabase/servidor';
import { dataCurta, duracao, horaLocal, horas } from '@/lib/tempo';
import { STATUS_OS, type Atendimento } from '@/lib/tipos';

export const metadata = { title: 'Apontamentos · GATA' };
export const dynamic = 'force-dynamic';

type Busca = { de?: string; ate?: string; area?: string; tecnico?: string; parou?: string; q?: string };

export default async function Registros({ searchParams }: { searchParams: Promise<Busca> }) {
  const f = await searchParams;
  const supabase = await clienteServidor();

  let consulta = supabase
    .from('vw_atendimentos')
    .select('*')
    .order('data', { ascending: false })
    .order('inicio_em', { ascending: false })
    .limit(300);

  if (f.de) consulta = consulta.gte('data', f.de);
  if (f.ate) consulta = consulta.lte('data', f.ate);
  if (f.area) consulta = consulta.eq('area_id', Number(f.area));
  if (f.parou === 's') consulta = consulta.eq('parou_maquina', true);
  if (f.parou === 'n') consulta = consulta.eq('parou_maquina', false);
  if (f.q) consulta = consulta.or(`sintoma.ilike.%${f.q}%,equipamento.ilike.%${f.q}%,os.ilike.%${f.q}%`);
  if (f.tecnico) consulta = consulta.ilike('tecnicos', `%${f.tecnico}%`);

  const [{ data: registros }, { data: areas }, { data: tecnicos }] = await Promise.all([
    consulta,
    supabase.from('areas').select('id, nome').eq('ativo', true).order('ordem'),
    supabase.from('tecnicos').select('id, nome').eq('ativo', true).order('nome'),
  ]);

  const lista = (registros ?? []) as Atendimento[];

  const somaAtiv = lista.reduce((a, r) => a + (r.tempo_atividade_min ?? 0), 0);
  const somaPara = lista.reduce((a, r) => a + (r.tempo_parada_min ?? 0), 0);
  const respostas = lista.map((r) => r.tempo_resposta_min).filter((v): v is number => v != null);
  const emergenciais = lista.filter((r) => r.emergencia).length;
  const reincidentes = lista.filter((r) => r.reincidente).length;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                    gap: 14, flexWrap: 'wrap', marginBottom: 16 }}>
        <div>
          <h1 style={{ font: "600 19px 'Archivo', sans-serif", margin: 0 }}>Apontamentos</h1>
          <p style={{ fontSize: 12.5, color: 'var(--tinta2)', margin: '3px 0 0' }}>
            Clique no protocolo para ver o detalhe do atendimento
          </p>
        </div>
        <a className="btn pri" href="/apontar">+ Novo apontamento</a>
      </div>

      <form className="cartao" method="get">
        <h2>Filtros</h2>
        <p className="cap">Mostra até 300 registros mais recentes do recorte</p>
        <div className="grade q4">
          <div className="campo">
            <label className="lbl" htmlFor="de">De</label>
            <input id="de" name="de" type="date" defaultValue={f.de} />
          </div>
          <div className="campo">
            <label className="lbl" htmlFor="ate">Até</label>
            <input id="ate" name="ate" type="date" defaultValue={f.ate} />
          </div>
          <div className="campo">
            <label className="lbl" htmlFor="area">Área</label>
            <select id="area" name="area" defaultValue={f.area ?? ''}>
              <option value="">Todas</option>
              {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
          <div className="campo">
            <label className="lbl" htmlFor="tecnico">Técnico</label>
            <select id="tecnico" name="tecnico" defaultValue={f.tecnico ?? ''}>
              <option value="">Todos</option>
              {(tecnicos ?? []).map((t) => <option key={t.id} value={t.nome}>{t.nome}</option>)}
            </select>
          </div>
          <div className="campo">
            <label className="lbl" htmlFor="parou">Parou máquina</label>
            <select id="parou" name="parou" defaultValue={f.parou ?? ''}>
              <option value="">Todos</option>
              <option value="s">Sim</option>
              <option value="n">Não</option>
            </select>
          </div>
          <div className="campo">
            <label className="lbl" htmlFor="q">Buscar</label>
            <input id="q" name="q" type="search" defaultValue={f.q}
                   placeholder="sintoma, equipamento, OS…" />
          </div>
        </div>
        <div className="acoes" style={{ marginTop: 16 }}>
          <a className="btn" href="/registros">Limpar</a>
          <button className="btn pri" type="submit">Aplicar</button>
        </div>
      </form>

      <div className="kpis">
        <div className="kpi">
          <span className="lbl">Atendimentos</span>
          <div className="v">{lista.length}</div>
        </div>
        <div className="kpi">
          <span className="lbl">Horas de atividade</span>
          <div className="v">{horas(somaAtiv)}<small>h</small></div>
          <div className="sub">tempo de técnico</div>
        </div>
        <div className="kpi al">
          <span className="lbl">Horas de máquina parada</span>
          <div className="v">{horas(somaPara)}<small>h</small></div>
          <div className="sub">tempo de produção</div>
        </div>
        <div className="kpi am">
          <span className="lbl">Resposta média</span>
          <div className="v">
            {respostas.length
              ? duracao(Math.round(respostas.reduce((a, b) => a + b, 0) / respostas.length))
              : '—'}
          </div>
          <div className="sub">parou → técnico chegou</div>
        </div>
        <div className="kpi">
          <span className="lbl">Emergenciais</span>
          <div className="v">
            {lista.length ? Math.round((emergenciais / lista.length) * 100) : 0}<small>%</small>
          </div>
          <div className="sub">{reincidentes} reincidência{reincidentes !== 1 ? 's' : ''}</div>
        </div>
      </div>

      <div className="tabela-caixa">
        <table>
          <thead>
            <tr>
              <th>Protocolo</th><th>Data</th><th>Horário</th><th>Atividade</th>
              <th>Parada</th><th>Resposta</th><th>Tipo</th><th>Equipamento</th>
              <th>Modo de falha</th><th>Técnicos</th><th>Sintoma</th><th>OS</th>
            </tr>
          </thead>
          <tbody>
            {!lista.length && (
              <tr>
                <td colSpan={12} className="vazio">
                  <b>Nenhum registro neste recorte</b>
                  Ajuste os filtros ou registre o primeiro atendimento na aba Apontar.
                </td>
              </tr>
            )}
            {lista.map((r) => (
              <tr key={r.id}>
                <td className="mono">
                  <Link href={`/registros/${r.id}`}
                        style={{ color: 'var(--blueprint)', fontWeight: 500 }}>
                    {r.protocolo}
                  </Link>
                  {r.reincidente && <> <span className="selo al">reinc.</span></>}
                </td>
                <td className="mono">{dataCurta(r.data)}</td>
                <td className="mono">
                  {horaLocal(r.inicio_em)}–{r.fim_em ? horaLocal(r.fim_em) : '…'}
                </td>
                <td className="mono">{duracao(r.tempo_atividade_min)}</td>
                <td className="mono">
                  {r.parou_maquina
                    ? <span className="parou">{duracao(r.tempo_parada_min)}</span>
                    : '—'}
                </td>
                <td className="mono">{duracao(r.tempo_resposta_min)}</td>
                <td><span className="etiqueta" style={{ background: r.tipo_cor }}>{r.tipo}</span></td>
                <td>
                  {r.equipamento ?? '—'}
                  <br />
                  <span style={{ color: 'var(--tinta2)', fontSize: 11.5 }}>
                    {r.area}{r.linha ? ` · ${r.linha}` : ''}
                  </span>
                </td>
                <td>{r.modo_falha ?? <span className="selo">não informado</span>}</td>
                <td>{r.tecnicos}</td>
                <td style={{ maxWidth: 240 }}>
                  <Link href={`/registros/${r.id}`} style={{ color: 'inherit' }}>
                    {r.sintoma}
                  </Link>
                </td>
                <td className="mono" style={{ color: 'var(--tinta2)' }}>
                  {r.os ?? '—'}<br />
                  <span style={{ fontSize: 11 }}>{STATUS_OS[r.status]}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
