/**
 * Gráficos em SVG puro, renderizados no servidor.
 *
 * Sem biblioteca de gráfico de propósito: são quatro formatos fixos,
 * e qualquer lib traria centenas de kB para o celular do chão de
 * fábrica resolver o que 200 linhas de SVG resolvem. Também garante
 * que o gráfico apareça no primeiro carregamento, sem esperar JS.
 */

const AZ = '#14507E';
const VM = '#C4362A';
const TINTA = '#111A22';
const TINTA2 = '#59656F';
const GRADE = '#DDE2E8';

const nf1 = (v: number) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf0 = (v: number) => Math.round(v).toLocaleString('pt-BR');

const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun',
                   'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIA_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function SemDados({ texto }: { texto: string }) {
  return <p className="cap" style={{ margin: 0 }}>{texto}</p>;
}

/* ═══ 1 · COLUNAS EMPILHADAS POR MÊS ═══════════════════════════════
   Cada coluna é um mês; cada faixa, um tipo de atividade. A linha
   por cima é o percentual de emergencial, que é o número que a
   diretoria acompanha. */

export type MesDado = {
  mes: string;
  tipo: string;
  cor: string;
  emergencia: boolean;
  horas: number;
};

export function ColunasPorMes({ dados, mesParcial }:
                              { dados: MesDado[]; mesParcial?: string }) {
  if (!dados.length) return <SemDados texto="Sem atendimentos no período selecionado." />;

  const meses = [...new Set(dados.map((d) => d.mes))].sort();
  const tipos = [...new Set(dados.map((d) => d.tipo))];
  const cor = new Map(dados.map((d) => [d.tipo, d.cor]));

  const porMes = meses.map((m) => {
    const doMes = dados.filter((d) => d.mes === m);
    const total = doMes.reduce((a, d) => a + d.horas, 0);
    const emerg = doMes.filter((d) => d.emergencia).reduce((a, d) => a + d.horas, 0);
    return {
      mes: m,
      total,
      // O mês corrente ainda está sendo preenchido. Sem marcar, a
      // coluna baixa parece queda de atividade em vez de mês pela
      // metade — e é o tipo de leitura errada que estraga reunião.
      parcial: m === mesParcial,
      pctEmerg: total ? (emerg / total) * 100 : 0,
      faixas: tipos.map((t) => ({
        tipo: t,
        horas: doMes.find((d) => d.tipo === t)?.horas ?? 0,
      })),
    };
  });

  const W = 900, H = 320, padL = 52, padR = 46, padB = 42, padT = 16;
  const alturaUtil = H - padT - padB;
  const larguraUtil = W - padL - padR;
  const max = Math.max(1, ...porMes.map((m) => m.total));
  const passo = larguraUtil / porMes.length;
  const bw = Math.min(52, passo - 10);
  const y = (v: number) => H - padB - (v / max) * alturaUtil;

  const marcas = [0, 0.25, 0.5, 0.75, 1].map((f) => max * f);
  const pontos = porMes
    .map((m, i) => `${padL + i * passo + passo / 2},${H - padB - (m.pctEmerg / 100) * alturaUtil}`)
    .join(' ');

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img"
           aria-label="Horas apontadas por mês, separadas por tipo de atividade">
        {marcas.map((v, i) => (
          <g key={i}>
            <line x1={padL} y1={y(v)} x2={W - padR} y2={y(v)} stroke={GRADE} strokeWidth={1} />
            <text x={padL - 8} y={y(v) + 3} textAnchor="end"
                  style={{ fontSize: 10, fill: TINTA2 }} className="mono">
              {nf0(v)}
            </text>
          </g>
        ))}

        {/* eixo direito: escala do percentual */}
        {[0, 50, 100].map((p) => (
          <text key={p} x={W - padR + 8} y={H - padB - (p / 100) * alturaUtil + 3}
                style={{ fontSize: 10, fill: VM }} className="mono">
            {p}%
          </text>
        ))}

        {porMes.map((m, i) => {
          const x = padL + i * passo + (passo - bw) / 2;
          let acumulado = 0;
          const [ano, mesNum] = m.mes.split('-');
          return (
            <g key={m.mes}>
              {m.faixas.map((f) => {
                if (f.horas <= 0) return null;
                const alt = (f.horas / max) * alturaUtil;
                const yTopo = H - padB - acumulado - alt;
                acumulado += alt;
                return (
                  <rect key={f.tipo} x={x} y={yTopo} width={bw} height={alt}
                        fill={cor.get(f.tipo) ?? '#9AA5B1'}
                        opacity={m.parcial ? 0.5 : 1}>
                    <title>
                      {`${MES_CURTO[+mesNum - 1]}/${ano} · ${f.tipo}: ${nf1(f.horas)} h`}
                      {m.parcial ? ' (mês em andamento)' : ''}
                    </title>
                  </rect>
                );
              })}
              <text x={x + bw / 2} y={H - padB + 15} textAnchor="middle"
                    style={{ fontSize: 10, fill: TINTA2 }} className="mono">
                {MES_CURTO[+mesNum - 1]}
              </text>
              {m.parcial ? (
                <text x={x + bw / 2} y={H - padB + 27} textAnchor="middle"
                      style={{ fontSize: 8.5, fill: TINTA2 }}>
                  parcial
                </text>
              ) : (mesNum === '01' || i === 0) && (
                <text x={x + bw / 2} y={H - padB + 28} textAnchor="middle"
                      style={{ fontSize: 9, fill: TINTA2 }} className="mono">
                  {ano}
                </text>
              )}
            </g>
          );
        })}

        {/* linha do % emergencial */}
        <polyline points={pontos} fill="none" stroke={VM} strokeWidth={2}
                  strokeDasharray="4 3" />
        {porMes.map((m, i) => (
          <circle key={m.mes} cx={padL + i * passo + passo / 2}
                  cy={H - padB - (m.pctEmerg / 100) * alturaUtil} r={3}
                  fill={m.parcial ? '#F0F3F6' : '#fff'} stroke={VM} strokeWidth={2}
                  opacity={m.parcial ? 0.6 : 1}>
            <title>
              {`${nf1(m.pctEmerg)}% emergencial`}
              {m.parcial ? ' — mês em andamento' : ''}
            </title>
          </circle>
        ))}

        <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB}
              stroke="#C7CED6" strokeWidth={1} />
      </svg>

      <div className="legenda">
        {tipos.map((t) => (
          <span key={t}>
            <i style={{ background: cor.get(t) }} />{t}
          </span>
        ))}
        <span>
          <i style={{ background: VM, borderRadius: '50%' }} />% emergencial (eixo direito)
        </span>
        {porMes.some((m) => m.parcial) && (
          <span>coluna clara: mês ainda em andamento</span>
        )}
      </div>
    </>
  );
}

/* ═══ 2 · PARETO DE EQUIPAMENTOS ═══════════════════════════════════
   Barra = horas do equipamento. Linha = acumulado. Onde a linha
   cruza os 80%, está o grupo que concentra o problema. */

export type ParetoDado = {
  rotulo: string;
  sub?: string | null;
  horas: number;
  atendimentos: number;
  emergenciais: number;
  pct_acumulado: number;
};

export function Pareto({ dados, marcaOitenta = true }:
                       { dados: ParetoDado[]; marcaOitenta?: boolean }) {
  if (!dados.length) return <SemDados texto="Sem dados no período selecionado." />;

  const linhaAlt = 30;
  const W = 900, padL = 230, padR = 96;
  const H = dados.length * linhaAlt + 14;
  const barra = W - padL - padR;
  const max = Math.max(...dados.map((d) => d.horas));

  // Só desenha a régua dos 80% se algum item realmente a alcança.
  // Numa base fragmentada ela nunca aparece, e uma linha invisível
  // no rodapé do gráfico confunde mais do que ajuda.
  const corte = dados.findIndex((d) => d.pct_acumulado >= 80);
  const yCorte = marcaOitenta && corte >= 0 ? (corte + 1) * linhaAlt + 4 : -1;

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img"
           aria-label="Ranking por horas apontadas">
        {yCorte > 0 && (
          <>
            <line x1={padL} y1={yCorte} x2={W - padR} y2={yCorte}
                  stroke={VM} strokeWidth={1} strokeDasharray="5 4" />
            <text x={W - padR + 6} y={yCorte + 3} style={{ fontSize: 9.5, fill: VM }}>
              80%
            </text>
          </>
        )}

        {dados.map((d, i) => {
          const y = i * linhaAlt + 6;
          const largura = Math.max(3, (d.horas / max) * barra);
          const emerg = d.atendimentos ? d.emergenciais / d.atendimentos : 0;
          return (
            <g key={`${d.rotulo}-${i}`}>
              <text x={padL - 10} y={d.sub ? y + 10 : y + 14} textAnchor="end"
                    style={{ fontSize: 11.5, fill: TINTA }}>
                {d.rotulo.length > 28 ? d.rotulo.slice(0, 27) + '…' : d.rotulo}
              </text>
              {d.sub && (
                <text x={padL - 10} y={y + 21} textAnchor="end"
                      style={{ fontSize: 9.5, fill: TINTA2 }}>
                  {d.sub}
                </text>
              )}

              <rect x={padL} y={y} width={barra} height={17} fill="#F0F3F6" rx={2} />
              <rect x={padL} y={y} width={largura} height={17} fill={AZ} rx={2}>
                <title>{`${d.rotulo}: ${nf1(d.horas)} h em ${d.atendimentos} atendimentos`}</title>
              </rect>
              {/* fatia vermelha = parcela em chamado emergencial */}
              <rect x={padL} y={y} width={largura * emerg} height={17} fill={VM} rx={2}>
                <title>{`${d.emergenciais} de ${d.atendimentos} foram emergenciais`}</title>
              </rect>

              <text x={padL + barra + 8} y={y + 13}
                    style={{ fontSize: 11, fill: TINTA, fontWeight: 500 }} className="mono">
                {nf1(d.horas)} h
              </text>
              <text x={W} y={y + 13} textAnchor="end"
                    style={{ fontSize: 10, fill: TINTA2 }} className="mono">
                {nf0(d.pct_acumulado)}%
              </text>
            </g>
          );
        })}
      </svg>

      <div className="legenda">
        <span><i style={{ background: AZ }} />horas apontadas</span>
        <span><i style={{ background: VM }} />parcela em chamado emergencial</span>
        <span>à direita, o acumulado</span>
      </div>
    </>
  );
}

/* ═══ 3 · MATRIZ DE TURNO ══════════════════════════════════════════
   Hora do dia × dia da semana. Acima, o perfil das 24 h somado. */

export type TurnoDado = { dia_semana: number; hora: number; atendimentos: number };

export function MatrizTurno({ dados }: { dados: TurnoDado[] }) {
  if (!dados.length) return <SemDados texto="Sem atendimentos no período." />;

  const grade: number[][] = Array.from({ length: 7 }, () => new Array(24).fill(0));
  dados.forEach((d) => {
    if (d.dia_semana >= 0 && d.dia_semana < 7 && d.hora >= 0 && d.hora < 24) {
      grade[d.dia_semana][d.hora] = d.atendimentos;
    }
  });

  const max = Math.max(1, ...grade.flat());
  const porHora = Array.from({ length: 24 }, (_, h) =>
    grade.reduce((a, linha) => a + linha[h], 0));
  const maxHora = Math.max(1, ...porHora);
  const total = porHora.reduce((a, b) => a + b, 0);

  const cw = 30, ch = 24, padL = 40, padT = 54;
  const W = padL + 24 * cw + 12;
  const H = padT + 7 * ch + 18;

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img"
           aria-label="Concentração de atendimentos por hora e dia da semana">
        {porHora.map((n, h) => {
          const alt = (n / maxHora) * 32;
          return (
            <rect key={h} x={padL + h * cw + 3} y={padT - 10 - alt}
                  width={cw - 6} height={alt} fill={AZ} opacity={0.3}>
              <title>{`${h}h — ${n} atendimentos na semana toda`}</title>
            </rect>
          );
        })}

        {Array.from({ length: 24 }, (_, h) => (
          <text key={h} x={padL + h * cw + cw / 2} y={padT - 16} textAnchor="middle"
                style={{ fontSize: 9.5, fill: TINTA2 }} className="mono">
            {h}
          </text>
        ))}

        {grade.map((linha, d) => (
          <g key={d}>
            <text x={padL - 9} y={padT + d * ch + 16} textAnchor="end"
                  style={{ fontSize: 10.5, fill: TINTA2 }}>
              {DIA_CURTO[d]}
            </text>
            {linha.map((n, h) => {
              // raiz corrige a percepção: sem ela, poucos picos deixam
              // o resto do mapa quase branco
              const t = n === 0 ? 0 : Math.pow(n / max, 0.6);
              return (
                <rect key={h} x={padL + h * cw + 1} y={padT + d * ch + 1}
                      width={cw - 2} height={ch - 2} rx={1}
                      fill={n === 0 ? '#F2F5F7' : `rgba(20,80,126,${(0.1 + t * 0.88).toFixed(3)})`}>
                  <title>{`${DIA_CURTO[d]} ${h}h — ${n} atendimento${n === 1 ? '' : 's'}`}</title>
                </rect>
              );
            })}
          </g>
        ))}
      </svg>

      <div className="legenda">
        <span>{nf0(total)} atendimentos · pico de {nf0(max)} na mesma faixa</span>
        <span>quanto mais escuro, mais chamados naquela hora</span>
      </div>
    </>
  );
}

/* ═══ 4 · HORAS POR TÉCNICO ════════════════════════════════════════ */

export type TecnicoDado = { tecnico: string; tipo: string; cor: string; horas: number };

export function PorTecnico({ dados }: { dados: TecnicoDado[] }) {
  if (!dados.length) return <SemDados texto="Sem horas apontadas no período." />;

  const nomes = [...new Set(dados.map((d) => d.tecnico))];
  const agrupado = nomes
    .map((n) => {
      const dele = dados.filter((d) => d.tecnico === n);
      return {
        tecnico: n,
        total: dele.reduce((a, d) => a + d.horas, 0),
        faixas: dele.sort((a, b) => b.horas - a.horas),
      };
    })
    .sort((a, b) => b.total - a.total);

  const linhaAlt = 28;
  const W = 900, padL = 130, padR = 80;
  const H = agrupado.length * linhaAlt + 12;
  const barra = W - padL - padR;
  const max = Math.max(...agrupado.map((a) => a.total));

  const tipos = [...new Set(dados.map((d) => d.tipo))];
  const cor = new Map(dados.map((d) => [d.tipo, d.cor]));

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img"
           aria-label="Horas apontadas por técnico">
        {agrupado.map((t, i) => {
          const y = i * linhaAlt + 5;
          let x = padL;
          return (
            <g key={t.tecnico}>
              <text x={padL - 10} y={y + 13} textAnchor="end"
                    style={{ fontSize: 11.5, fill: TINTA }}>
                {t.tecnico}
              </text>
              <rect x={padL} y={y} width={barra} height={17} fill="#F0F3F6" rx={2} />
              {t.faixas.map((f) => {
                const largura = (f.horas / max) * barra;
                const atual = x;
                x += largura;
                if (largura < 0.5) return null;
                return (
                  <rect key={f.tipo} x={atual} y={y} width={largura} height={17}
                        fill={cor.get(f.tipo) ?? '#9AA5B1'}>
                    <title>{`${t.tecnico} · ${f.tipo}: ${nf1(f.horas)} h`}</title>
                  </rect>
                );
              })}
              <text x={padL + barra + 8} y={y + 13}
                    style={{ fontSize: 11, fill: TINTA, fontWeight: 500 }} className="mono">
                {nf1(t.total)} h
              </text>
            </g>
          );
        })}
      </svg>

      <div className="legenda">
        {tipos.map((t) => (
          <span key={t}><i style={{ background: cor.get(t) }} />{t}</span>
        ))}
      </div>
    </>
  );
}
