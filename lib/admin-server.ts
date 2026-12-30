import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import prisma from "@/lib/prisma";
import {
  ADMIN_SESSION_COOKIE,
  autorizarAdministrador,
  lerTokenSessaoAdmin,
  type IdentidadeAdmin,
} from "@/lib/admin-auth";

export async function obterUsuarioSessao(): Promise<IdentidadeAdmin & { tipo: string } | null> {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) return null;

  const token = (await cookies()).get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;

  const sessao = lerTokenSessaoAdmin(token, secret);
  if (!sessao) return null;

  const usuario = await prisma.usuario.findUnique({
    where: { id: sessao.userId },
    select: { id: true, nome: true, email: true, tipo: true },
  });
  return usuario;
}

export async function obterAdministradorAtual(): Promise<IdentidadeAdmin | null> {
  const usuario = await autorizarAdministrador(obterUsuarioSessao);
  if (!usuario) return null;
  return { id: usuario.id, nome: usuario.nome, email: usuario.email };
}

export async function autorizarAdministradorApi(): Promise<IdentidadeAdmin | null> {
  const usuario = await autorizarAdministrador(obterUsuarioSessao);
  if (!usuario) return null;
  return { id: usuario.id, nome: usuario.nome, email: usuario.email };
}

export async function exigirAdministradorPagina() {
  const administrador = await obterAdministradorAtual();
  if (!administrador) redirect("/admin/login");
  return administrador;
}
