'use client';

import { useActionState, useEffect, useMemo, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import LinhaTempo from '@/componentes/LinhaTempo';
import { agoraHM, dataCurta, duracao, hojeISO } from '@/lib/tempo';
import type { Cadastros } from '@/lib/tipos';
import {
  salvarAtendimento, criarCadastro, buscarReincidencia, historicoEquipamento,
  type Resultado,
} from './acoes';

type Historico = Awaited<ReturnType<typeof historicoEquipamento>>;
type Reincidencia = Awaited<ReturnType<typeof buscarReincidencia>>;

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button className="btn pri" type="submit" disabled={pending}>
      {pending ? 'Salvando…' : 'Salvar apontamento'}
    </button>
  );
}

export default function Formulario({ cad }: { cad: Cadastros }) {
  const [estado, acao] = useActionState<Resultado | null, FormData>(salvarAtendimento, null);
  const [, iniciarTransicao] = useTransition();

  const [data, setData] = useState(hojeISO());
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [parou, setParou] = useState<'' | 'sim' | 'nao'>('');
  const [parada, setParada] = useState('');
  const [retomada, setRetomada] = useState('');

  const [areaId, setAreaId] = useState('');
  const [linhaId, setLinhaId] = useState('');
  const [equipId, setEquipId] = useState('');
  const [modoId, setModoId] = useState('');
  const [tipoId, setTipoId] = useState('');
  const [acompanhantes, setAcompanhantes] = useState<string[]>([]);

  const [historico, setHistorico] = useState<Historico>([]);
  const [reinc, setReinc] = useState<Reincidencia>(null);
  const [avisoCadastro, setAvisoCadastro] = useState<string | null>(null);

  // Listas em cascata: área → linha → equipamento.
  const linhas = useMemo(
    () => cad.linhas.filter((l) => String(l.area_id) === areaId),
    [cad.linhas, areaId],
  );
  const equipamentos = useMemo(
    () => cad.equipamentos.filter((e) => String(e.area_id) === areaId),
    [cad.equipamentos, areaId],
  );
  const categorias = useMemo(
    () => [...new Set(cad.modos.map((m) => m.categoria))],
    [cad.modos],
  );
  const tipoSel = cad.tipos.find((t) => String(t.id) === tipoId);

  useEffect(() => { setLinhaId(''); setEquipId(''); }, [areaId]);

  // Histórico do equipamento antes de o técnico escrever qualquer coisa.
  useEffect(() => {
    if (!equipId) { setHistorico([]); return; }
    let vivo = true;
    historicoEquipamento(Number(equipId)).then((h) => { if (vivo) setHistorico(h); });
    return () => { vivo = false; };
  }, [equipId]);

  // Reincidência: mesmo equipamento, mesmo modo, últimos 30 dias.
  useEffect(() => {
    if (!equipId || !modoId) { setReinc(null); return; }
    let vivo = true;
    buscarReincidencia(Number(equipId), Number(modoId)).then((r) => { if (vivo) setReinc(r); });
    return () => { vivo = false; };
  }, [equipId, modoId]);

  // Limpa o formulário depois de salvar.
  useEffect(() => {
    if (!estado?.ok) return;
    setInicio(''); setFim(''); setParou(''); setParada(''); setRetomada('');
    setLinhaId(''); setEquipId(''); setModoId(''); setAcompanhantes([]);
    setHistorico([]); setReinc(null);
    const f = document.getElementById('form-apontar') as HTMLFormElement | null;
    f?.reset();
    setData(hojeISO());
  }, [estado]);

  async function cadastrarRapido(
    tabela: 'areas' | 'linhas' | 'equipamentos',
    rotulo: string,
  ) {
    const nome = window.prompt(`Novo ${rotulo}:`);
    if (!nome) return;
    iniciarTransicao(async () => {
      const r = await criarCadastro(tabela, {
        nome,
        area_id: Number(areaId) || undefined,
        linha_id: Number(linhaId) || null,
      });
      setAvisoCadastro(r.mensagem);
      if (r.ok && r.id) {
        // Recarrega para o item aparecer nas listas vindas do servidor.
        window.location.reload();
      }
    });
  }

  const equipSel = cad.equipamentos.find((e) => String(e.id) === equipId);
  const paradas = historico.map((h) => h.tempo_parada_min).filter((v): v is number => v != null);
  const mttr = paradas.length
    ? Math.round(paradas.reduce((a, b) => a + b, 0) / paradas.length)
    : null;

  return (
    <form id="form-apontar" action={acao}>
      {estado && (
        <div className={estado.ok ? 'aviso-ok' : 'aviso-erro'}>
          {estado.ok ? <><b>{estado.protocolo}</b> — {estado.mensagem}</> : estado.mensagem}
        </div>
      )}
      {avisoCadastro && <div className="aviso-ok">{avisoCadastro}</div>}

      <div className="cartao">
        <h2>Registrar atendimento</h2>
        <p className="cap">
          Campos com <span style={{ color: 'var(--vermelho)' }}>*</span> são obrigatórios.
        </p>

        {/* ── 1 ── */}
        <fieldset>
          <legend>1 · Onde e o quê</legend>
          <div className="grade q4">
            <div className="campo">
              <label className="lbl req" htmlFor="data">Data</label>
              <input id="data" name="data" type="date" required max={hojeISO()}
                     value={data} onChange={(e) => setData(e.target.value)} />
            </div>

            <div className="campo">
              <label className="lbl req" htmlFor="tipo_id">Tipo de atividade</label>
              <select id="tipo_id" name="tipo_id" required
                      value={tipoId} onChange={(e) => setTipoId(e.target.value)}>
                <option value="">Selecione…</option>
                {cad.tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </div>

            <div className="campo">
              <label className="lbl req" htmlFor="area_id">Área</label>
              <div className="com-botao">
                <select id="area_id" name="area_id" required
                        value={areaId} onChange={(e) => setAreaId(e.target.value)}>
                  <option value="">Selecione…</option>
                  {cad.areas.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </select>
                <button className="btn min" type="button" title="Cadastrar nova área"
                        onClick={() => cadastrarRapido('areas', 'área')}>+</button>
              </div>
            </div>

            <div className="campo">
              <label className="lbl" htmlFor="linha_id">Linha</label>
              <div className="com-botao">
                <select id="linha_id" name="linha_id" disabled={!areaId}
                        value={linhaId} onChange={(e) => setLinhaId(e.target.value)}>
                  <option value="">—</option>
                  {linhas.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
                </select>
                <button className="btn min" type="button" disabled={!areaId}
                        title="Cadastrar nova linha"
                        onClick={() => cadastrarRapido('linhas', 'linha')}>+</button>
              </div>
            </div>

            <div className="campo">
              <label className="lbl" htmlFor="equipamento_id">Equipamento</label>
              <div className="com-botao">
                <select id="equipamento_id" name="equipamento_id" disabled={!areaId}
                        value={equipId} onChange={(e) => setEquipId(e.target.value)}>
                  <option value="">—</option>
                  {equipamentos.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
                </select>
                <button className="btn min" type="button" disabled={!areaId}
                        title="Cadastrar novo equipamento"
                        onClick={() => cadastrarRapido('equipamentos', 'equipamento')}>+</button>
              </div>
            </div>
          </div>

          {equipSel && historico.length > 0 && (
            <div className="aviso-info" style={{ marginTop: 12 }}>
              <b>{equipSel.nome}</b> — {historico.length} atendimento
              {historico.length > 1 ? 's' : ''} nos últimos 180 dias
              {mttr != null && <>, MTTR {duracao(mttr)}</>}. Último em{' '}
              {dataCurta(historico[0].data)}: <i>{historico[0].sintoma}</i> ({historico[0].protocolo}).
            </div>
          )}

          <div className="campo" style={{ marginTop: 14 }}>
            <label className="lbl req" htmlFor="sintoma">Sintoma relatado</label>
            <input id="sintoma" name="sintoma" type="text" required maxLength={140}
                   placeholder="Ex.: ensacadora travando após detectar metal" />
          </div>
        </fieldset>

        {/* ── 2 ── */}
        <fieldset>
          <legend>2 · Tempo de atividade — quanto o técnico ficou no chamado</legend>
          <div className="grade">
            <div className="campo">
              <label className="lbl req" htmlFor="inicio">Cheguei / comecei</label>
              <div className="com-botao">
                <input id="inicio" name="inicio" type="time" required
                       value={inicio} onChange={(e) => setInicio(e.target.value)} />
                <button className="btn min" type="button"
                        onClick={() => setInicio(agoraHM())}>Agora</button>
              </div>
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="fim">Encerrei</label>
              <div className="com-botao">
                <input id="fim" name="fim" type="time"
                       value={fim} onChange={(e) => setFim(e.target.value)} />
                <button className="btn min" type="button"
                        onClick={() => setFim(agoraHM())}>Agora</button>
              </div>
              <p className="dica">Em branco = atendimento em curso.</p>
            </div>
          </div>
        </fieldset>

        {/* ── 3 ── */}
        <fieldset>
          <legend>3 · Tempo de máquina parada — quanto a produção ficou fora</legend>
          <div className="grade">
            <div className="campo">
              <span className="lbl req">A máquina parou?</span>
              <div className="radios" style={{ marginTop: 6 }}>
                <label>
                  <input type="radio" name="parou" value="sim" checked={parou === 'sim'}
                         onChange={() => { setParou('sim'); if (!parada && inicio) setParada(inicio); }} />
                  <span>Sim</span>
                </label>
                <label>
                  <input type="radio" name="parou" value="nao" checked={parou === 'nao'}
                         onChange={() => { setParou('nao'); setParada(''); setRetomada(''); }} />
                  <span>Não</span>
                </label>
              </div>
            </div>

            {parou === 'sim' && (
              <>
                <div className="campo">
                  <label className="lbl req" htmlFor="parada">Máquina parou às</label>
                  <div className="com-botao">
                    <input id="parada" name="parada" type="time" required
                           value={parada} onChange={(e) => setParada(e.target.value)} />
                    <button className="btn min" type="button"
                            onClick={() => setParada(agoraHM())}>Agora</button>
                  </div>
                </div>
                <div className="campo">
                  <label className="lbl" htmlFor="retomada">Voltou a produzir às</label>
                  <div className="com-botao">
                    <input id="retomada" name="retomada" type="time"
                           value={retomada} onChange={(e) => setRetomada(e.target.value)} />
                    <button className="btn min" type="button"
                            onClick={() => setRetomada(agoraHM())}>Agora</button>
                  </div>
                  <p className="dica">Em branco = ainda parada.</p>
                </div>
                <div className="campo">
                  <label className="lbl req" htmlFor="sistema_parada">Parada lançada em</label>
                  <select id="sistema_parada" name="sistema_parada" required defaultValue="">
                    <option value="">Selecione…</option>
                    <option value="pcfactory">PC Factory</option>
                    <option value="prodwin">Prodwin</option>
                    <option value="pendente">Ainda não lancei</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="tl" style={{ marginTop: 14 }}>
            <LinhaTempo m={{
              inicio, fim, parou: parou === 'sim', parada, retomada,
              qtdTecnicos: acompanhantes.length + 1,
            }} />
          </div>
        </fieldset>

        {/* ── 4 ── */}
        <fieldset>
          <legend>4 · Diagnóstico — o que vira histórico do equipamento</legend>
          <div className="grade q4">
            <div className="campo">
              <label className="lbl" htmlFor="modo_id">Modo de falha</label>
              <select id="modo_id" name="modo_id"
                      value={modoId} onChange={(e) => setModoId(e.target.value)}>
                <option value="">Selecione…</option>
                {categorias.map((c) => (
                  <optgroup key={c} label={c}>
                    {cad.modos.filter((m) => m.categoria === c).map((m) => (
                      <option key={m.id} value={m.id}>{m.nome}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <p className="dica">O que a máquina fez de errado.</p>
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="causa_id">Causa</label>
              <select id="causa_id" name="causa_id" defaultValue="">
                <option value="">Não identificada</option>
                {cad.causas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              <p className="dica">Por que fez.</p>
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="acao_id">Ação executada</label>
              <select id="acao_id" name="acao_id" defaultValue="">
                <option value="">Selecione…</option>
                {cad.acoes.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
              </select>
              <p className="dica">O que você fez.</p>
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="componente">Componente atuado</label>
              <input id="componente" name="componente" type="text" maxLength={60}
                     placeholder="Ex.: sensor indutivo M12" />
            </div>
          </div>

          {reinc && (
            <div className="aviso-nota" style={{ marginTop: 12 }}>
              <b>Reincidência detectada.</b> Este mesmo modo de falha já ocorreu neste
              equipamento há {reinc.dias} dia{reinc.dias !== 1 ? 's' : ''} ({reinc.protocolo} —{' '}
              {reinc.sintoma}). O registro será vinculado ao anterior e o par entra no
              indicador de reincidência da área.
              <input type="hidden" name="reincidencia_de" value={reinc.id} />
            </div>
          )}

          <div className="campo" style={{ marginTop: 14 }}>
            <label className="lbl" htmlFor="descricao">Relato complementar</label>
            <textarea id="descricao" name="descricao" maxLength={500}
                      placeholder="Detalhe do que foi feito, parâmetros alterados, orientação deixada…" />
          </div>
        </fieldset>

        {/* ── 5 ── */}
        <fieldset>
          <legend>5 · OS, pendência e equipe</legend>
          <div className="grade q4">
            <div className="campo">
              <label className={tipoSel?.exige_os ? 'lbl req' : 'lbl'} htmlFor="os">Nº da OS</label>
              <input id="os" name="os" type="text" inputMode="numeric" maxLength={12}
                     placeholder={tipoSel?.exige_os ? 'obrigatório para este tipo' : '2812440'} />
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="status">Situação da OS</label>
              <select id="status" name="status" defaultValue="sem_os">
                <option value="sem_os">Sem OS</option>
                <option value="aberta">Aberta</option>
                <option value="em_andamento">Em andamento</option>
                <option value="aguardando_pcm">Aguardando PCM</option>
                <option value="fechada">Fechada</option>
              </select>
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="tecnicos">Quem atendeu junto</label>
              <select id="tecnicos" name="tecnicos" multiple size={3}
                      value={acompanhantes}
                      onChange={(e) =>
                        setAcompanhantes([...e.target.selectedOptions].map((o) => o.value))}>
                {cad.tecnicos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
              <p className="dica">Um registro, vários responsáveis — sem contar hora em dobro.</p>
            </div>
          </div>

          <div className="grade" style={{ marginTop: 14 }}>
            <div className="campo">
              <label className="lbl" htmlFor="pendencia">Pendência deixada</label>
              <input id="pendencia" name="pendencia" type="text" maxLength={160}
                     placeholder="Ex.: aguardando sensor reserva" />
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="pendencia_responsavel">Responsável</label>
              <select id="pendencia_responsavel" name="pendencia_responsavel" defaultValue="">
                <option value="">Quem está apontando</option>
                {cad.tecnicos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </div>
            <div className="campo">
              <label className="lbl" htmlFor="pendencia_prazo">Prazo</label>
              <input id="pendencia_prazo" name="pendencia_prazo" type="date" />
            </div>
          </div>
        </fieldset>

        <div className="acoes">
          <button className="btn" type="reset">Limpar</button>
          <Botao />
        </div>
      </div>
    </form>
  );
}
