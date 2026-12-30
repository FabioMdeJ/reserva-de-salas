import { NextRequest, NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE } from "@/lib/admin-auth";
import { requisicaoDaMesmaOrigem } from "@/lib/admin-csrf";

export async function POST(request: NextRequest) {
  if (!requisicaoDaMesmaOrigem(request)) {
    return NextResponse.json({ mensagem: "Requisição não autorizada." }, { status: 403 });
  }
  const resposta = NextResponse.json({ sucesso: true });
  resposta.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return resposta;
}
