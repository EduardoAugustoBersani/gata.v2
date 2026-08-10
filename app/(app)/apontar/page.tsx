import { clienteServidor } from '@/lib/supabase/servidor';
import type { Cadastros } from '@/lib/tipos';
import Formulario from './formulario';

export const metadata = { title: 'Apontar · GATA' };
export const dynamic = 'force-dynamic';

export default async function Apontar() {
  const supabase = await clienteServidor();

  // Itens 'fundido' saem das listas: foram absorvidos por outro
  // cadastro na revisão e não devem receber apontamento novo.
  const [tecnicos, areas, linhas, equipamentos, tipos, modos, causas, acoes] = await Promise.all([
    supabase.from('tecnicos').select('id, nome, ativo').eq('ativo', true).order('nome'),
    supabase.from('areas').select('id, nome, revisao').eq('ativo', true).neq('revisao', 'fundido').order('ordem'),
    supabase.from('linhas').select('id, area_id, nome, revisao').eq('ativo', true).neq('revisao', 'fundido').order('nome'),
    supabase.from('equipamentos').select('id, area_id, linha_id, nome, criticidade, revisao').eq('ativo', true).neq('revisao', 'fundido').order('nome'),
    supabase.from('tipos_atividade').select('id, nome, cor, emergencia, exige_os').eq('ativo', true).order('ordem'),
    supabase.from('modos_falha').select('id, categoria, nome').eq('ativo', true).order('categoria').order('nome'),
    supabase.from('causas_falha').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('acoes_manutencao').select('id, nome').eq('ativo', true).order('nome'),
  ]);

  const cad: Cadastros = {
    tecnicos: tecnicos.data ?? [],
    areas: areas.data ?? [],
    linhas: linhas.data ?? [],
    equipamentos: equipamentos.data ?? [],
    tipos: tipos.data ?? [],
    modos: modos.data ?? [],
    causas: causas.data ?? [],
    acoes: acoes.data ?? [],
  };

  if (!cad.tecnicos.length) {
    return (
      <div className="aviso-nota">
        <b>Nenhum técnico cadastrado.</b> Rode <code>supabase/02_seed.sql</code> no SQL Editor
        antes de usar o formulário — sem a lista de pessoas não há como registrar quem apontou.
      </div>
    );
  }

  return <Formulario cad={cad} />;
}
