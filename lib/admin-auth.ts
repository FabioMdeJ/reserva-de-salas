import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const ADMIN_SESSION_COOKIE = "reserva_admin_session";
export const ADMIN_SESSION_DURATION_SECONDS = 8 * 60 * 60;

export type UsuarioAdmin = {
  id: string;
  nome: string;
  email: string;
  senha: string;
  tipo: string;
};

export type IdentidadeAdmin = Pick<UsuarioAdmin, "id" | "nome" | "email">;

function obterChaveSessao(secret: string) {
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("ADMIN_SESSION_SECRET deve ter pelo menos 32 bytes.");
  }

  return createHash("sha256").update(secret, "utf8").digest();
}

export function criarTokenSessaoAdmin(
  userId: string,
  secret: string,
  agoraMs = Date.now(),
) {
  const chave = obterChaveSessao(secret);
  const iv = randomBytes(12);
  const cifra = createCipheriv("aes-256-gcm", chave, iv);
  const payload = Buffer.from(JSON.stringify({
    sub: userId,
    exp: Math.floor(agoraMs / 1000) + ADMIN_SESSION_DURATION_SECONDS,
  }));
  const conteudo = Buffer.concat([cifra.update(payload), cifra.final()]);

  return [iv, cifra.getAuthTag(), conteudo]
    .map((parte) => parte.toString("base64url"))
    .join(".");
}

export function lerTokenSessaoAdmin(
  token: string,
  secret: string,
  agoraMs = Date.now(),
): { userId: string; expiraEm: number } | null {
  try {
    if (token.length > 4096) return null;
    const [ivTexto, tagTexto, conteudoTexto, extra] = token.split(".");
    if (!ivTexto || !tagTexto || !conteudoTexto || extra !== undefined) return null;

    const iv = Buffer.from(ivTexto, "base64url");
    const tag = Buffer.from(tagTexto, "base64url");
    const conteudo = Buffer.from(conteudoTexto, "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decifra = createDecipheriv("aes-256-gcm", obterChaveSessao(secret), iv);
    decifra.setAuthTag(tag);
    const payload = Buffer.concat([decifra.update(conteudo), decifra.final()]).toString("utf8");
    const parsed: unknown = JSON.parse(payload);
    if (!parsed || typeof parsed !== "object") return null;
    const sessao = parsed as { sub?: unknown; exp?: unknown };
    if (
      typeof sessao.sub !== "string" || sessao.sub.length === 0 ||
      typeof sessao.exp !== "number" || !Number.isSafeInteger(sessao.exp) ||
      sessao.exp <= Math.floor(agoraMs / 1000)
    ) {
      return null;
    }

    return { userId: sessao.sub, expiraEm: sessao.exp };
  } catch {
    return null;
  }
}

export function usuarioPodeAdministrar(usuario: { tipo: string } | null | undefined): boolean {
  return usuario?.tipo === "ADMIN";
}

export async function autorizarAdministrador<T extends { tipo: string }>(
  obterUsuario: () => Promise<T | null>,
): Promise<T | null> {
  const usuario = await obterUsuario();
  return usuarioPodeAdministrar(usuario) ? usuario : null;
}
