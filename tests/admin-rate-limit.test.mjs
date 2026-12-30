import assert from "node:assert/strict";
import test from "node:test";
import {
  JANELA_LOGIN_MS,
  LIMITE_TENTATIVAS_CONTA,
  LIMITE_TENTATIVAS_IP,
  criarRateLimitStore,
  obterIpCliente,
  verificarLimiteLogin,
} from "../lib/admin-rate-limit.ts";

const secret = "segredo-de-teste-com-mais-de-32-bytes-123456";

class RateStoreFalso {
  linhas = new Map();

  async transacionar(operacao) {
    return operacao({
      limparAntes: async (data) => {
        for (const [key, linha] of this.linhas) {
          if (linha.janelaIniciadaEm < data) this.linhas.delete(key);
        }
      },
      incrementar: async (key, limite, agora) => {
        const existente = this.linhas.get(key);
        const expirado = !existente || existente.janelaIniciadaEm.getTime() <= agora.getTime() - JANELA_LOGIN_MS;
        const linha = expirado
          ? { tentativas: 1, janelaIniciadaEm: agora }
          : {
            ...existente,
            tentativas: existente.tentativas <= limite ? existente.tentativas + 1 : existente.tentativas,
          };
        this.linhas.set(key, linha);
        return linha;
      },
      remover: async (key) => { this.linhas.delete(key); },
    });
  }
}

test("limita tentativas por conta sem bloquear a mesma conta em outra janela", async () => {
  const store = new RateStoreFalso();
  const agora = Date.UTC(2026, 10, 6, 12);

  for (let i = 0; i < LIMITE_TENTATIVAS_CONTA; i++) {
    const resultado = await verificarLimiteLogin(store, { adminId: "admin-1", ip: "192.0.2.1", secret }, agora + i);
    assert.equal(resultado.bloqueada, null);
  }
  const bloqueada = await verificarLimiteLogin(store, { adminId: "admin-1", ip: "192.0.2.2", secret }, agora + 20);
  assert.equal(bloqueada.bloqueada, "conta");
  assert.ok(bloqueada.aguardarSegundos > 0 && bloqueada.aguardarSegundos <= 900);

  const liberada = await verificarLimiteLogin(store, {
    adminId: "admin-1",
    ip: "192.0.2.2",
    secret,
  }, agora + JANELA_LOGIN_MS + 1);
  assert.equal(liberada.bloqueada, null);
});

test("limita tentativas por IP e limpa entradas antigas sem bloqueio permanente", async () => {
  const store = new RateStoreFalso();
  const agora = Date.UTC(2026, 10, 6, 12);

  for (let i = 0; i < LIMITE_TENTATIVAS_IP; i++) {
    const resultado = await verificarLimiteLogin(store, { adminId: null, ip: "192.0.2.9", secret }, agora + i);
    assert.equal(resultado.bloqueada, null);
  }
  assert.equal((await verificarLimiteLogin(store, {
    adminId: null, ip: "192.0.2.9", secret,
  }, agora + 40)).bloqueada, "ip");

  const liberada = await verificarLimiteLogin(store, {
    adminId: null, ip: "192.0.2.9", secret,
  }, agora + JANELA_LOGIN_MS + 1);
  assert.equal(liberada.bloqueada, null);
});

test("tentativas paralelas compartilham o mesmo limite da conta", async () => {
  const store = new RateStoreFalso();
  const agora = Date.UTC(2026, 10, 6, 13);
  const resultados = await Promise.all(Array.from({ length: 20 }, () =>
    verificarLimiteLogin(store, { adminId: "admin-concorrente", ip: "192.0.2.20", secret }, agora),
  ));

  assert.equal(resultados.filter((resultado) => resultado.bloqueada === null).length, LIMITE_TENTATIVAS_CONTA);
  assert.equal(resultados.filter((resultado) => resultado.bloqueada === "conta").length, 20 - LIMITE_TENTATIVAS_CONTA);
});

test("identificação de IP valida os cabeçalhos encaminhados", () => {
  assert.equal(obterIpCliente(new Headers({ "x-forwarded-for": "203.0.113.4, 10.0.0.1" })), "203.0.113.4");
  assert.equal(obterIpCliente(new Headers({ "x-real-ip": "2001:db8::1" })), "2001:db8::1");
  assert.equal(obterIpCliente(new Headers({ "x-forwarded-for": "spoofed" })), "unknown");
});

test("identificadores persistidos são HMACs e não armazenam IP ou ID de conta em texto", async () => {
  const store = new RateStoreFalso();
  await verificarLimiteLogin(store, { adminId: "admin-privado", ip: "203.0.113.18", secret });
  const keys = [...store.linhas.keys()];

  assert.equal(keys.length, 2);
  assert.ok(keys.every((key) => /^[a-f0-9]{64}$/.test(key)));
  assert.ok(keys.every((key) => !key.includes("admin-privado") && !key.includes("203.0.113.18")));
});

test("o store PostgreSQL passa SQL estático e valores como parâmetros bindados", async () => {
  let chamada;
  const database = {
    $transaction: async (operacao) => operacao({
      $queryRawUnsafe: async (...args) => {
        chamada = args;
        return [{ tentativas: 1, janelaIniciadaEm: args[3] }];
      },
      $executeRaw: async () => 0,
    }),
  };
  const chave = "a".repeat(64);
  const agora = new Date("2026-11-08T12:00:00.000Z");
  const store = criarRateLimitStore(database);
  const resultado = await store.transacionar((tx) => tx.incrementar(chave, 10, agora));

  assert.equal(resultado.tentativas, 1);
  assert.equal(chamada.length, 5);
  assert.match(chamada[0], /VALUES \(\$1, \$2, 1, \$3, \$3\)/);
  assert.equal(chamada[1 + 1], chave);
  assert.equal(chamada[3], agora);
  assert.equal(chamada[4], 10);
  assert.equal(chamada[0].includes(chave), false);
});
