import { revalidatePath } from 'next/cache';
import { clienteServidor } from '@/lib/supabase/servidor';
import { dataCurta } from '@/lib/tempo';
import type { PendenciaAberta } from '@/lib/tipos';

export const metadata = { title: 'Pendências · GATA' };
export const dynamic = 'force-dynamic';

async function resolver(formData: FormData) {
  'use server';

  const id = String(formData.get('id') || '');
  const resolucao = String(formData.get('resolucao') || '').trim();
  const tecnico = Number(formData.get('tecnico') || 0) || null;

  // Sem desfecho escrito a pendência não fecha. É o que evita a lista
  // virar cemitério de itens marcados como resolvidos sem explicação.
  if (!id || !resolucao) return;

  const supabase = await clienteServidor();
  await supabase
    .from('pendencias')
    .update({
      status: 'resolvida',
      resolucao,
      resolvido_por: tecnico,
      resolvido_em: new Date().toISOString(),
    })
    .eq('id', id);

  revalidatePath('/pendencias');
}

export default async function Pendencias() {
  const supabase = await clienteServidor();

  const [{ data: abertas }, { data: tecnicos }, { count: resolvidas }] = await Promise.all([
    supabase.from('vw_pendencias_abertas').select('*'),
    supabase.from('tecnicos').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('pendencias').select('id', { count: 'exact', head: true }).eq('status', 'resolvida'),
  ]);

  const lista = (abertas ?? []) as PendenciaAberta[];
  const atrasadas = lista.filter((p) => p.situacao === 'atrasada').length;

  return (
    <>
      <div className="aviso-info">
        <b>Pendência é registro, não texto solto numa célula.</b> Tem responsável, prazo e
        desfecho — e só sai da lista quando alguém escreve como resolveu.
      </div>

      <div className="kpis">
        <div className="kpi"><span className="lbl">Abertas</span><div className="v">{lista.length}</div></div>
        <div className="kpi al"><span className="lbl">Atrasadas</span><div className="v">{atrasadas}</div></div>
        <div className="kpi"><span className="lbl">Resolvidas</span><div className="v">{resolvidas ?? 0}</div></div>
      </div>

      {!lista.length ? (
        <div className="cartao">
          <div className="vazio">
            <b>Nenhuma pendência aberta</b>
            Tudo que ficou para trás já teve desfecho registrado.
          </div>
        </div>
      ) : (
        lista.map((p) => (
          <div className="cartao" key={p.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
              <div>
                <h2>{p.descricao}</h2>
                <p className="cap">
                  {p.protocolo} · {p.area}
                  {p.equipamento ? ` · ${p.equipamento}` : ''} ·{' '}
                  {p.responsavel ?? 'sem responsável'} · aberta há {p.dias_em_aberto} dia
                  {p.dias_em_aberto !== 1 ? 's' : ''}
                </p>
              </div>
              <span className={
                p.situacao === 'atrasada' ? 'selo al'
                  : p.situacao === 'vence em breve' ? 'selo am'
                  : p.situacao === 'no prazo' ? 'selo vd' : 'selo'
              }>
                {p.prazo ? `${p.situacao} · ${dataCurta(p.prazo)}` : 'sem prazo'}
              </span>
            </div>

            <form action={resolver} className="grade" style={{ marginTop: 12 }}>
              <input type="hidden" name="id" value={p.id} />
              <div className="campo" style={{ gridColumn: 'span 2' }}>
                <label className="lbl" htmlFor={`r-${p.id}`}>Como foi resolvida</label>
                <input id={`r-${p.id}`} name="resolucao" type="text" required maxLength={200}
                       placeholder="Descreva o desfecho" />
              </div>
              <div className="campo">
                <label className="lbl" htmlFor={`t-${p.id}`}>Quem resolveu</label>
                <select id={`t-${p.id}`} name="tecnico" defaultValue="">
                  <option value="">—</option>
                  {(tecnicos ?? []).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                </select>
              </div>
              <div className="campo" style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button className="btn pri" type="submit">Resolver</button>
              </div>
            </form>
          </div>
        ))
      )}
    </>
  );
}
