# GATA — Gestão de Atividades do Time de Automação

Next.js 15 + Supabase. Substitui a planilha `Apontamento_atividades_TA`.

O que muda em relação à planilha:

- **Tempo de atividade e tempo de máquina parada são campos separados.** Daí saem
  tempo de resposta, MTTR e MTBF — nenhum deles calculável hoje, porque a planilha
  tem uma coluna de duração só.
- **Listas fechadas** para área, linha e equipamento. Hoje "área" tem 23 grafias
  para 8 áreas reais.
- **Um registro, N técnicos.** A planilha copia a linha inteira por técnico e conta
  as horas em dobro quando dois atendem juntos.
- **Taxonomia de falha** (modo → causa → ação → componente) e detecção automática
  de reincidência.
- **Pendência é registro**, com responsável, prazo e desfecho obrigatório.
- **Trilha de auditoria** de toda alteração, em `log_alteracoes`.

---

## 1. Supabase

Crie o projeto na região **South America (São Paulo)**.

No **SQL Editor**, rode nesta ordem:

1. `supabase/01_esquema.sql`
2. `supabase/02_seed.sql`
3. `supabase/03_admin.sql` — **só depois de criar a conta abaixo**

Ajuste a lista de técnicos no seed antes de rodar, ou depois pela aba Cadastros.

### Criar a conta do time

**Authentication → Providers → Email**: desmarque *Enable sign ups*. Sem isso
qualquer pessoa com o endereço do projeto cria conta sozinha.

**Authentication → Users → Add user → Create new user**:

- E-mail: `ta.do@premierpet.com.br`
- Senha: a que vocês definiram
- Marque *Auto Confirm User*
- Em *User Metadata*:

```json
{ "nome": "Time de Automação", "papel": "coordenador" }
```

O trigger `trg_novo_usuario` cria o perfil automaticamente. Agora rode
`supabase/03_admin.sql`, que promove esta conta a **administradora** — é ela que
vai cadastrar as demais pelo próprio sistema. O script termina com um `select`
de conferência: se vier vazio, a conta não foi criada ainda.

> A senha é digitada aqui, no painel do Supabase, e em nenhum outro lugar.
> Não existe nem deve existir no código ou no repositório: qualquer coisa
> commitada fica no histórico do Git para sempre, mesmo depois de removida.
> Se a senha atual já circulou por e-mail ou chat, troque-a por aqui antes de
> liberar o acesso ao time.

### Conferir o RLS

No **Table Editor**, nenhuma tabela pode aparecer marcada como *Unrestricted*.
A `anon key` roda no navegador — sem RLS, qualquer pessoa lê a base pela API
REST sem sequer fazer login. O `01_esquema.sql` já configura tudo; esta é só a
conferência.

---

## 2. Rodar local

```bash
npm install
cp .env.local.example .env.local
```

Preencha `.env.local` com os valores de **Project Settings → API**:

```
NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
```

### Sobre a service_role key

A terceira variável é necessária porque criar usuário e trocar senha exigem a
Admin API do Supabase — o cliente comum não tem essa permissão, e isso é
proposital.

Ela **ignora todo o RLS**. Três proteções no código:

- **Sem prefixo `NEXT_PUBLIC_`.** Com o prefixo, o Next embutiria a chave no
  bundle do navegador e qualquer visitante teria acesso total ao banco. Nunca
  adicione o prefixo.
- **`import 'server-only'`** em `lib/supabase/admin.ts`: se algum Client
  Component importar esse arquivo por engano, o build quebra em vez de vazar.
- **`exigirAdmin()`** em toda ação que usa o cliente admin. Sem RLS para
  segurar, a checagem de permissão passa a ser responsabilidade da aplicação.

Na Vercel, cadastre-a em *Environment Variables* como **Sensitive**.

```bash
npm run dev
```

Abre em `http://localhost:3000`.

---

## 3. Vercel

```bash
git init && git add . && git commit -m "apontamento TA"
git remote add origin git@github.com:SUA-ORG/apontamento-ta.git
git push -u origin main
```

Na Vercel: **Add New → Project**, importe o repositório. Em *Environment
Variables*, repita as duas variáveis do `.env.local` para **Production**,
**Preview** e **Development**. Deploy.

Depois do primeiro deploy, volte ao Supabase em **Authentication → URL
Configuration**:

- *Site URL*: `https://seu-projeto.vercel.app`
- *Redirect URLs*: adicione também `https://*-sua-org.vercel.app/**`

Sem isso, links de autenticação apontam para `localhost`.

---

## 4. Usuários e papéis

A conta `ta.do@premierpet.com.br` é administradora. Ela vê a aba **Usuários**,
onde cria contas com e-mail e senha, troca senha de qualquer pessoa, muda papéis
e bloqueia acesso.

| Papel | Aponta | Consulta | Cadastra | Gerencia usuários |
|---|---|---|---|---|
| Operação | sim | sim | durante o apontamento | não |
| Coordenador | sim | sim | sim | não |
| Somente leitura | não | sim | não | não |
| Administrador | sim | sim | sim | sim |

Duas travas que valem conhecer: ninguém bloqueia a própria conta, e o sistema
não deixa remover o último administrador ativo — sem isso, um clique errado
tranca todo mundo para fora da gestão.

Contas são **bloqueadas, nunca excluídas**. Os registros gravados apontam para o
perfil; excluir quebraria o histórico. Bloquear encerra o acesso e preserva a
trilha.

As senhas ficam em `auth.users` com hash bcrypt. Nem a tela nem o banco
conseguem exibir a senha de alguém — só substituí-la. Ao criar uma conta,
entregue a senha pessoalmente e peça a troca no primeiro acesso.

---

## 5. Sobre a conta única

O time inteiro entra com um login só. Isso tem uma consequência que vale
entender antes de rodar:

**Quem apontou não pode vir do usuário autenticado** — seria sempre o mesmo
nome. Por isso o esquema separa `auth.users` (quem pode entrar) de `tecnicos`
(quem executou). O seletor **"Apontando como"** no topo da tela grava a escolha
num cookie de um ano, e cada registro guarda a pessoa em `apontado_por`.

O que se perde com a conta compartilhada, e não dá para contornar por software:

- Não há como provar quem digitou o quê. `log_alteracoes` registra a conta, e a
  conta é a mesma para todos.
- Uma troca de senha exige avisar o time inteiro.
- Se alguém sai da empresa, a senha precisa ser trocada para todo mundo.

Para uso interno de uma equipe de seis pessoas isso costuma ser aceitável.
Quando quiserem migrar para uma conta por pessoa, o caminho já está aberto:
crie os usuários, preencha `tecnicos.usuario_id`, e troque o seletor por
`auth.uid()`. Nenhuma outra parte do esquema muda.

---

## 6. Estrutura

```
app/
  login/                  entrada (server action, sem senha no cliente)
  (app)/
    layout.tsx            valida sessão, monta navegação e seletor de técnico
    apontar/              formulário principal + server actions
    registros/            lista com filtros e indicadores
    pendencias/           em aberto, com resolução obrigatória
    equipamentos/         MTTR, MTBF, Pareto de falhas
    cadastros/            linhas, equipamentos e fila de revisão
    usuarios/             gestão de contas (só administrador)
  auth/sair/              logout
componentes/LinhaTempo    as duas barras de tempo no mesmo eixo
lib/tempo.ts              conversões de horário, virada de meia-noite
lib/supabase/             clientes de navegador, servidor, middleware e admin
middleware.ts             renova sessão e barra rotas privadas
supabase/                 esquema e carga inicial
```

### Detalhes de implementação

**Fuso.** O Postgres guarda `timestamptz` em UTC. São Paulo é UTC−3 o ano
inteiro desde 2019, então `lib/tempo.ts` usa deslocamento fixo. A coluna `data`
é derivada por trigger já convertida para o fuso local — é ela que os
agrupamentos usam, para o turno da noite não cair no dia seguinte.

**Virada de meia-noite.** Um chamado que começa 22:40 e termina 00:20 é tratado
em `resolverHorarios()`. A regra também vale para a parada: se a máquina parou
23:40 e o técnico chegou 00:15, a parada é registrada no dia anterior.

**Validação em dois lugares.** As regras estão nas server actions *e* como CHECK
no Postgres. O navegador é território do usuário; o banco é a última linha.

---

## 7. Próximos passos sugeridos

1. **Uma semana com dois técnicos apontando em paralelo com a planilha.** É o
   passo que quase todo mundo pula e o que mais evita retrabalho — campo que
   atrapalha no chão de fábrica aparece aqui, não depois.
2. Ajustar o formulário com o que a semana mostrar.
3. Migrar o histórico via `stage_atendimentos`. Carregue a duração antiga como
   tempo de **atividade** e deixe a parada nula: MTTR passa a valer a partir da
   virada. Reconstruir o passado geraria número inventado, e basta uma reunião
   para o indicador perder credibilidade.
4. PWA (`manifest.json` + ícone) para o técnico instalar o atalho no celular.
5. Rascunho offline em IndexedDB — o sinal na extrusão e no ensaque é ruim, e
   sem isso o apontamento se perde e o time volta para o papel.
