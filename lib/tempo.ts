/**
 * Conversão entre o que o técnico digita (data + hora do turno) e o
 * que o banco guarda (timestamptz).
 *
 * A fábrica opera em turnos que atravessam a meia-noite, então
 * "terminou 00:20" pode ser o dia seguinte de "começou 22:40".
 * Estas funções resolvem isso num lugar só.
 *
 * São Paulo é UTC-3 o ano inteiro desde 2019 (fim do horário de
 * verão, Decreto 9.772/2019). Por isso o deslocamento é constante.
 */

export const FUSO = '-03:00';

export function paraMinutos(hora: string | null | undefined): number | null {
  if (!hora) return null;
  const [h, m] = hora.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/** Soma dias a uma data ISO (YYYY-MM-DD) sem passar por fuso. */
export function somarDias(dataISO: string, dias: number): string {
  const [a, m, d] = dataISO.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + dias);
  return dt.toISOString().slice(0, 10);
}

/** Monta o timestamptz a enviar ao Postgres. */
export function paraTimestamp(dataISO: string, hora: string): string {
  return `${dataISO}T${hora}:00${FUSO}`;
}

/**
 * Resolve as quatro marcações de um atendimento em timestamps
 * absolutos, tratando a virada do dia.
 *
 * Regras, na ordem em que os eventos acontecem na prática:
 *   parada  → início da atividade → retomada / fim da atividade
 *
 *  - fim antes do início      → fim é no dia seguinte
 *  - parada muito depois do início (mais de 12 h) → parada foi ontem
 *  - retomada antes da parada → retomada é no dia seguinte
 */
export function resolverHorarios(entrada: {
  data: string;
  inicio: string;
  fim?: string | null;
  parada?: string | null;
  retomada?: string | null;
}) {
  const { data, inicio, fim, parada, retomada } = entrada;

  const mIni = paraMinutos(inicio)!;
  const inicioEm = paraTimestamp(data, inicio);

  let fimEm: string | null = null;
  if (fim) {
    const mFim = paraMinutos(fim)!;
    const dataFim = mFim < mIni ? somarDias(data, 1) : data;
    fimEm = paraTimestamp(dataFim, fim);
  }

  let paradaEm: string | null = null;
  let dataParada = data;
  if (parada) {
    const mPar = paraMinutos(parada)!;
    // Parou às 23:40 e o técnico começou 00:15 → parada foi ontem.
    if (mPar - mIni > 720) dataParada = somarDias(data, -1);
    paradaEm = paraTimestamp(dataParada, parada);
  }

  let retomadaEm: string | null = null;
  if (retomada && parada) {
    const mRet = paraMinutos(retomada)!;
    const mPar = paraMinutos(parada)!;
    const dataRet = mRet < mPar ? somarDias(dataParada, 1) : dataParada;
    retomadaEm = paraTimestamp(dataRet, retomada);
  }

  return { inicioEm, fimEm, paradaEm, retomadaEm };
}

/** Diferença em minutos entre dois timestamps, ou null. */
export function minutosEntre(a?: string | null, b?: string | null): number | null {
  if (!a || !b) return null;
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

/** 95 → "1h35" · 40 → "40min" · null → "—" */
export function duracao(min?: number | null): string {
  if (min == null) return '—';
  if (min < 60) return `${min}min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export function horas(min?: number | null): string {
  if (min == null) return '—';
  return (min / 60).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** Timestamp do banco → "07:15" no fuso da fábrica. */
export function horaLocal(ts?: string | null): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

/** "2026-08-07" → "07/08" */
export function dataCurta(iso?: string | null): string {
  if (!iso) return '—';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export function dataLonga(iso?: string | null): string {
  if (!iso) return '—';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

export function hojeISO(): string {
  return new Date()
    .toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
    .split('/')
    .reverse()
    .join('-');
}

export function agoraHM(): string {
  return new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}
