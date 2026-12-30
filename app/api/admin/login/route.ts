import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_DURATION_SECONDS,
  criarTokenSessaoAdmin,
} from "@/lib/admin-auth";
import { autenticarAdministrador, compararSenhaFicticia } from "@/lib/admin-credentials";
import { requisicaoDaMesmaOrigem } from "@/lib/admin-csrf";
import {
  limparLimitesLogin,
  criarRateLimitStore,
  obterIpCliente,
  verificarLimiteLogin,
} from "@/lib/admin-rate-limit";

const mensagemLoginInvalido = "E-mail ou senha inválidos.";

export async function POST(request: NextRequest) {
  let etapa = "validacao-de-origem";
  try {
    etapa = "validacao-de-origem";
    if (!requisicaoDaMesmaOrigem(request)) {
      return NextResponse.json({ mensagem: "Requisição não autorizada." }, { status: 403 });
    }
    etapa = "leitura-e-validacao-do-corpo";
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ mensagem: mensagemLoginInvalido }, { status: 401 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ mensagem: mensagemLoginInvalido }, { status: 401 });
    }

    const dados = body as Record<string, unknown>;
    const email = typeof dados.email === "string" ? dados.email.trim() : "";
    const senha = typeof dados.senha === "string" ? dados.senha : "";
    if (
      !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !senha || Buffer.byteLength(senha, "utf8") > 72
    ) {
      return NextResponse.json({ mensagem: mensagemLoginInvalido }, { status: 401 });
    }

    etapa = "validacao-do-segredo-de-sessao";
    const secret = process.env.ADMIN_SESSION_SECRET;
    if (!secret) throw new Error("Admin session configuration is missing.");

    const emailNormalizado = email.toLowerCase();
    etapa = "consulta-do-administrador";
    const usuario = await prisma.usuario.findUnique({
      where: { email: emailNormalizado },
      select: { id: true, nome: true, email: true, senha: true, tipo: true },
    });
    const ip = obterIpCliente(request.headers);
    etapa = "limite-de-tentativas";
    const limites = await verificarLimiteLogin(criarRateLimitStore(prisma), {
      adminId: usuario?.tipo === "ADMIN" ? usuario.id : null,
      ip,
      secret,
    });

    if (limites.bloqueada === "ip") {
      return NextResponse.json(
        { mensagem: "Muitas tentativas neste endereço. Aguarde e tente novamente." },
        { status: 429, headers: { "Retry-After": String(limites.aguardarSegundos) } },
      );
    }
    if (limites.bloqueada === "conta") {
      await compararSenhaFicticia(senha);
      return NextResponse.json({ mensagem: mensagemLoginInvalido }, { status: 401 });
    }

    etapa = "comparacao-de-credenciais";
    const administrador = await autenticarAdministrador(email, senha, async () => usuario);
    if (!administrador) {
      return NextResponse.json({ mensagem: mensagemLoginInvalido }, { status: 401 });
    }

    etapa = "limpeza-do-limite-apos-login";
    await limparLimitesLogin(criarRateLimitStore(prisma), {
      adminId: administrador.id,
      ip,
      secret,
    });
    etapa = "geracao-do-token";
    const token = criarTokenSessaoAdmin(administrador.id, secret);
    etapa = "criacao-do-cookie-de-sessao";
    const resposta = NextResponse.json({ administrador });
    resposta.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: ADMIN_SESSION_DURATION_SECONDS,
    });
    return resposta;
  } catch (erro) {
    const erroDetalhado = erro as {
      name?: unknown;
      code?: unknown;
      errors?: unknown;
      meta?: { driverAdapterError?: { cause?: unknown } };
      cause?: unknown;
    };
    const causas = [
      erroDetalhado,
      ...(Array.isArray(erroDetalhado.errors) ? erroDetalhado.errors : []),
      erroDetalhado.meta?.driverAdapterError?.cause,
      erroDetalhado.cause,
    ].filter(Boolean);
    const tipos = [...new Set(causas
      .map((causa) => (causa as { name?: unknown })?.name)
      .filter((tipo) => typeof tipo === "string" && /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(tipo)))];
    const codigos = [...new Set(causas
      .map((causa) => (causa as { code?: unknown })?.code)
      .filter((codigo) => typeof codigo === "string" && /^(?:[A-Z][A-Z0-9_]{1,39}|[0-9A-Z]{5})$/.test(codigo)))];
    console.error("Falha segura no login administrativo", { etapa, tipos, codigos });
    return NextResponse.json(
      { mensagem: "Não foi possível iniciar a sessão administrativa." },
      { status: 500 },
    );
  }
}
