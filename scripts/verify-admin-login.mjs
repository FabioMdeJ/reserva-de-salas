import { register } from "node:module";
import {
  carregarAmbiente,
  perguntarSenhaOculta,
  perguntarTexto,
  validarEmailAdmin,
} from "./admin-maintenance.mjs";

carregarAmbiente();
register("../tests/prisma-test-loader.mjs", import.meta.url);
const { default: prisma } = await import("../lib/prisma.ts");
const { autenticarAdministrador } = await import("../lib/admin-credentials.ts");
const { ADMIN_SESSION_COOKIE, lerTokenSessaoAdmin } = await import("../lib/admin-auth.ts");

const baseUrl = "http://localhost:3000";

async function lerEntradaPowerShell() {
  let entrada = "";
  for await (const parte of process.stdin) {
    entrada += parte;
    if (Buffer.byteLength(entrada, "utf8") > 4096) throw new Error("Entrada inválida.");
  }
  const base64 = entrada.trim();
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new Error("Entrada inválida.");
  let dados;
  try {
    dados = JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
  } catch {
    throw new Error("Entrada inválida.");
  }
  if (!dados || typeof dados.email !== "string" || typeof dados.senha !== "string") {
    throw new Error("Entrada inválida.");
  }
  return dados;
}

async function verificarLoginReal() {
  let senha = "";
  let cookie = "";
  let etapa = "entrada de credenciais";
  let sucesso = true;
  const resultados = {};

  try {
    const credenciais = process.argv.includes("--stdin-json-base64")
      ? await lerEntradaPowerShell()
      : {
          email: await perguntarTexto("E-mail do administrador: "),
          senha: await perguntarSenhaOculta("Senha do administrador: "),
        };
    const email = validarEmailAdmin(credenciais.email);
    senha = credenciais.senha;

    etapa = "configuração da sessão";
    const secret = process.env.ADMIN_SESSION_SECRET;
    resultados.sessionSecretAvailable = Boolean(secret && Buffer.byteLength(secret, "utf8") >= 32);
    if (!resultados.sessionSecretAvailable) throw new Error("Configuração de sessão inválida.");

    etapa = "conexão e consulta Prisma";
    await prisma.$connect();
    const usuario = await prisma.usuario.findUnique({
      where: { email },
      select: { id: true, nome: true, email: true, senha: true, tipo: true },
    });
    resultados.databaseConnected = true;
    resultados.adminFound = Boolean(usuario);
    resultados.emailMatches = usuario?.email === email;
    resultados.adminRole = usuario?.tipo === "ADMIN";
    if (!usuario || usuario.tipo !== "ADMIN" || usuario.email !== email) {
      sucesso = false;
      throw Object.assign(new Error("Precheck interrompido."), { code: "ADMIN_CHECK_FAILED" });
    }

    etapa = "verificação bcrypt";
    const identidade = await autenticarAdministrador(email, senha, async () => usuario);
    resultados.passwordMatches = Boolean(identidade);
    if (!identidade) {
      sucesso = false;
      throw Object.assign(new Error("Precheck interrompido."), { code: "PASSWORD_CHECK_FAILED" });
    }

    etapa = "API real de login";
    const respostaLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: baseUrl },
      body: JSON.stringify({ email, senha }),
      redirect: "manual",
    });
    resultados.loginHttpStatus = respostaLogin.status;
    if (!respostaLogin.ok) {
      sucesso = false;
      throw Object.assign(new Error("API login negou a autenticação."), { code: "LOGIN_API_FAILED" });
    }

    const setCookie = respostaLogin.headers.getSetCookie?.()[0] ?? respostaLogin.headers.get("set-cookie") ?? "";
    const cookieMatch = setCookie.match(new RegExp(`^${ADMIN_SESSION_COOKIE}=([^;]*)`));
    resultados.cookiePresent = Boolean(cookieMatch?.[1]);
    resultados.cookieHttpOnly = /(?:^|;\s*)HttpOnly(?:;|$)/i.test(setCookie);
    resultados.cookieSameSiteStrict = /SameSite=Strict/i.test(setCookie);
    resultados.cookiePathRoot = /Path=\//i.test(setCookie);
    resultados.cookieEightHours = /Max-Age=28800/i.test(setCookie);
    resultados.cookieSecureInProduction = process.env.NODE_ENV !== "production" || /(?:^|;\s*)Secure(?:;|$)/i.test(setCookie);
    if (!cookieMatch?.[1]) {
      sucesso = false;
      throw Object.assign(new Error("API login não emitiu cookie."), { code: "LOGIN_COOKIE_MISSING" });
    }
    cookie = `${ADMIN_SESSION_COOKIE}=${cookieMatch[1]}`;

    etapa = "validação do token emitido pela API";
    const token = decodeURIComponent(cookieMatch[1]);
    const sessao = lerTokenSessaoAdmin(token, secret);
    resultados.tokenValid = Boolean(sessao && sessao.userId === usuario.id);
    if (!resultados.tokenValid) {
      sucesso = false;
      throw Object.assign(new Error("Token não passou a validação local."), { code: "SESSION_TOKEN_INVALID" });
    }

    etapa = "acesso à página /admin";
    const painel = await fetch(`${baseUrl}/admin`, { headers: { Cookie: cookie }, redirect: "manual" });
    resultados.adminPageStatus = painel.status;
    resultados.adminPageAllowed = painel.status === 200;

    etapa = "acesso à página /admin/salas";
    const salas = await fetch(`${baseUrl}/admin/salas`, { headers: { Cookie: cookie }, redirect: "manual" });
    resultados.adminRoomsStatus = salas.status;
    resultados.adminRoomsAllowed = salas.status === 200;

    etapa = "logout real";
    const logout = await fetch(`${baseUrl}/api/admin/logout`, {
      method: "POST",
      headers: { Origin: baseUrl, Cookie: cookie },
      redirect: "manual",
    });
    const cookieEncerrado = logout.headers.getSetCookie?.()[0] ?? logout.headers.get("set-cookie") ?? "";
    resultados.logoutStatus = logout.status;
    resultados.logoutExpiresCookie = /Max-Age=0/i.test(cookieEncerrado);
    cookie = "";

    etapa = "negação após logout";
    const aposLogout = await fetch(`${baseUrl}/admin`, { redirect: "manual" });
    const location = aposLogout.headers.get("location");
    resultados.adminDeniedAfterLogout =
      [307, 308, 302, 303].includes(aposLogout.status) &&
      Boolean(location) && new URL(location, baseUrl).pathname === "/admin/login";
    if (!resultados.adminPageAllowed || !resultados.adminRoomsAllowed || logout.status !== 200 ||
        !resultados.logoutExpiresCookie || !resultados.adminDeniedAfterLogout) {
      sucesso = false;
    }
  } catch (erro) {
    sucesso = false;
    const detalhado = erro && typeof erro === "object" ? erro : {};
    resultados.failureStage = etapa;
    resultados.errorType = typeof detalhado?.name === "string" ? detalhado.name : "Error";
    const codigos = [
      detalhado?.code,
      ...(Array.isArray(detalhado?.errors)
        ? detalhado.errors.map((causa) =>
            causa && typeof causa === "object" ? causa.code : undefined)
        : []),
    ].filter((codigo) => typeof codigo === "string" && /^(?:[A-Z][A-Z0-9_]{1,39}|[0-9A-Z]{5})$/.test(codigo));
    if (codigos.length) resultados.errorCodes = [...new Set(codigos)];
  } finally {
    senha = "";
    cookie = "";
    await prisma.$disconnect().catch(() => {});
  }

  console.log(JSON.stringify({ authenticationFlow: sucesso ? "PASS" : "FAIL", checks: resultados }));
  if (!sucesso) process.exitCode = 1;
}

verificarLoginReal().catch(() => {
  console.log(JSON.stringify({ authenticationFlow: "FAIL", checks: { failureStage: "initialization", errorType: "Error" } }));
  process.exitCode = 1;
});
