'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { criarUsuario, type Retorno } from './acoes';

function Enviar() {
  const { pending } = useFormStatus();
  return (
    <button className="btn pri" type="submit" disabled={pending}>
      {pending ? 'Criando…' : 'Criar conta'}
    </button>
  );
}

/** Gera uma senha forte e legível para ditar por telefone. */
function sugerirSenha() {
  const silabas = ['bra','tor','vel','mon','tra','lux','ner','pil','sar','duf','ram','tek'];
  const n = () => Math.floor(Math.random() * 90) + 10;
  const s = () => silabas[Math.floor(Math.random() * silabas.length)];
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  return `${cap(s())}${s()}-${n()}${s()}${n()}`;
}

export default function FormNovoUsuario() {
  const [estado, acao] = useActionState<Retorno | null, FormData>(criarUsuario, null);
  const [senha, setSenha] = useState('');
  const [visivel, setVisivel] = useState(false);

  return (
    <form className="cartao" action={acao}>
      <h2>Cadastrar novo usuário</h2>
      <p className="cap">A pessoa entra com este e-mail e senha. Você pode trocar o papel depois.</p>

      {estado && (
        <div className={estado.ok ? 'aviso-ok' : 'aviso-erro'}>{estado.mensagem}</div>
      )}

      <div className="grade q4">
        <div className="campo">
          <label className="lbl req" htmlFor="nome">Nome</label>
          <input id="nome" name="nome" type="text" required maxLength={60} placeholder="Caio Silva" />
        </div>

        <div className="campo">
          <label className="lbl req" htmlFor="email">E-mail</label>
          <input id="email" name="email" type="email" required placeholder="caio@premierpet.com.br" />
        </div>

        <div className="campo">
          <label className="lbl req" htmlFor="senha">Senha inicial</label>
          <div className="com-botao">
            <input id="senha" name="senha" type={visivel ? 'text' : 'password'} required
                   minLength={10} value={senha} onChange={(e) => setSenha(e.target.value)}
                   placeholder="mínimo 10 caracteres" autoComplete="new-password" />
            <button className="btn min" type="button" onClick={() => setVisivel((v) => !v)}
                    title={visivel ? 'Ocultar' : 'Mostrar'}>
              {visivel ? 'Ocultar' : 'Ver'}
            </button>
            <button className="btn min" type="button"
                    onClick={() => { setSenha(sugerirSenha()); setVisivel(true); }}>
              Gerar
            </button>
          </div>
          <p className="dica">Letras e números, 10 caracteres ou mais.</p>
        </div>

        <div className="campo">
          <label className="lbl req" htmlFor="papel">Papel</label>
          <select id="papel" name="papel" defaultValue="operacao">
            <option value="operacao">Operação — aponta e consulta</option>
            <option value="coordenador">Coordenador — aponta, consulta e cadastra</option>
            <option value="leitura">Somente leitura — só consulta</option>
            <option value="admin">Administrador — gerencia usuários</option>
          </select>
        </div>

        <div className="campo">
          <label className="lbl" htmlFor="criar_tecnico">Criar também como técnico</label>
          <select id="criar_tecnico" name="criar_tecnico" defaultValue="sim">
            <option value="sim">Sim — aparece em &ldquo;Apontando como&rdquo;</option>
            <option value="nao">Não — só acesso ao sistema</option>
          </select>
        </div>
      </div>

      <div className="acoes" style={{ marginTop: 16 }}>
        <Enviar />
      </div>
    </form>
  );
}
