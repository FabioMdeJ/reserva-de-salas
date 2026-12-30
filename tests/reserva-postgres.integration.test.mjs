import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import {
  criarReservasComBloqueio,
  HorarioIndisponivel,
  SalaNaoEncontrada,
} from "../lib/reserva-service.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("PostgreSQL: duas requisições concorrentes só criam uma reserva para o mesmo slot", {
  skip: !databaseUrl ? "Configure TEST_DATABASE_URL para um banco isolado reserva_salas_test_*" : false,
}, async () => {
  const url = new URL(databaseUrl);
  const nomeBanco = decodeURIComponent(url.pathname.replace(/^\//, ""));
  assert.match(nomeBanco, /^reserva_salas_test_[a-z0-9_-]+$/i,
    "O teste só pode usar um banco isolado com prefixo reserva_salas_test_.");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  let salaId;
  const dataTexto = "2099-06-15";
  const dataReserva = new Date(dataTexto + "T00:00:00.000Z");
  const inicioProximoDia = new Date(dataReserva);
  inicioProximoDia.setUTCDate(inicioProximoDia.getUTCDate() + 1);

  try {
    const sala = await prisma.sala.create({
      data: { nome: "Teste concorrência " + randomUUID(), valorHora: 80, ativa: true },
      select: { id: true },
    });
    salaId = sala.id;

    const dados = (email, inicio = "10:00") => {
      const hora = Number(inicio.slice(0, 2));
      const fim = String(hora + 1).padStart(2, "0") + ":00";
      return {
        salaId,
        dataTexto,
        dataReserva,
        inicioProximoDia,
        periodos: [{ horaInicio: inicio, horaFim: fim }],
        nome: "Visitante sintético de integração",
        email,
        telefone: null,
      };
    };

    const mesmaFaixa = await Promise.allSettled([
      criarReservasComBloqueio(prisma, dados("integracao-a@example.invalid")),
      criarReservasComBloqueio(prisma, dados("integracao-b@example.invalid")),
    ]);
    assert.equal(mesmaFaixa.filter((resultado) => resultado.status === "fulfilled").length, 1);
    const recusadas = mesmaFaixa.filter((resultado) => resultado.status === "rejected");
    assert.equal(recusadas.length, 1);
    assert.ok(recusadas[0].reason instanceof HorarioIndisponivel);

    const faixasDiferentes = await Promise.allSettled([
      criarReservasComBloqueio(prisma, dados("integracao-c@example.invalid", "12:00")),
      criarReservasComBloqueio(prisma, dados("integracao-d@example.invalid", "14:00")),
    ]);
    assert.equal(faixasDiferentes.filter((resultado) => resultado.status === "fulfilled").length, 2);

    const total = await prisma.reserva.count({ where: { salaId } });
    assert.equal(total, 3);

    let sinalizarDesativacao;
    const desativacaoIniciada = new Promise((resolve) => { sinalizarDesativacao = resolve; });
    const desativacao = prisma.$transaction(async (tx) => {
      await tx.sala.update({ where: { id: salaId }, data: { ativa: false } });
      sinalizarDesativacao();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await desativacaoIniciada;
    const reservaDuranteDesativacao = criarReservasComBloqueio(
      prisma,
      dados("integracao-e@example.invalid", "16:00"),
    );
    const rejeicaoEsperada = assert.rejects(reservaDuranteDesativacao, SalaNaoEncontrada);
    await desativacao;
    await rejeicaoEsperada;

    assert.equal(await prisma.reserva.count({ where: { salaId } }), 3);
  } finally {
    if (salaId) {
      await prisma.reserva.deleteMany({ where: { salaId } });
      await prisma.sala.delete({ where: { id: salaId } });
    }
    await prisma.$disconnect();
  }
});
