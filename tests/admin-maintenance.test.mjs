import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import test from "node:test";
import {
  perguntarSenhaOculta,
  perguntarTexto,
  decodificarEntradaRedefinicao,
  formatarFalhaRedefinicaoSegura,
  validarConfirmacaoSenhaAdmin,
  validarEmailAdmin,
  validarSenhaAdmin,
} from "../scripts/admin-maintenance.mjs";

test("normaliza e valida o e-mail administrativo", () => {
  assert.equal(validarEmailAdmin("  ADMIN@Example.com  "), "admin@example.com");
  assert.throws(() => validarEmailAdmin("sem-email"), /e-mail válido/);
});

test("aplica os mesmos limites de senha do provisionamento bcrypt", () => {
  assert.doesNotThrow(() => validarSenhaAdmin("senha-segura-123"));
  assert.doesNotThrow(() => validarSenhaAdmin("á".repeat(36)));
  assert.throws(() => validarSenhaAdmin("curta"), /12 caracteres/);
  assert.throws(() => validarSenhaAdmin("x".repeat(73)), /72 bytes/);
});

test("pergunta texto com a API Promise do Node e remove espaços externos", async () => {
  const entrada = new PassThrough();
  const saida = new PassThrough();
  const resposta = perguntarTexto("E-mail: ", entrada, saida);
  entrada.end(" admin@example.test \r\n");

  assert.equal(await resposta, "admin@example.test");
});

test("recebe senha sem escrevê-la no terminal e restaura o modo de entrada", async () => {
  const entrada = new PassThrough();
  entrada.isTTY = true;
  const modos = [];
  entrada.setRawMode = (modo) => modos.push(modo);
  const saida = new PassThrough();
  saida.setEncoding("utf8");
  let exibido = "";
  saida.on("data", (parte) => { exibido += parte; });

  const resposta = perguntarSenhaOculta("Senha: ", entrada, saida);
  entrada.write("SenhaSuperSecreta123\r");

  assert.equal(await resposta, "SenhaSuperSecreta123");
  assert.match(exibido, /Senha: /);
  assert.doesNotMatch(exibido, /SenhaSuperSecreta123/);
  assert.deepEqual(modos, [true, false]);
});

test("recusa senha oculta quando o terminal não suporta modo seguro", async () => {
  const entrada = new PassThrough();
  const saida = new PassThrough();
  await assert.rejects(
    perguntarSenhaOculta("Senha: ", entrada, saida),
    /terminal interativo/,
  );
  assert.equal(saida.read()?.toString() ?? "", "");
});

test("orienta o fallback quando o terminal falha ao ativar modo oculto", async () => {
  const entrada = new PassThrough();
  entrada.isTTY = true;
  entrada.setRawMode = () => { throw new Error("erro interno do terminal"); };
  const saida = new PassThrough();
  await assert.rejects(
    perguntarSenhaOculta("Senha: ", entrada, saida),
    /alternativa segura documentada/,
  );
  assert.equal(saida.read()?.toString() ?? "", "");
});

test("confirma a senha e rejeita confirmação divergente", () => {
  assert.doesNotThrow(() => validarConfirmacaoSenhaAdmin("senha-segura-123", "senha-segura-123"));
  assert.throws(() => validarConfirmacaoSenhaAdmin("senha-segura-123", "outra-senha"), /não coincidem/);
  assert.throws(() => validarConfirmacaoSenhaAdmin("curta", "curta"), /12 caracteres/);
});

test("decodifica entrada PowerShell por stdin sem imprimi-la", () => {
  const dados = {
    emailAtual: "admin@example.test",
    novoEmail: "",
    senha: "senha-segura-123",
    confirmacao: "senha-segura-123",
  };
  const codificado = Buffer.from(JSON.stringify(dados), "utf8").toString("base64");
  assert.deepEqual(decodificarEntradaRedefinicao(codificado), dados);
  assert.throws(() => decodificarEntradaRedefinicao("não-é-json"), /Entrada PowerShell inválida/);
});

test("diagnóstico de conexão mostra etapa e código sem expor mensagem ou credenciais", () => {
  const erro = Object.assign(new AggregateError([
    Object.assign(new Error("connectionString postgresql://user:secret@host/database"), { code: "ECONNREFUSED" }),
  ]), { name: "AggregateError" });
  const mensagem = formatarFalhaRedefinicaoSegura("conexão com o PostgreSQL", erro);

  assert.match(mensagem, /conexão com o PostgreSQL/);
  assert.match(mensagem, /AggregateError/);
  assert.match(mensagem, /ECONNREFUSED/);
  assert.doesNotMatch(mensagem, /secret|postgresql:\/\/|host\/database/);
});

test("diagnóstico preserva erros de entrada conhecidos e dá orientação específica de terminal", () => {
  assert.match(
    formatarFalhaRedefinicaoSegura("leitura dos dados no terminal", new Error("falha bruta")),
    /SecureString documentado no README/,
  );
  assert.equal(
    formatarFalhaRedefinicaoSegura("qualquer etapa", new Error("Administrador não encontrado.")),
    "Administrador não encontrado.",
  );
});
