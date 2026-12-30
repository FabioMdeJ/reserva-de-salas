import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { autorizarAdministradorApi } from "@/lib/admin-server";
import { requisicaoDaMesmaOrigem } from "@/lib/admin-csrf";
import {
  criarSala,
  DadosSalaInvalidos,
  listarTodasSalas,
} from "@/lib/sala-admin-service";

function respostaNaoAutorizada() {
  return NextResponse.json({ mensagem: "Acesso não autorizado." }, { status: 401 });
}

export async function GET() {
  try {
    if (!await autorizarAdministradorApi()) return respostaNaoAutorizada();
    return NextResponse.json(await listarTodasSalas(prisma));
  } catch {
    return NextResponse.json({ mensagem: "Não foi possível listar as salas." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!requisicaoDaMesmaOrigem(request)) {
      return NextResponse.json({ mensagem: "Requisição não autorizada." }, { status: 403 });
    }
    if (!await autorizarAdministradorApi()) return respostaNaoAutorizada();
    const body: unknown = await request.json();
    return NextResponse.json(await criarSala(prisma, body), { status: 201 });
  } catch (error) {
    if (error instanceof DadosSalaInvalidos || error instanceof SyntaxError) {
      return NextResponse.json({ mensagem: "Os dados da sala são inválidos." }, { status: 400 });
    }
    return NextResponse.json({ mensagem: "Não foi possível cadastrar a sala." }, { status: 500 });
  }
}
