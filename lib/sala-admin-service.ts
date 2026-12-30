import type { Prisma, PrismaClient } from "../generated/prisma/client";

type Database = Pick<PrismaClient, "sala" | "reserva" | "$transaction">;
type Transaction = Prisma.TransactionClient;

export class DadosSalaInvalidos extends Error {}
export class SalaTemReservas extends Error {
  readonly quantidade: number;

  constructor(quantidade: number) {
    super("A sala possui reservas vinculadas.");
    this.quantidade = quantidade;
  }
}

type DadosCriacaoSala = {
  nome: string;
  descricao: string | null;
  valorHora: number;
};

type AlteracoesSala = Partial<DadosCriacaoSala> & { ativa?: boolean };

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor)
    ? valor as Record<string, unknown>
    : null;
}

function validarNome(valor: unknown): string {
  if (typeof valor !== "string") throw new DadosSalaInvalidos();
  const nome = valor.trim();
  if (nome.length < 2 || nome.length > 120) throw new DadosSalaInvalidos();
  return nome;
}

function validarDescricao(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor !== "string") throw new DadosSalaInvalidos();
  const descricao = valor.trim();
  if (descricao.length > 1000) throw new DadosSalaInvalidos();
  return descricao || null;
}

function validarValorHora(valor: unknown): number {
  const texto = typeof valor === "number" && Number.isFinite(valor)
    ? String(valor)
    : typeof valor === "string" ? valor.trim() : "";
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(texto)) throw new DadosSalaInvalidos();
  const numero = Number(texto);
  if (!Number.isFinite(numero) || numero <= 0 || numero > 99_999_999.99) {
    throw new DadosSalaInvalidos();
  }
  return numero;
}

export function validarDadosCriacaoSala(valor: unknown): DadosCriacaoSala {
  const dados = objeto(valor);
  if (!dados) throw new DadosSalaInvalidos();

  return {
    nome: validarNome(dados.nome),
    descricao: validarDescricao(dados.descricao),
    valorHora: validarValorHora(dados.valorHora),
  };
}

export function validarAlteracoesSala(valor: unknown): AlteracoesSala {
  const dados = objeto(valor);
  if (!dados) throw new DadosSalaInvalidos();

  const chavesPermitidas = new Set(["nome", "descricao", "valorHora", "ativa"]);
  const chaves = Object.keys(dados);
  if (chaves.length === 0 || chaves.some((chave) => !chavesPermitidas.has(chave))) {
    throw new DadosSalaInvalidos();
  }

  const alteracoes: AlteracoesSala = {};
  if ("nome" in dados) alteracoes.nome = validarNome(dados.nome);
  if ("descricao" in dados) alteracoes.descricao = validarDescricao(dados.descricao);
  if ("valorHora" in dados) alteracoes.valorHora = validarValorHora(dados.valorHora);
  if ("ativa" in dados) {
    if (typeof dados.ativa !== "boolean") throw new DadosSalaInvalidos();
    alteracoes.ativa = dados.ativa;
  }

  return alteracoes;
}

export function listarSalasPublicas(database: Pick<PrismaClient, "sala">) {
  return database.sala.findMany({
    where: { ativa: true },
    orderBy: { nome: "asc" },
    select: { id: true, nome: true, descricao: true, valorHora: true },
  });
}

export function listarTodasSalas(database: Pick<PrismaClient, "sala">) {
  return database.sala.findMany({
    orderBy: { nome: "asc" },
    select: {
      id: true,
      nome: true,
      descricao: true,
      valorHora: true,
      ativa: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { reservas: true } },
    },
  });
}

export async function criarSala(database: Pick<PrismaClient, "sala">, body: unknown) {
  const data = validarDadosCriacaoSala(body);
  return database.sala.create({ data, select: { id: true, nome: true, descricao: true, valorHora: true, ativa: true } });
}

export async function atualizarSala(
  database: Pick<PrismaClient, "sala">,
  salaId: string,
  body: unknown,
) {
  const data = validarAlteracoesSala(body);
  return database.sala.update({
    where: { id: salaId },
    data,
    select: { id: true, nome: true, descricao: true, valorHora: true, ativa: true },
  });
}

export async function excluirSalaSeSemReservas(database: Database, salaId: string) {
  return database.$transaction(async (tx: Transaction) => {
    const quantidade = await tx.reserva.count({ where: { salaId } });
    if (quantidade > 0) throw new SalaTemReservas(quantidade);

    return tx.sala.delete({ where: { id: salaId }, select: { id: true } });
  });
}
