import type { ReactElement } from 'react';
import { duracao, horas } from '@/lib/tempo';

export type MarcasTempo = {
  inicio?: string | null;   // HH:MM
  fim?: string | null;
  parou: boolean;
  parada?: string | null;
  retomada?: string | null;
  qtdTecnicos?: number;
};

function min(h?: string | null): number | null {
  if (!h) return null;
  const [a, b] = h.split(':').map(Number);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return a * 60 + b;
}

/** Diferença tratando virada de meia-noite. */
function delta(a?: string | null, b?: string | null): number | null {
  const x = min(a);
  const y = min(b);
  if (x == null || y == null) return null;
  let d = y - x;
  if (d < -720) d += 1440;
  return d;
}

/**
 * Duas barras no mesmo eixo: o que a produção sentiu (parada) e o que
 * o time gastou (atividade). É a peça que explica, sem texto, por que
 * os dois tempos são grandezas diferentes.
 */
export default function LinhaTempo({ m }: { m: MarcasTempo }) {
  if (!m.inicio) {
    return <p className="tl-vazio">Preencha os horários e a linha do tempo aparece aqui.</p>;
  }

  const tAtiv = delta(m.inicio, m.fim);
  const tPara = m.parou ? delta(m.parada, m.retomada) : null;
  const tResp = m.parou ? delta(m.parada, m.inicio) : null;

  const base = m.parou && m.parada ? m.parada : m.inicio;
  const p0 = m.parou && m.parada ? 0 : null;
  const p1 = m.parou && m.retomada ? delta(base, m.retomada) : null;
  const a0 = delta(base, m.inicio) ?? 0;
  const a1 = m.fim ? delta(base, m.fim) : null;

  const fins = [p1, a1].filter((v): v is number => v != null);
  const total = Math.max(1, ...fins, a0 + 10);

  const W = 640;
  const H = 118;
  const padL = 8;
  const larg = W - padL * 2;
  const x = (v: number) => padL + Math.max(0, Math.min(1, v / total)) * larg;

  const yPar = 32;
  const yAt = 66;
  const alt = 18;

  const grade: ReactElement[] = [];
  for (let v = 0; v <= total; v += 30) {
    grade.push(
      <line key={`g${v}`} x1={x(v)} y1={14} x2={x(v)} y2={yAt + alt + 4} stroke="#DDE2E8" strokeWidth={1} />,
    );
    if (v % 60 === 0) {
      grade.push(
        <text key={`t${v}`} x={x(v)} y={10} textAnchor="middle">
          +{v / 60}h
        </text>,
      );
    }
  }

  const fimA = a1 != null ? a1 : total;

  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" role="img"
           aria-label="Linha do tempo do atendimento">
        {grade}

        {p0 != null ? (
          <>
            <rect x={x(p0)} y={yPar} width={Math.max(3, x(p1 ?? total) - x(p0))} height={alt}
                  fill="#C4362A" rx={2} opacity={p1 != null ? 1 : 0.45} />
            <text className="rot" x={x(p0)} y={yPar - 5}>
              Máquina parada{p1 == null ? ' (em curso)' : ''}
            </text>
            <text className="mono" x={x(p0) + 4} y={yPar + 13} fill="#fff">{m.parada}</text>
            {p1 != null && (
              <text className="mono" x={x(p1) - 4} y={yPar + 13} fill="#fff" textAnchor="end">
                {m.retomada}
              </text>
            )}
          </>
        ) : (
          <text className="rot" x={padL} y={yPar + 13} fill="#1B7355">Sem parada de máquina</text>
        )}

        <rect x={x(a0)} y={yAt} width={Math.max(3, x(fimA) - x(a0))} height={alt}
              fill="#14507E" rx={2} opacity={a1 != null ? 1 : 0.45} />
        <text className="rot" x={x(a0)} y={yAt - 5}>
          Técnico no chamado{a1 == null ? ' (em curso)' : ''}
        </text>
        <text className="mono" x={x(a0) + 4} y={yAt + 13} fill="#fff">{m.inicio}</text>
        {a1 != null && (
          <text className="mono" x={x(fimA) - 4} y={yAt + 13} fill="#fff" textAnchor="end">{m.fim}</text>
        )}

        {p0 != null && a0 > 0 && (
          <>
            <line x1={x(0)} y1={yPar + alt + 6} x2={x(a0)} y2={yPar + alt + 6}
                  stroke="#C77C05" strokeWidth={2} strokeDasharray="3 3" />
            {x(a0) - x(0) > 54 && (
              <text className="mono" x={(x(0) + x(a0)) / 2} y={yPar + alt + 3}
                    textAnchor="middle" fill="#8A5D04">
                resposta {duracao(tResp)}
              </text>
            )}
          </>
        )}
      </svg>

      <div className="tl-resumo">
        <div>
          <span className="lbl">Tempo de atividade</span>
          <div className="v" style={{ color: '#14507E' }}>{duracao(tAtiv)}</div>
        </div>
        <div>
          <span className="lbl">Máquina parada</span>
          <div className="v" style={{ color: tPara != null ? '#C4362A' : 'var(--tinta3)' }}>
            {m.parou ? duracao(tPara) : '—'}
          </div>
        </div>
        <div>
          <span className="lbl">Tempo de resposta</span>
          <div className="v" style={{ color: tResp != null ? '#C77C05' : 'var(--tinta3)' }}>
            {duracao(tResp)}
          </div>
        </div>
        <div>
          <span className="lbl">Homem-hora</span>
          <div className="v">
            {tAtiv != null ? `${horas(tAtiv * (m.qtdTecnicos || 1))} h` : '—'}
          </div>
        </div>
      </div>
    </>
  );
}
