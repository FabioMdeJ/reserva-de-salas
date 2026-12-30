import Link from "next/link";
import prisma from "@/lib/prisma";
import AdminNav from "@/app/admin/admin-nav";
import { exigirAdministradorPagina } from "@/lib/admin-server";

export default async function AdminPage() {
  const administrador = await exigirAdministradorPagina();
  const [total, ativas] = await Promise.all([
    prisma.sala.count(),
    prisma.sala.count({ where: { ativa: true } }),
  ]);

  const indicadores = [
    { titulo: "Total de salas", valor: total },
    { titulo: "Salas ativas", valor: ativas },
    { titulo: "Salas inativas", valor: total - ativas },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AdminNav nome={administrador.nome} />
      <main className="mx-auto max-w-7xl px-6 py-10">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">Visão geral</p>
        <h1 className="mt-2 text-3xl font-bold">Painel administrativo</h1>
        <p className="mt-2 text-slate-600">Acompanhe as salas e acesse as ferramentas de gestão.</p>

        <section aria-label="Indicadores de salas" className="mt-8 grid gap-4 sm:grid-cols-3">
          {indicadores.map((indicador) => (
            <article key={indicador.titulo} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-sm text-slate-600">{indicador.titulo}</p>
              <p className="mt-2 text-3xl font-bold">{indicador.valor}</p>
            </article>
          ))}
        </section>

        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">Gerenciamento</h2>
          <p className="mt-2 text-slate-600">Cadastre espaços, atualize preços e descrições, ou altere a disponibilidade das salas.</p>
          <Link href="/admin/salas" className="mt-5 inline-flex rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-500">
            Gerenciar salas
          </Link>
        </section>
      </main>
    </div>
  );
}
