import { Client } from "pg";
import { carregarAmbiente } from "./admin-maintenance.mjs";

async function listarAdministradores() {
  carregarAmbiente();
  const client = new Client({ connectionString: process.env.DATABASE_URL });

  try {
    await client.connect();
    const resultado = await client.query(
      'SELECT "nome", "email", "tipo" FROM "Usuario" WHERE "tipo" = \'ADMIN\'::"TipoUsuario" ORDER BY lower("email")',
    );

    if (resultado.rowCount === 0) {
      process.stdout.write("Nenhum administrador cadastrado.\n");
      return;
    }

    process.stdout.write("Nome\tE-mail\tFunção\n");
    for (const administrador of resultado.rows) {
      process.stdout.write(`${administrador.nome}\t${administrador.email}\t${administrador.tipo}\n`);
    }
  } finally {
    await client.end().catch(() => {});
  }
}

listarAdministradores().catch(() => {
  process.stderr.write("Não foi possível consultar os administradores. Confira a conexão e tente novamente.\n");
  process.exitCode = 1;
});
