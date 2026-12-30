import bcrypt from "bcryptjs";
import { Client } from "pg";
import {
  carregarAmbiente,
  decodificarEntradaRedefinicao,
  formatarFalhaRedefinicaoSegura,
  perguntarSenhaOculta,
  perguntarTexto,
  validarEmailAdmin,
  validarConfirmacaoSenhaAdmin,
} from "./admin-maintenance.mjs";

let etapa = "carregamento da configuração local";

async function lerEntradaPowerShell() {
  let entradaCodificada = "";
  for await (const trecho of process.stdin) {
    entradaCodificada += trecho;
    if (Buffer.byteLength(entradaCodificada, "utf8") > 8192) {
      throw new Error("Entrada PowerShell excede o limite permitido.");
    }
  }
  return decodificarEntradaRedefinicao(entradaCodificada);
}

async function redefinirAdministrador() {
  let senha = "";
  let confirmacao = "";
  let hash = "";
  let client;
  let transacaoAberta = false;
  try {
    carregarAmbiente();
    etapa = "leitura dos dados no terminal";
    const dadosEntrada = process.argv.includes("--stdin-json-base64")
      ? await lerEntradaPowerShell()
      : {
          emailAtual: await perguntarTexto("E-mail atual do administrador: "),
          novoEmail: await perguntarTexto("Novo e-mail (Enter mantém o atual): "),
          senha: await perguntarSenhaOculta("Nova senha (mínimo 12 caracteres): "),
          confirmacao: await perguntarSenhaOculta("Confirme a nova senha: "),
        };
    const emailAtual = validarEmailAdmin(dadosEntrada.emailAtual);
    const novoEmailInformado = dadosEntrada.novoEmail;
    const novoEmail = novoEmailInformado ? validarEmailAdmin(novoEmailInformado) : emailAtual;
    senha = dadosEntrada.senha;
    confirmacao = dadosEntrada.confirmacao;

    validarConfirmacaoSenhaAdmin(senha, confirmacao);

    etapa = "geração do hash bcrypt";
    hash = await bcrypt.hash(senha, 12);
    senha = "";
    confirmacao = "";

    etapa = "conexão com o PostgreSQL";
    client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    await client.query("BEGIN");
    transacaoAberta = true;

    etapa = "localização do administrador";
    const administrador = await client.query(
      'SELECT "id" FROM "Usuario" WHERE lower("email") = lower($1) AND "tipo" = \'ADMIN\'::"TipoUsuario" FOR UPDATE',
      [emailAtual],
    );
    if (administrador.rowCount !== 1) {
      await client.query("ROLLBACK");
      transacaoAberta = false;
      throw new Error("Administrador não encontrado.");
    }
    const administradorId = administrador.rows[0].id;

    etapa = "bloqueio concorrente do novo e-mail";
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext(lower($1))::bigint) IS NOT NULL AS locked",
      [novoEmail],
    );

    etapa = "verificação de e-mail em uso";
    const emailEmUso = await client.query(
      'SELECT 1 FROM "Usuario" WHERE lower("email") = lower($1) AND "id" <> $2 LIMIT 1',
      [novoEmail, administradorId],
    );
    if (emailEmUso.rowCount) {
      await client.query("ROLLBACK");
      transacaoAberta = false;
      throw new Error("O novo e-mail já está em uso por outra conta.");
    }

    etapa = "atualização transacional do administrador";
    const atualizado = await client.query(
      `UPDATE "Usuario"
       SET "email" = $1, "senha" = $2, "updatedAt" = CURRENT_TIMESTAMP
       WHERE "id" = $3 AND "tipo" = 'ADMIN'::"TipoUsuario"
       RETURNING "nome", "email", "tipo"`,
      [novoEmail, hash, administradorId],
    );
    if (atualizado.rowCount !== 1) {
      await client.query("ROLLBACK");
      transacaoAberta = false;
      throw new Error("Administrador não encontrado.");
    }

    etapa = "confirmação da transação";
    await client.query("COMMIT");
    transacaoAberta = false;
    process.stdout.write(
      `Credenciais atualizadas para ${atualizado.rows[0].email}. Nenhuma senha foi exibida.\n`,
    );
  } catch (erro) {
    if (client && transacaoAberta) await client.query("ROLLBACK").catch(() => {});
    if (erro?.code === "23505") {
      throw new Error("O novo e-mail já está em uso por outra conta.");
    }
    throw erro;
  } finally {
    senha = "";
    confirmacao = "";
    hash = "";
    if (client) await client.end().catch(() => {});
  }
}

redefinirAdministrador().catch((erro) => {
  process.stderr.write(`${formatarFalhaRedefinicaoSegura(etapa, erro)}\n`);
  process.exitCode = 1;
});
