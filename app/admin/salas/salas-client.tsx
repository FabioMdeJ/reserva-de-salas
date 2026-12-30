"use client";

import { useState, type FormEvent } from "react";

type SalaAdmin = {
  id: string;
  nome: string;
  descricao: string | null;
  valorHora: string;
  ativa: boolean;
  _count: { reservas: number };
};

type Rascunho = { nome: string; descricao: string; valorHora: string };

function criarRascunhos(salas: SalaAdmin[]) {
  return Object.fromEntries(salas.map((sala) => [sala.id, {
    nome: sala.nome,
    descricao: sala.descricao ?? "",
    valorHora: sala.valorHora,
  } satisfies Rascunho]));
}

export default function SalasClient({ salasIniciais }: { salasIniciais: SalaAdmin[] }) {
  const [salas, setSalas] = useState(salasIniciais);
  const [rascunhos, setRascunhos] = useState<Record<string, Rascunho>>(() => criarRascunhos(salasIniciais));
  const [novaSala, setNovaSala] = useState<Rascunho>({ nome: "", descricao: "", valorHora: "" });
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");

  async function respostaApi(url: string, init: RequestInit) {
    const resposta = await fetch(url, init);
    const dados = await resposta.json().catch(() => null);
    if (!resposta.ok) {
      throw new Error(typeof dados?.mensagem === "string" ? dados.mensagem : "Não foi possível concluir a operação.");
    }
    return dados;
  }

  async function recarregarSalas() {
    const dados: SalaAdmin[] = await respostaApi("/api/admin/salas", { cache: "no-store" });
    setSalas(dados);
    setRascunhos(criarRascunhos(dados));
  }

  async function cadastrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCarregando(true);
    setErro("");
    setMensagem("");
    try {
      await respostaApi("/api/admin/salas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(novaSala),
      });
      setNovaSala({ nome: "", descricao: "", valorHora: "" });
      await recarregarSalas();
      setMensagem("Sala cadastrada.");
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível cadastrar a sala.");
    } finally {
      setCarregando(false);
    }
  }

  async function salvar(salaId: string) {
    setCarregando(true);
    setErro("");
    setMensagem("");
    try {
      await respostaApi(`/api/admin/salas/${encodeURIComponent(salaId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rascunhos[salaId]),
      });
      await recarregarSalas();
      setMensagem("Alterações salvas.");
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível atualizar a sala.");
    } finally {
      setCarregando(false);
    }
  }

  async function alternarAtiva(sala: SalaAdmin) {
    setCarregando(true);
    setErro("");
    setMensagem("");
    try {
      await respostaApi(`/api/admin/salas/${encodeURIComponent(sala.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ativa: !sala.ativa }),
      });
      await recarregarSalas();
      setMensagem(sala.ativa ? "Sala desativada. O histórico foi preservado." : "Sala ativada.");
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível alterar a sala.");
    } finally {
      setCarregando(false);
    }
  }

  async function excluir(sala: SalaAdmin) {
    if (!window.confirm(`Excluir definitivamente a sala “${sala.nome}”?`)) return;
    setCarregando(true);
    setErro("");
    setMensagem("");
    try {
      await respostaApi(`/api/admin/salas/${encodeURIComponent(sala.id)}`, { method: "DELETE" });
      await recarregarSalas();
      setMensagem("Sala excluída.");
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível excluir a sala.");
      try { await recarregarSalas(); } catch { /* Mantém a mensagem original da operação. */ }
    } finally {
      setCarregando(false);
    }
  }

  function atualizarRascunho(salaId: string, campo: keyof Rascunho, valor: string) {
    setRascunhos((atuais) => ({
      ...atuais,
      [salaId]: { ...atuais[salaId], [campo]: valor },
    }));
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Cadastrar sala</h2>
        <form onSubmit={cadastrar} className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium">
            Nome
            <input required minLength={2} maxLength={120} value={novaSala.nome} onChange={(event) => setNovaSala({ ...novaSala, nome: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="text-sm font-medium">
            Valor por hora (R$)
            <input required type="number" min="0.01" max="99999999.99" step="0.01" value={novaSala.valorHora} onChange={(event) => setNovaSala({ ...novaSala, valorHora: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <label className="text-sm font-medium md:col-span-2">
            Descrição (opcional)
            <textarea maxLength={1000} rows={2} value={novaSala.descricao} onChange={(event) => setNovaSala({ ...novaSala, descricao: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
          <button disabled={carregando} className="rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-500 disabled:opacity-50 md:col-span-2">
            Cadastrar sala
          </button>
        </form>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Todas as salas</h2>
            <p className="mt-1 text-sm text-slate-600">Salas com reservas vinculadas podem ser desativadas, mas não excluídas.</p>
          </div>
          <span className="text-sm text-slate-500">{salas.length} sala(s)</span>
        </div>
        {erro && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
        {mensagem && <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{mensagem}</p>}
        {salas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">Ainda não há salas cadastradas.</p>
        ) : (
          <div className="space-y-4">
            {salas.map((sala) => {
              const rascunho = rascunhos[sala.id] ?? { nome: sala.nome, descricao: sala.descricao ?? "", valorHora: sala.valorHora };
              return (
                <article key={sala.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{sala.nome}</h3>
                      <p className="mt-1 text-sm text-slate-600">{sala.ativa ? "Ativa" : "Inativa"} · {sala._count.reservas} reserva(s) vinculada(s)</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={carregando} onClick={() => alternarAtiva(sala)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">
                        {sala.ativa ? "Desativar" : "Ativar"}
                      </button>
                      {sala._count.reservas === 0 ? (
                        <button type="button" disabled={carregando} onClick={() => excluir(sala)} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                          Excluir
                        </button>
                      ) : (
                        <span className="self-center text-xs text-slate-500">Exclusão indisponível: há histórico.</span>
                      )}
                    </div>
                  </div>
                  <form onSubmit={(event) => { event.preventDefault(); void salvar(sala.id); }} className="grid gap-4 md:grid-cols-2">
                    <label className="text-sm font-medium">
                      Nome
                      <input required minLength={2} maxLength={120} value={rascunho.nome} onChange={(event) => atualizarRascunho(sala.id, "nome", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                    </label>
                    <label className="text-sm font-medium">
                      Valor por hora (R$)
                      <input required type="number" min="0.01" max="99999999.99" step="0.01" value={rascunho.valorHora} onChange={(event) => atualizarRascunho(sala.id, "valorHora", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                    </label>
                    <label className="text-sm font-medium md:col-span-2">
                      Descrição (opcional)
                      <textarea maxLength={1000} rows={2} value={rascunho.descricao} onChange={(event) => atualizarRascunho(sala.id, "descricao", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                    </label>
                    <button disabled={carregando} className="rounded-lg border border-blue-200 px-4 py-2 font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50 md:col-span-2">
                      Salvar alterações
                    </button>
                  </form>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
