import AdminNav from "@/app/admin/admin-nav";
import SalasClient from "@/app/admin/salas/salas-client";
import { exigirAdministradorPagina } from "@/lib/admin-server";
import prisma from "@/lib/prisma";
import { listarTodasSalas } from "@/lib/sala-admin-service";

export default async function AdminSalasPage() {
  const administrador = await exigirAdministradorPagina();
  const registros = await listarTodasSalas(prisma);
  const salas = registros.map((sala) => ({
    ...sala,
    valorHora: sala.valorHora.toString(),
  }));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AdminNav nome={administrador.nome} />
      <main className="mx-auto max-w-7xl space-y-8 px-6 py-10">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">Administração</p>
          <h1 className="mt-2 text-3xl font-bold">Gerenciar salas</h1>
          <p className="mt-2 text-slate-600">Edite os dados e controle quais espaços aparecem para visitantes.</p>
        </div>
        <SalasClient salasIniciais={salas} />
      </main>
    </div>
  );
}
