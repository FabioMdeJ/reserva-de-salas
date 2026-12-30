import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { obterAdministradorAtual } from "@/lib/admin-server";
import { requisicaoDaMesmaOrigem } from "@/lib/admin-csrf";
import {
  criarSala,
  DadosSalaInvalidos,
  listarSalasPublicas,
} from "@/lib/sala-admin-service";

export async function GET() {
  try {
    const salas = await listarSalasPublicas(prisma);
    return NextResponse.json(salas);
  } catch {
    return NextResponse.json(
      { mensagem: "Não foi possível buscar as salas." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!requisicaoDaMesmaOrigem(request)) {
      return NextResponse.json({ mensagem: "Requisição não autorizada." }, { status: 403 });
    }
    const administrador = await obterAdministradorAtual();
    if (!administrador) {
      return NextResponse.json({ mensagem: "Acesso não autorizado." }, { status: 401 });
    }

    const body: unknown = await request.json();
    const sala = await criarSala(prisma, body);
    return NextResponse.json(sala, { status: 201 });
  } catch (error) {
    if (error instanceof DadosSalaInvalidos || error instanceof SyntaxError) {
      return NextResponse.json(
        { mensagem: "Informe nome, descrição opcional e valor por hora válido." },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { mensagem: "Não foi possível cadastrar a sala." },
      { status: 500 },
    );
  }
}
