import { emitKeypressEvents } from "node:readline";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

export function carregarAmbiente() {
  dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL não está configurada no ambiente ou no .env da raiz do projeto.");
  }
}

export function validarEmailAdmin(valor) {
  const email = valor.trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Informe um endereço de e-mail válido, com até 254 caracteres.");
  }
  return email;
}

export function validarSenhaAdmin(senha) {
  if (Array.from(senha).length < 12 || Buffer.byteLength(senha, "utf8") > 72) {
    throw new Error("A senha deve ter ao menos 12 caracteres e no máximo 72 bytes.");
  }
}

export async function perguntarTexto(pergunta, entrada = process.stdin, saida = process.stdout) {
  const terminal = createInterface({ input: entrada, output: saida });
  try {
    return (await terminal.question(pergunta)).trim();
  } finally {
    terminal.close();
  }
}

export async function perguntarSenhaOculta(pergunta, entrada = process.stdin, saida = process.stdout) {
  if (!entrada.isTTY || typeof entrada.setRawMode !== "function") {
    throw new Error("Execute este comando em um terminal interativo para digitar a senha com segurança.");
  }

  emitKeypressEvents(entrada);
  try {
    entrada.setRawMode(true);
  } catch {
    throw new Error("O terminal não permitiu ocultar a senha. Use a alternativa segura documentada no README.");
  }
  entrada.resume();
  saida.write(pergunta);

  return new Promise((resolve, reject) => {
    let senha = "";
    const concluir = (erro) => {
      entrada.removeListener("keypress", aoDigitar);
      entrada.setRawMode(false);
      saida.write("\n");
      if (erro) {
        senha = "";
        reject(erro);
      }
      else resolve(senha);
    };

    const aoDigitar = (caractere, tecla) => {
      if (tecla?.ctrl && tecla.name === "c") {
        concluir(new Error("Operação cancelada."));
      } else if (tecla?.name === "return" || caractere === "\n" || caractere === "\r") {
        concluir();
      } else if (tecla?.name === "backspace") {
        senha = Array.from(senha).slice(0, -1).join("");
      } else if (caractere && !tecla?.ctrl && !tecla?.meta) {
        senha += caractere;
      }
    };

    entrada.on("keypress", aoDigitar);
  });
}

export function validarConfirmacaoSenhaAdmin(senha, confirmacao) {
  if (senha !== confirmacao) throw new Error("As senhas digitadas não coincidem.");
  validarSenhaAdmin(senha);
}

export function decodificarEntradaRedefinicao(base64) {
  if (typeof base64 !== "string" || Buffer.byteLength(base64, "utf8") > 8192) {
    throw new Error("Entrada PowerShell excede o limite permitido.");
  }
  const conteudo = base64.trim();
  if (!conteudo || !/^[A-Za-z0-9+/]+={0,2}$/.test(conteudo)) {
    throw new Error("Entrada PowerShell inválida.");
  }

  let dados;
  try {
    dados = JSON.parse(Buffer.from(conteudo, "base64").toString("utf8"));
  } catch {
    throw new Error("Entrada PowerShell inválida.");
  }
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    throw new Error("Entrada PowerShell inválida.");
  }
  for (const campo of ["emailAtual", "novoEmail", "senha", "confirmacao"]) {
    if (typeof dados[campo] !== "string") throw new Error("Entrada PowerShell inválida.");
  }
  return dados;
}

const mensagensSegurasRedefinicao = new Set([
  "DATABASE_URL não está configurada no ambiente ou no .env da raiz do projeto.",
  "O terminal não permitiu ocultar a senha. Use a alternativa segura documentada no README.",
  "Entrada PowerShell excede o limite permitido.",
  "Entrada PowerShell inválida.",
  "Administrador não encontrado.",
  "O novo e-mail já está em uso por outra conta.",
  "As senhas digitadas não coincidem.",
  "A senha deve ter ao menos 12 caracteres e no máximo 72 bytes.",
  "Informe um endereço de e-mail válido, com até 254 caracteres.",
  "Execute este comando em um terminal interativo para digitar a senha com segurança.",
  "Operação cancelada.",
]);

export function formatarFalhaRedefinicaoSegura(etapa, erro) {
  if (mensagensSegurasRedefinicao.has(erro?.message)) return erro.message;

  const codigos = [...new Set((erro?.errors ?? [erro])
    .map((item) => item?.code)
    .filter((codigo) => typeof codigo === "string" && /^(?:[A-Z][A-Z0-9_]{1,39}|[0-9A-Z]{5})$/.test(codigo)))];
  const tipo = typeof erro?.name === "string" && /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(erro.name)
    ? erro.name
    : "Erro";
  const detalheTecnico = [
    `Tipo: ${tipo}`,
    codigos.length ? `código(s): ${codigos.join(", ")}` : "sem código de erro",
  ].join("; ");
  const orientacao = etapa === "leitura dos dados no terminal"
    ? "use o bloco PowerShell com SecureString documentado no README"
    : etapa === "conexão com o PostgreSQL"
      ? "confira se o serviço está ativo e se a aplicação carrega a configuração local correta"
      : "confira essa etapa e o estado do schema; não compartilhe credenciais ou mensagens brutas";
  return `Falha na etapa: ${etapa} (${detalheTecnico}). Orientação: ${orientacao}. Nenhuma mensagem bruta ou credencial foi exibida.`;
}
