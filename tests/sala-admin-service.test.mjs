import assert from "node:assert/strict";
import test from "node:test";
import {
  atualizarSala,
  criarSala,
  DadosSalaInvalidos,
  excluirSalaSeSemReservas,
  listarSalasPublicas,
  listarTodasSalas,
  SalaTemReservas,
} from "../lib/sala-admin-service.ts";

class BancoFalsoSalas {
  salas = [];
  reservas = [];
  filtroSalas = null;

  sala = {
    findMany: async (consulta) => {
      this.filtroSalas = consulta;
      const salas = this.salas
        .filter((sala) => consulta.where?.ativa === undefined || sala.ativa === consulta.where.ativa)
        .sort((a, b) => a.nome.localeCompare(b.nome));
      if (consulta.select?._count) {
        return salas.map((sala) => ({
          ...sala,
          _count: { reservas: this.reservas.filter((reserva) => reserva.salaId === sala.id).length },
        }));
      }
      return salas;
    },
    create: async ({ data }) => {
      const sala = { id: `sala-${this.salas.length + 1}`, ativa: true, ...data };
      this.salas.push(sala);
      return sala;
    },
    update: async ({ where, data }) => {
      const sala = this.salas.find((item) => item.id === where.id);
      if (!sala) throw Object.assign(new Error("not found"), { code: "P2025" });
      Object.assign(sala, data);
      return sala;
    },
    delete: async ({ where }) => {
      const index = this.salas.findIndex((item) => item.id === where.id);
      if (index < 0) throw Object.assign(new Error("not found"), { code: "P2025" });
      const [sala] = this.salas.splice(index, 1);
      return sala;
    },
  };

  reserva = {
    count: async ({ where }) => this.reservas.filter((reserva) => reserva.salaId === where.salaId).length,
  };

  async $transaction(callback) {
    return callback(this);
  }
}

test("listagem pública consulta somente salas ativas", async () => {
  const banco = new BancoFalsoSalas();
  banco.salas.push(
    { id: "ativa", nome: "Sala A", ativa: true },
    { id: "inativa", nome: "Sala B", ativa: false },
  );

  const salas = await listarSalasPublicas(banco);

  assert.deepEqual(banco.filtroSalas.where, { ativa: true });
  assert.deepEqual(salas.map((sala) => sala.id), ["ativa"]);
  assert.equal("_count" in salas[0], false);
});

test("painel pode listar salas ativas e inativas com a contagem de reservas", async () => {
  const banco = new BancoFalsoSalas();
  banco.salas.push({ id: "uma", nome: "Sala", ativa: false });
  banco.reservas.push({ salaId: "uma" }, { salaId: "uma" });

  const salas = await listarTodasSalas(banco);

  assert.equal(salas.length, 1);
  assert.equal(banco.filtroSalas.where, undefined);
  assert.equal(salas[0]._count.reservas, 2);
});

test("cadastro valida os dados e cria sala ativa", async () => {
  const banco = new BancoFalsoSalas();
  const sala = await criarSala(banco, { nome: " Sala Nova ", descricao: " Espaço " , valorHora: "125.50" });

  assert.equal(sala.nome, "Sala Nova");
  assert.equal(sala.descricao, "Espaço");
  assert.equal(sala.valorHora, 125.5);
  assert.equal(sala.ativa, true);
  await assert.rejects(criarSala(banco, { nome: "", valorHora: 0 }), DadosSalaInvalidos);
  await assert.rejects(criarSala(banco, { nome: "Sala", valorHora: "1.999" }), DadosSalaInvalidos);
});

test("edição atualiza nome, descrição, preço e ativação/desativação", async () => {
  const banco = new BancoFalsoSalas();
  banco.salas.push({ id: "sala-1", nome: "Sala Antiga", descricao: null, valorHora: 80, ativa: true });

  const editada = await atualizarSala(banco, "sala-1", {
    nome: "Sala Atualizada",
    descricao: "Nova descrição",
    valorHora: "99.90",
  });
  const desativada = await atualizarSala(banco, "sala-1", { ativa: false });
  const ativaAposDesativar = desativada.ativa;
  const reativada = await atualizarSala(banco, "sala-1", { ativa: true });

  assert.equal(editada.nome, "Sala Atualizada");
  assert.equal(editada.descricao, "Nova descrição");
  assert.equal(editada.valorHora, 99.9);
  assert.equal(ativaAposDesativar, false);
  assert.equal(reativada.ativa, true);
  await assert.rejects(atualizarSala(banco, "sala-1", { ativa: "false" }), DadosSalaInvalidos);
});

test("exclusão definitiva é bloqueada quando há reservas e permitida sem reservas", async () => {
  const banco = new BancoFalsoSalas();
  banco.salas.push(
    { id: "com-reservas", nome: "Histórico", ativa: false },
    { id: "sem-reservas", nome: "Vazia", ativa: true },
  );
  banco.reservas.push({ salaId: "com-reservas" });

  await assert.rejects(excluirSalaSeSemReservas(banco, "com-reservas"), SalaTemReservas);
  assert.ok(banco.salas.some((sala) => sala.id === "com-reservas"));

  await excluirSalaSeSemReservas(banco, "sem-reservas");
  assert.equal(banco.salas.some((sala) => sala.id === "sem-reservas"), false);
});
