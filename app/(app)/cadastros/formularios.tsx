'use client';

import { useActionState, useMemo, useState } from 'react';
import { useFormStatus } from 'react-dom';
import type { Area, Linha } from '@/lib/tipos';
import { criarLinha, criarEquipamento, criarItem, type Retorno } from './acoes';

function Enviar({ rotulo }: { rotulo: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn pri" type="submit" disabled={pending}>
      {pending ? 'Salvando…' : rotulo}
    </button>
  );
}

function Recado({ estado }: { estado: Retorno | null }) {
  if (!estado) return null;
  return <div className={estado.ok ? 'aviso-ok' : 'aviso-erro'}>{estado.mensagem}</div>;
}

/* ══ LINHA ══════════════════════════════════════════════════════ */
export function FormLinha({ areas }: { areas: Area[] }) {
  const [estado, acao] = useActionState<Retorno | null, FormData>(criarLinha, null);

  return (
    <form className="cartao" action={acao}>
      <h2>Adicionar linha</h2>
      <p className="cap">Linhas pertencem a uma área e agrupam os equipamentos.</p>
      <Recado estado={estado} />

      <div className="grade">
        <div className="campo">
          <label className="lbl req" htmlFor="linha-area">Área</label>
          <select id="linha-area" name="area_id" required defaultValue="">
            <option value="">Selecione…</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </div>
        <div className="campo">
          <label className="lbl req" htmlFor="linha-nome">Nome da linha</label>
          <input id="linha-nome" name="nome" type="text" required maxLength={60}
                 placeholder="Ex.: Evo_7" />
        </div>
        <div className="campo" style={{ display: 'flex', alignItems: 'flex-end' }}>
          <Enviar rotulo="Adicionar linha" />
        </div>
      </div>
    </form>
  );
}

/* ══ EQUIPAMENTO ════════════════════════════════════════════════ */
export function FormEquipamento({ areas, linhas }: { areas: Area[]; linhas: Linha[] }) {
  const [estado, acao] = useActionState<Retorno | null, FormData>(criarEquipamento, null);
  const [areaId, setAreaId] = useState('');

  const linhasDaArea = useMemo(
    () => linhas.filter((l) => String(l.area_id) === areaId),
    [linhas, areaId],
  );

  return (
    <form className="cartao" action={acao}>
      <h2>Adicionar equipamento</h2>
      <p className="cap">
        A linha é opcional — equipamento de uso geral (bancada, rede) fica só na área.
      </p>
      <Recado estado={estado} />

      <div className="grade q4">
        <div className="campo">
          <label className="lbl req" htmlFor="eq-area">Área</label>
          <select id="eq-area" name="area_id" required value={areaId}
                  onChange={(e) => setAreaId(e.target.value)}>
            <option value="">Selecione…</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </div>

        <div className="campo">
          <label className="lbl" htmlFor="eq-linha">Linha</label>
          <select id="eq-linha" name="linha_id" defaultValue="" disabled={!areaId}>
            <option value="">— sem linha específica —</option>
            {linhasDaArea.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
          </select>
          {!areaId && <p className="dica">Escolha a área primeiro.</p>}
        </div>

        <div className="campo">
          <label className="lbl req" htmlFor="eq-nome">Nome do equipamento</label>
          <input id="eq-nome" name="nome" type="text" required maxLength={60}
                 placeholder="Ex.: Detector de metal" />
        </div>

        <div className="campo">
          <label className="lbl" htmlFor="eq-tag">TAG</label>
          <input id="eq-tag" name="tag" type="text" maxLength={20} placeholder="Ex.: TT-501" />
          <p className="dica">Identificação do instrumento, se houver.</p>
        </div>

        <div className="campo">
          <label className="lbl" htmlFor="eq-crit">Criticidade</label>
          <select id="eq-crit" name="criticidade" defaultValue="2">
            <option value="1">1 · derruba a linha</option>
            <option value="2">2 · média</option>
            <option value="3">3 · baixa</option>
          </select>
          <p className="dica">Usada para priorizar o Pareto de falhas.</p>
        </div>
      </div>

      <div className="acoes" style={{ marginTop: 16 }}>
        <Enviar rotulo="Adicionar equipamento" />
      </div>
    </form>
  );
}

/* ══ DEMAIS ITENS ═══════════════════════════════════════════════ */
export function FormItem({ categorias }: { categorias: string[] }) {
  const [estado, acao] = useActionState<Retorno | null, FormData>(criarItem, null);
  const [tipo, setTipo] = useState('tecnico');

  return (
    <form className="cartao" action={acao}>
      <h2>Outros cadastros</h2>
      <p className="cap">Técnicos, áreas, tipos de atividade e taxonomia de falha.</p>
      <Recado estado={estado} />

      <div className="grade q4">
        <div className="campo">
          <label className="lbl req" htmlFor="it-tipo">O que cadastrar</label>
          <select id="it-tipo" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="tecnico">Técnico</option>
            <option value="area">Área</option>
            <option value="tipo">Tipo de atividade</option>
            <option value="modo">Modo de falha</option>
            <option value="causa">Causa de falha</option>
            <option value="acao">Ação de manutenção</option>
          </select>
        </div>

        <div className="campo">
          <label className="lbl req" htmlFor="it-nome">Nome</label>
          <input id="it-nome" name="nome" type="text" required maxLength={60} />
        </div>

        {tipo === 'tecnico' && (
          <div className="campo">
            <label className="lbl" htmlFor="it-matricula">Matrícula</label>
            <input id="it-matricula" name="matricula" type="text" maxLength={20} />
          </div>
        )}

        {tipo === 'modo' && (
          <div className="campo">
            <label className="lbl" htmlFor="it-cat">Categoria</label>
            <select id="it-cat" name="categoria" defaultValue="Outros">
              {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}

        {tipo === 'tipo' && (
          <>
            <div className="campo">
              <label className="lbl" htmlFor="it-emerg">Conta como emergencial</label>
              <select id="it-emerg" name="emergencia" defaultValue="nao">
                <option value="nao">Não</option>
                <option value="sim">Sim</option>
              </select>
              <p className="dica">Entra no indicador de não programado.</p>
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="it-os">Exige número de OS</label>
              <select id="it-os" name="exige_os" defaultValue="nao">
                <option value="nao">Não</option>
                <option value="sim">Sim</option>
              </select>
            </div>
          </>
        )}
      </div>

      <div className="acoes" style={{ marginTop: 16 }}>
        <Enviar rotulo="Cadastrar" />
      </div>
    </form>
  );
}
