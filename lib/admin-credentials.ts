import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { IdentidadeAdmin, UsuarioAdmin } from "./admin-auth";

let hashFicticioPromise: Promise<string> | undefined;

function obterHashFicticio() {
  hashFicticioPromise ??= bcrypt.hash(randomBytes(32).toString("hex"), 12);
  return hashFicticioPromise;
}

export async function compararSenhaFicticia(senha: string) {
  await bcrypt.compare(senha, await obterHashFicticio());
}

export async function autenticarAdministrador(
  email: string,
  senha: string,
  buscarUsuario: (email: string) => Promise<UsuarioAdmin | null>,
): Promise<IdentidadeAdmin | null> {
  const emailNormalizado = email.trim().toLowerCase();
  const usuario = await buscarUsuario(emailNormalizado);
  const hashValido = typeof usuario?.senha === "string" && /^\$2[aby]\$\d{2}\$/.test(usuario.senha);
  const hash = hashValido ? usuario.senha : await obterHashFicticio();

  let senhaCorreta = false;
  try {
    senhaCorreta = await bcrypt.compare(senha, hash);
  } catch {
    senhaCorreta = false;
  }

  if (!usuario || usuario.tipo !== "ADMIN" || !hashValido || !senhaCorreta) {
    return null;
  }

  return { id: usuario.id, nome: usuario.nome, email: usuario.email };
}
