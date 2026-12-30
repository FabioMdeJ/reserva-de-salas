"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEnviando(true);
    setErro("");
    try {
      const resposta = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha }),
      });
      const dados = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(dados?.mensagem ?? "Não foi possível entrar.");
      router.replace("/admin");
      router.refresh();
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível entrar.");
      setEnviando(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-12">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <Link href="/" className="text-lg font-bold tracking-tight">
          Reserva<span className="text-blue-600">Fácil</span>
        </Link>
        <p className="mt-8 text-sm font-semibold uppercase tracking-wider text-blue-700">Área administrativa</p>
        <h1 className="mt-2 text-3xl font-bold">Entrar</h1>
        <p className="mt-2 text-sm text-slate-600">Acesse com a conta administrativa provisionada para este sistema.</p>
        <form onSubmit={entrar} className="mt-6 space-y-4">
          <label className="block text-sm font-medium" htmlFor="admin-email">
            E-mail
            <input
              id="admin-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm font-medium" htmlFor="admin-password">
            Senha
            <input
              id="admin-password"
              name="senha"
              type="password"
              autoComplete="current-password"
              required
              maxLength={72}
              value={senha}
              onChange={(event) => setSenha(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
          <button
            type="submit"
            disabled={enviando}
            className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {enviando ? "Validando..." : "Entrar"}
          </button>
        </form>
        <p className="mt-5 text-xs text-slate-500">O acesso é restrito; não há cadastro administrativo nesta página.</p>
      </section>
    </main>
  );
}
