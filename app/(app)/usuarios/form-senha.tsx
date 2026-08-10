'use client';

import { useActionState, useState } from 'react';
import { trocarSenha, type Retorno } from './acoes';

export default function FormSenha({ id, email }: { id: string; email: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao] = useActionState<Retorno | null, FormData>(trocarSenha, null);

  if (!aberto) {
    return (
      <button className="btn min" type="button" onClick={() => setAberto(true)}>
        Trocar
      </button>
    );
  }

  return (
    <form action={acao} style={{ display: 'grid', gap: 6, minWidth: 190 }}>
      <input type="hidden" name="id" value={id} />
      <input name="senha" type="text" required minLength={10}
             placeholder="nova senha" autoComplete="off"
             aria-label={`Nova senha de ${email}`}
             style={{ padding: '5px 8px', fontSize: 12 }} />
      <div style={{ display: 'flex', gap: 5 }}>
        <button className="btn min pri" type="submit">Salvar</button>
        <button className="btn min" type="button" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
      {estado && (
        <span style={{ fontSize: 11, color: estado.ok ? 'var(--verde)' : 'var(--vermelho)' }}>
          {estado.mensagem}
        </span>
      )}
    </form>
  );
}
