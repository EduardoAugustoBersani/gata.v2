import { clienteServidor } from '@/lib/supabase/servidor';
import type { Area, Linha } from '@/lib/tipos';
import { FormLinha, FormEquipamento, FormItem } from './formularios';
import { aprovarItem, alternarAtivo } from './acoes';

export const metadata = { title: 'Cadastros · GATA' };
export const dynamic = 'force-dynamic';

type Registro = { id: number; nome: string; ativo?: boolean; revisao?: string; area_id?: number };

export default async function Cadastros() {
  const supabase = await clienteServidor();

  const [areas, linhas, equipamentos, tipos, modos, causas, acoes, tecnicos] = await Promise.all([
    supabase.from('areas').select('id, nome, ativo, revisao').order('ordem'),
    supabase.from('linhas').select('id, nome, area_id, ativo, revisao').order('nome'),
    supabase.from('equipamentos').select('id, nome, area_id, linha_id, ativo, revisao, criticidade, tag').order('nome'),
    supabase.from('tipos_atividade').select('id, nome, ativo, emergencia').order('ordem'),
    supabase.from('modos_falha').select('id, nome, categoria').order('categoria').order('nome'),
    supabase.from('causas_falha').select('id, nome').order('nome'),
    supabase.from('acoes_manutencao').select('id, nome').order('nome'),
    supabase.from('tecnicos').select('id, nome, ativo').order('nome'),
  ]);

  const listaAreas = (areas.data ?? []) as Area[];
  const listaLinhas = (linhas.data ?? []) as Linha[];
  const nomeArea = new Map(listaAreas.map((a) => [a.id, a.nome]));
  const nomeLinha = new Map(listaLinhas.map((l) => [l.id, l.nome]));
  // Tipar a lista antes de derivar as categorias: sem isto o Set
  // herda 'unknown' do retorno não tipado do cliente Supabase.
  const listaModos = (modos.data ?? []) as { id: number; nome: string; categoria: string }[];
  const categorias: string[] = [...new Set(listaModos.map((m) => m.categoria))];

  // Tipo explícito: áreas não têm area_id, linhas e equipamentos têm.
  // Sem isso o TypeScript infere uma união e o `'area_id' in p` não
  // consegue estreitar o tipo na hora de ler o valor.
  type Pendente = {
    id: number;
    nome: string;
    tabela: string;
    rot: string;
    area_id?: number | null;
  };

  const pendentes: Pendente[] = [
    ...(areas.data ?? []).filter((x) => x.revisao === 'pendente')
      .map((x) => ({ id: x.id, nome: x.nome, tabela: 'areas', rot: 'Área' })),
    ...(linhas.data ?? []).filter((x) => x.revisao === 'pendente')
      .map((x) => ({ id: x.id, nome: x.nome, area_id: x.area_id, tabela: 'linhas', rot: 'Linha' })),
    ...(equipamentos.data ?? []).filter((x) => x.revisao === 'pendente')
      .map((x) => ({ id: x.id, nome: x.nome, area_id: x.area_id, tabela: 'equipamentos', rot: 'Equipamento' })),
  ];

  const Chip = ({ t, r }: { t: string; r: Registro }) => (
    <form action={alternarAtivo} style={{ display: 'inline' }}>
      <input type="hidden" name="tabela" value={t} />
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="ativar" value={r.ativo === false ? 'sim' : 'nao'} />
      <button type="submit"
              className={r.revisao === 'pendente' ? 'selo am' : r.ativo === false ? 'selo' : 'selo vd'}
              style={{ cursor: 'pointer', opacity: r.ativo === false ? 0.55 : 1 }}
              title={r.ativo === false ? 'Clique para reativar' : 'Clique para desativar'}>
        {r.nome}{r.ativo === false ? ' · inativo' : ''}
      </button>
    </form>
  );

  return (
    <>
      <div className="aviso-nota">
        <b>Desativar, não excluir.</b> Os atendimentos apontam para o cadastro — apagar um
        equipamento quebraria o histórico dele. Clicar num item abaixo alterna entre ativo e
        inativo: o inativo some das listas do apontamento e mantém tudo que já foi registrado.
      </div>

      {!!pendentes.length && (
        <div className="cartao">
          <h2>Aguardando revisão <span className="selo al">{pendentes.length}</span></h2>
          <p className="cap">Itens criados durante o apontamento, direto do chão de fábrica</p>
          {pendentes.map((p) => (
            <div key={`${p.tabela}-${p.id}`}
                 style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          gap: 12, padding: '10px 0', borderBottom: '1px solid var(--borda2)' }}>
              <div>
                <b style={{ fontWeight: 600 }}>{p.nome}</b>
                <div style={{ fontSize: 11.5, color: 'var(--tinta2)' }}>
                  {p.rot}
                  {p.area_id ? ` · ${nomeArea.get(p.area_id) ?? ''}` : ''}
                </div>
              </div>
              <form action={aprovarItem}>
                <input type="hidden" name="tabela" value={p.tabela} />
                <input type="hidden" name="id" value={p.id} />
                <button className="btn min pri" type="submit">Aprovar</button>
              </form>
            </div>
          ))}
        </div>
      )}

      <FormLinha areas={listaAreas.filter((a) => a.ativo !== false)} />
      <FormEquipamento areas={listaAreas.filter((a) => a.ativo !== false)} linhas={listaLinhas} />
      <FormItem categorias={categorias} />

      <div className="cartao">
        <h2>Linhas cadastradas</h2>
        <p className="cap">{listaLinhas.length} no total, agrupadas por área</p>
        {listaAreas.map((a) => {
          const dela = listaLinhas.filter((l) => l.area_id === a.id);
          if (!dela.length) return null;
          return (
            <div key={a.id} style={{ marginBottom: 14 }}>
              <div className="lbl" style={{ marginBottom: 7 }}>{a.nome} · {dela.length}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {dela.map((l) => <Chip key={l.id} t="linhas" r={l as Registro} />)}
              </div>
            </div>
          );
        })}
      </div>

      <div className="cartao">
        <h2>Equipamentos cadastrados</h2>
        <p className="cap">{(equipamentos.data ?? []).length} no total</p>
        <div className="tabela-caixa" style={{ marginBottom: 0 }}>
          <table>
            <thead>
              <tr><th>Equipamento</th><th>Área</th><th>Linha</th><th>TAG</th>
                  <th>Criticidade</th><th>Situação</th></tr>
            </thead>
            <tbody>
              {(equipamentos.data ?? []).map((e) => (
                <tr key={e.id} style={{ opacity: e.ativo === false ? 0.5 : 1 }}>
                  <td><b style={{ fontWeight: 600 }}>{e.nome}</b></td>
                  <td>{nomeArea.get(e.area_id) ?? '—'}</td>
                  <td>{e.linha_id ? nomeLinha.get(e.linha_id) ?? '—' : '—'}</td>
                  <td className="mono">{e.tag ?? '—'}</td>
                  <td className="mono">{e.criticidade}</td>
                  <td>
                    <form action={alternarAtivo}>
                      <input type="hidden" name="tabela" value="equipamentos" />
                      <input type="hidden" name="id" value={e.id} />
                      <input type="hidden" name="ativar" value={e.ativo === false ? 'sim' : 'nao'} />
                      <button className={e.ativo === false ? 'btn min' : 'btn min perigo'} type="submit">
                        {e.ativo === false ? 'Reativar' : 'Desativar'}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="cartao">
        <h2>Demais cadastros</h2>
        <p className="cap">Clique num item para ativar ou desativar</p>

        <div style={{ marginBottom: 16 }}>
          <div className="lbl" style={{ marginBottom: 8 }}>Técnicos · {(tecnicos.data ?? []).length}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {(tecnicos.data ?? []).map((t) => <Chip key={t.id} t="tecnicos" r={t as Registro} />)}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div className="lbl" style={{ marginBottom: 8 }}>Áreas · {listaAreas.length}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {listaAreas.map((a) => <Chip key={a.id} t="areas" r={a as Registro} />)}
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <div className="lbl" style={{ marginBottom: 8 }}>Tipos de atividade · {(tipos.data ?? []).length}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {(tipos.data ?? []).map((t) => <Chip key={t.id} t="tipos_atividade" r={t as Registro} />)}
          </div>
        </div>

        {categorias.map((c) => (
          <div key={c} style={{ marginBottom: 14 }}>
            <div className="lbl" style={{ marginBottom: 7 }}>Modos · {c}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {listaModos.filter((m) => m.categoria === c).map((m) => (
                <span key={m.id} className="selo">{m.nome}</span>
              ))}
            </div>
          </div>
        ))}

        <div style={{ marginBottom: 16 }}>
          <div className="lbl" style={{ marginBottom: 8 }}>Causas · {(causas.data ?? []).length}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {(causas.data ?? []).map((c) => <span key={c.id} className="selo">{c.nome}</span>)}
          </div>
        </div>

        <div>
          <div className="lbl" style={{ marginBottom: 8 }}>Ações · {(acoes.data ?? []).length}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {(acoes.data ?? []).map((a) => <span key={a.id} className="selo">{a.nome}</span>)}
          </div>
        </div>
      </div>
    </>
  );
}
