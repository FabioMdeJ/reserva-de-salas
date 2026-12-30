import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { autorizarAdministradorApi } from "@/lib/admin-server";
import { requisicaoDaMesmaOrigem } from "@/lib/admin-csrf";
import {
  atualizarSala,
  DadosSalaInvalidos,
  excluirSalaSeSemReservas,
  SalaTemReservas,
} from "@/lib/sala-admin-service";

type ContextoRota = { params: Promise<{ salaId: string }> };

function codigoPrisma(error: unknown) {
  return error && typeof error === "object" && "code" in error
    ? (error as { code?: unknown }).code
    : undefined;
}

export async function PATCH(request: NextRequest, { params }: ContextoRota) {
  try {
    if (!requisicaoDaMesmaOrigem(request)) {
      return NextResponse.json({ mensagem: "Requisição não autorizada." }, { status: 403 });
    }
    if (!await autorizarAdministradorApi()) {
      return NextResponse.json({ mensagem: "Acesso não autorizado." }, { status: 401 });
    }
    const { salaId } = await params;
    const body: unknown = await request.json();
    const sala = await atualizarSala(prisma, salaId, body);
    return NextResponse.json(sala);
  } catch (error) {
    if (error instanceof DadosSalaInvalidos || error instanceof SyntaxError) {
      return NextResponse.json({ mensagem: "Os dados da sala são inválidos." }, { status: 400 });
    }
    if (codigoPrisma(error) === "P2025") {
      return NextResponse.json({ mensagem: "Sala não encontrada." }, { status: 404 });
    }
    return NextResponse.json({ mensagem: "Não foi possível atualizar a sala." }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: ContextoRota) {
  try {
    if (!requisicaoDaMesmaOrigem(_request)) {
      return NextResponse.json({ mensagem: "Requisição não autorizada." }, { status: 403 });
    }
    if (!await autorizarAdministradorApi()) {
      return NextResponse.json({ mensagem: "Acesso não autorizado." }, { status: 401 });
    }
    const { salaId } = await params;
    const sala = await excluirSalaSeSemReservas(prisma, salaId);
    return NextResponse.json({ sucesso: true, sala });
  } catch (error) {
    if (error instanceof SalaTemReservas) {
      return NextResponse.json({
        mensagem: `Esta sala tem ${error.quantidade} reserva(s) vinculada(s). Desative-a para preservar o histórico.`,
      }, { status: 409 });
    }
    if (codigoPrisma(error) === "P2025") {
      return NextResponse.json({ mensagem: "Sala não encontrada." }, { status: 404 });
    }
    // A FK do PostgreSQL é a proteção final contra reservas criadas em paralelo.
    if (codigoPrisma(error) === "P2003") {
      return NextResponse.json({
        mensagem: "A sala recebeu uma reserva durante a exclusão. Desative-a para preservar o histórico.",
      }, { status: 409 });
    }
    return NextResponse.json({ mensagem: "Não foi possível excluir a sala." }, { status: 500 });
  }
}
