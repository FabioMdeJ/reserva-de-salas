import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import {
  ADMIN_SESSION_DURATION_SECONDS,
  autorizarAdministrador,
  criarTokenSessaoAdmin,
  lerTokenSessaoAdmin,
} from "../lib/admin-auth.ts";
import { autenticarAdministrador } from "../lib/admin-credentials.ts";

const senha = "Admin-Teste-2026!";
const secret = "segredo-de-teste-com-mais-de-32-bytes-123456";

async function usuario(tipo = "ADMIN") {
  return {
    id: "usuario-1",
    nome: "Admin de teste",
    email: "admin@example.test",
    senha: await bcrypt.hash(senha, 4),
    tipo,
  };
}

test("login válido devolve identidade sem expor o hash da senha", async () => {
  const registro = await usuario();
  const identidade = await autenticarAdministrador(" ADMIN@EXAMPLE.TEST ", senha, async (email) => {
    assert.equal(email, "admin@example.test");
    return registro;
  });

  assert.deepEqual(identidade, {
    id: "usuario-1",
    nome: "Admin de teste",
    email: "admin@example.test",
  });
  assert.equal("senha" in identidade, false);
});

test("hash bcrypt custo 12 usado na recuperação autentica a senha nova e rejeita a antiga", async () => {
  const senhaNova = "Nova-Senha-Segura-2026!";
  const registro = {
    id: "usuario-1",
    nome: "Admin de teste",
    email: "admin@example.test",
    senha: await bcrypt.hash(senhaNova, 12),
    tipo: "ADMIN",
  };

  assert.ok(await autenticarAdministrador(registro.email, senhaNova, async () => registro));
  assert.equal(await autenticarAdministrador(registro.email, senha, async () => registro), null);
  assert.match(registro.senha, /^\$2[aby]\$12\$/);
});

test("senha incorreta e e-mail inexistente retornam o mesmo resultado de autenticação", async () => {
  const registro = await usuario();
  const senhaIncorreta = await autenticarAdministrador("admin@example.test", "incorreta", async () => registro);
  const usuarioInexistente = await autenticarAdministrador("ausente@example.test", senha, async () => null);

  assert.equal(senhaIncorreta, null);
  assert.equal(usuarioInexistente, null);
});

test("conta CLIENTE não autentica como administrador mesmo com a senha correta", async () => {
  const cliente = await usuario("CLIENTE");
  const resultado = await autenticarAdministrador(cliente.email, senha, async () => cliente);

  assert.equal(resultado, null);
});

test("as rotas protegidas negam sessão ausente e papel CLIENTE, e aceitam ADMIN", async () => {
  assert.equal(await autorizarAdministrador(async () => null), null);
  assert.equal(await autorizarAdministrador(async () => ({ id: "1", tipo: "CLIENTE" })), null);
  assert.deepEqual(await autorizarAdministrador(async () => ({ id: "2", tipo: "ADMIN" })), { id: "2", tipo: "ADMIN" });
});

test("cookie de sessão é autenticado, tem validade limitada e rejeita adulteração", () => {
  const agora = Date.UTC(2026, 10, 6, 12, 0, 0);
  const token = criarTokenSessaoAdmin("usuario-1", secret, agora);

  assert.deepEqual(lerTokenSessaoAdmin(token, secret, agora), {
    userId: "usuario-1",
    expiraEm: Math.floor(agora / 1000) + ADMIN_SESSION_DURATION_SECONDS,
  });
  assert.equal(lerTokenSessaoAdmin(token, secret, agora + ADMIN_SESSION_DURATION_SECONDS * 1000), null);
  assert.equal(lerTokenSessaoAdmin(`${token.slice(0, -1)}x`, secret, agora), null);
  assert.equal(lerTokenSessaoAdmin(token, `${secret}-errado`, agora), null);
  assert.throws(() => criarTokenSessaoAdmin("usuario-1", "curto", agora));
});
