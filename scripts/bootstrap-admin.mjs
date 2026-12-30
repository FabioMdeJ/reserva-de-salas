import { randomUUID } from "node:crypto";
import { Client } from "pg";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

async function provisionar() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase() ?? "";
  const nome = process.env.ADMIN_BOOTSTRAP_NAME?.trim() ?? "";
  let senha = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "";
  delete process.env.ADMIN_BOOTSTRAP_PASSWORD;

  if (!process.env.DATABASE_URL || !email || !nome || !senha) {
    throw new Error("Configuração incompleta.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || nome.length > 120) {
    senha = "";
    throw new Error("Dados de administrador inválidos.");
  }

  const senhaBytes = Buffer.byteLength(senha, "utf8");
  if (Array.from(senha).length < 12 || senhaBytes > 72) {
    senha = "";
    throw new Error("A senha deve ter ao menos 12 caracteres e no máximo 72 bytes.");
  }

  let hash = "";
  let client;
  try {
    hash = await bcrypt.hash(senha, 12);
    senha = "";
    client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext(lower($1))::bigint) IS NOT NULL AS locked",
      [email],
    );

    const existente = await client.query(
      'SELECT 1 FROM "Usuario" WHERE lower("email") = lower($1) LIMIT 1',
      [email],
    );
    if (existente.rowCount) {
      await client.query("ROLLBACK");
      throw new Error("E-mail já cadastrado.");
    }

    const criado = await client.query(
      `INSERT INTO "Usuario"
        ("id", "nome", "email", "senha", "tipo", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, 'ADMIN'::"TipoUsuario", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
       ON CONFLICT ("email") DO NOTHING
       RETURNING "id"`,
      [randomUUID(), nome, email, hash],
    );

    if (criado.rowCount !== 1) {
      await client.query("ROLLBACK");
      throw new Error("E-mail já cadastrado.");
    }

    await client.query("COMMIT");
    process.stdout.write("Administrador provisionado. Nenhuma senha foi exibida.\n");
  } finally {
    senha = "";
    hash = "";
    if (client) await client.end().catch(() => {});
  }
}

provisionar().catch(() => {
  process.stderr.write(
    "Não foi possível provisionar o administrador. Verifique a configuração, a conexão e se o e-mail já está cadastrado. Nenhuma credencial foi registrada nos logs.\n",
  );
  process.exitCode = 1;
});
