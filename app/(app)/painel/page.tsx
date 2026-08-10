import { clienteServidor } from '@/lib/supabase/servidor';
import { dataLonga } from '@/lib/tempo';
import {
  ColunasPorMes, Pareto, MatrizTurno, PorTecnico,
  type MesDado, type TurnoDado, type TecnicoDado,
} from '@/componentes/graficos';

type AreaRPC = {
  area: string; horas: number; atendimentos: number;
  emergenciais: number; com_parada: number; pct_acumulado: number;
};
type EquipRPC = {
  equipamento: string; area: string; horas: number;
  atendimentos: number; emergenciais: number; pct_acumulado: number;
};

export const metadata = { title: 'Painel · GATA' };
export const dynamic = 'force-dynamic';

type Busca = { de?: string; ate?: string; area?: string };

/** Primeiro dia do mês, N meses atrás. */
function mesesAtras(n: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - n);
  return d.toISOString().slice(0, 10);
}

export default async function Painel({ searchParams }: { searchParams: Promise<Busca> }) {
  const f = await searchParams;
  const supabase = await clienteServidor();

  // Padrão de 12 meses: janela suficiente para ver tendência sem
  // espremer as colunas do gráfico mensal.
  const de = f.de || mesesAtras(11);
  const ate = f.ate || new Date().toISOString().slice(0, 10);
  const area = f.area ? Number(f.area) : null;
  const p = { p_de: de, p_ate: ate, p_area: area };

  const [resumo, mensal, pareto, porArea, frag, turno, tecnicos, areas] = await Promise.all([
    supabase.rpc('painel_resumo', p),
    supabase.rpc('painel_horas_por_mes', p),
    supabase.rpc('painel_pareto_equipamentos', { ...p, p_limite: 12 }),
    supabase.rpc('painel_pareto_areas', { p_de: de, p_ate: ate }),
    supabase.rpc('painel_fragmentacao', p),
    supabase.rpc('painel_matriz_turno', p),
    supabase.rpc('painel_horas_por_tecnico', p),
    supabase.from('areas').select('id, nome').eq('ativo', true).order('ordem'),
  ]);

  const r = (resumo.data?.[0] ?? {}) as {
    atendimentos?: number; horas?: number; horas_emergencial?: number;
    pct_emergencial?: number; com_parada?: number; equipamentos?: number;
    dias_com_registro?: number; primeiro?: string; ultimo?: string;
  };

  const erro = resumo.error || mensal.error || pareto.error || porArea.error
            || frag.error || turno.error || tecnicos.error;
  if (erro) {
    return (
      <div className="aviso-nota">
        <b>As funções do painel ainda não existem no banco.</b> Rode{' '}
        <code>supabase/05_painel.sql</code> no SQL Editor do Supabase e recarregue esta
        página. Mensagem do banco: {erro.message}
      </div>
    );
  }

  const nf1 = (v?: number | null) =>
    v == null ? '—' : Number(v).toLocaleString('pt-BR', {
      minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf0 = (v?: number | null) =>
    v == null ? '—' : Math.round(Number(v)).toLocaleString('pt-BR');

  const fr = (frag.data?.[0] ?? {}) as
    { distintos?: number; uma_vez?: number; pct_top12?: number };
  // Abaixo de 50% nos 12 primeiros, o ranking não concentra o
  // suficiente para orientar decisão — melhor dizer isso na cara.
  const diluido = Number(fr.pct_top12 ?? 100) < 50;

  const pct = Number(r.pct_emergencial ?? 0);
  const horasDia = r.dias_com_registro
    ? Number(r.horas ?? 0) / Number(r.dias_com_registro) : 0;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                    gap: 14, flexWrap: 'wrap', marginBottom: 16 }}>
        <div>
          <h1 style={{ font: "600 19px 'Archivo', sans-serif", margin: 0 }}>Painel</h1>
          <p style={{ fontSize: 12.5, color: 'var(--tinta2)', margin: '3px 0 0' }}>
            {dataLonga(r.primeiro)} a {dataLonga(r.ultimo)} · {nf0(r.atendimentos)} atendimentos
          </p>
        </div>
        <a className="btn" href="/registros">Ver registros</a>
      </div>

      <form className="cartao" method="get">
        <div className="grade">
          <div className="campo">
            <label className="lbl" htmlFor="de">De</label>
            <input id="de" name="de" type="date" defaultValue={de} />
          </div>
          <div className="campo">
            <label className="lbl" htmlFor="ate">Até</label>
            <input id="ate" name="ate" type="date" defaultValue={ate} />
          </div>
          <div className="campo">
            <label className="lbl" htmlFor="area">Área</label>
            <select id="area" name="area" defaultValue={f.area ?? ''}>
              <option value="">Todas as áreas</option>
              {(areas.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>{a.nome}</option>
              ))}
            </select>
          </div>
          <div className="campo" style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
            <button className="btn pri" type="submit">Aplicar</button>
            <a className="btn" href="/painel">Limpar</a>
          </div>
        </div>
      </form>

      <div className="kpis">
        <div className="kpi">
          <span className="lbl">Horas apontadas</span>
          <div className="v">{nf1(r.horas)}<small>h</small></div>
          <div className="sub">{nf1(horasDia)} h por dia com registro</div>
        </div>
        <div className={pct >= 45 ? 'kpi al' : 'kpi am'}>
          <span className="lbl">Corretiva emergencial</span>
          <div className="v">{nf1(r.pct_emergencial)}<small>%</small></div>
          <div className="sub">{nf1(r.horas_emergencial)} h não programadas</div>
        </div>
        <div className="kpi al">
          <span className="lbl">Com parada de máquina</span>
          <div className="v">{nf0(r.com_parada)}</div>
          <div className="sub">chamados que pararam produção</div>
        </div>
        <div className="kpi">
          <span className="lbl">Equipamentos atendidos</span>
          <div className="v">{nf0(r.equipamentos)}</div>
          <div className="sub">em {nf0(r.dias_com_registro)} dias</div>
        </div>
      </div>

      <div className="cartao">
        <h2>Horas por mês</h2>
        <p className="cap">
          Barras: tempo apontado, empilhado por tipo. Linha tracejada: quanto do mês foi
          corretiva emergencial — é a curva que sustenta pedido de gente, peça reserva ou
          parada programada.
        </p>
        <ColunasPorMes
          dados={(mensal.data ?? []) as MesDado[]}
          mesParcial={new Date().toISOString().slice(0, 7) + '-01'}
        />
      </div>

      <div className="cartao">
        <h2>Onde atacar primeiro</h2>
        <p className="cap">
          Horas por área no período. É o recorte mais confiável hoje: área é campo de lista
          fechada desde sempre, então não sofre com grafia divergente.
        </p>
        <Pareto
          dados={((porArea.data ?? []) as AreaRPC[]).map((a) => ({
            rotulo: a.area,
            sub: `${a.com_parada} com parada de máquina`,
            horas: Number(a.horas),
            atendimentos: Number(a.atendimentos),
            emergenciais: Number(a.emergenciais),
            pct_acumulado: Number(a.pct_acumulado),
          }))}
        />
      </div>

      <div className="cartao">
        <h2>Por equipamento</h2>
        <p className="cap">Os 12 que mais consumiram tempo no período.</p>

        {diluido && (
          <div className="aviso-nota">
            <b>Este gráfico ainda não aponta um culpado — e o motivo é o cadastro.</b>{' '}
            São {nf0(fr.distintos)} nomes distintos de equipamento no período,{' '}
            {nf0(fr.uma_vez)} deles aparecendo uma única vez, e os 12 maiores somam apenas{' '}
            {nf1(fr.pct_top12)}% das horas. Isso vem da planilha antiga, onde o campo era
            digitado livremente e recebia tanto equipamento quanto nome de linha.{' '}
            <a href="/cadastros" style={{ color: 'inherit', fontWeight: 600 }}>
              Fundir as grafias repetidas na aba Cadastros
            </a>{' '}
            é o que faz este gráfico passar a valer.
          </div>
        )}

        <Pareto
          marcaOitenta={!diluido}
          dados={((pareto.data ?? []) as EquipRPC[]).map((e) => ({
            rotulo: e.equipamento,
            sub: e.area,
            horas: Number(e.horas),
            atendimentos: Number(e.atendimentos),
            emergenciais: Number(e.emergenciais),
            pct_acumulado: Number(e.pct_acumulado),
          }))}
        />
      </div>

      <div className="cartao">
        <h2>Matriz de turno</h2>
        <p className="cap">
          Quando os chamados começam. Serve para discutir escala e sobreaviso com dado em
          vez de percepção.
        </p>
        <MatrizTurno dados={(turno.data ?? []) as TurnoDado[]} />
      </div>

      <div className="cartao">
        <h2>Horas por técnico</h2>
        <p className="cap">
          Empilhado por tipo de atividade. Atendimento feito a dois conta para os dois — é
          homem-hora, não hora de calendário, então a soma passa do total acima.
        </p>
        <PorTecnico dados={(tecnicos.data ?? []) as TecnicoDado[]} />
      </div>
    </>
  );
}
