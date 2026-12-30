"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AdminNav({ nome }: { nome: string }) {
  const router = useRouter();
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState("");

  async function sair() {
    setSaindo(true);
    setErro("");
    try {
      const resposta = await fetch("/api/admin/logout", { method: "POST" });
      if (!resposta.ok) throw new Error();
      router.replace("/admin/login");
      router.refresh();
    } catch {
      setErro("Não foi possível encerrar a sessão. Tente novamente.");
      setSaindo(false);
    }
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div className="flex flex-wrap items-center gap-6">
          <Link href="/admin" className="text-lg font-bold tracking-tight">
            Reserva<span className="text-blue-600">Fácil</span>
            <span className="ml-2 text-sm font-medium text-slate-500">Admin</span>
          </Link>
          <nav aria-label="Navegação administrativa" className="flex gap-4 text-sm font-medium">
            <Link className="text-slate-600 hover:text-blue-700" href="/admin">Painel</Link>
            <Link className="text-slate-600 hover:text-blue-700" href="/admin/salas">Salas</Link>
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-slate-600 sm:inline">{nome}</span>
          <button
            type="button"
            onClick={sair}
            disabled={saindo}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {saindo ? "Saindo..." : "Sair"}
          </button>
        </div>
      </div>
      {erro && <p role="alert" className="mx-auto max-w-7xl px-6 pb-3 text-sm text-red-700">{erro}</p>}
    </header>
  );
}
