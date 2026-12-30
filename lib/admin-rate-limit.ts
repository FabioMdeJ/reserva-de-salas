import { createHmac, randomUUID } from "node:crypto";
import { isIP } from "node:net";
import type { PrismaClient } from "../generated/prisma/client";

export const JANELA_LOGIN_MS = 15 * 60 * 1000;
export const LIMITE_TENTATIVAS_CONTA = 10;
export const LIMITE_TENTATIVAS_IP = 30;
const RETENCAO_MS = 24 * 60 * 60 * 1000;
const SQL_INCREMENTAR_RATE_LIMIT = `
  INSERT INTO "AdminLoginRateLimit" ("id", "chave", "tentativas", "janelaIniciadaEm", "updatedAt")
  VALUES ($1, $2, 1, $3, $3)
  ON CONFLICT ("chave") DO UPDATE SET
    "tentativas" = CASE
      WHEN "AdminLoginRateLimit"."janelaIniciadaEm" <= $3 - INTERVAL '15 minutes' THEN 1
      WHEN "AdminLoginRateLimit"."tentativas" <= $4 THEN "AdminLoginRateLimit"."tentativas" + 1
      ELSE "AdminLoginRateLimit"."tentativas"
    END,
    "janelaIniciadaEm" = CASE
      WHEN "AdminLoginRateLimit"."janelaIniciadaEm" <= $3 - INTERVAL '15 minutes' THEN $3
      ELSE "AdminLoginRateLimit"."janelaIniciadaEm"
    END,
    "updatedAt" = $3
  RETURNING "tentativas", "janelaIniciadaEm"
`;

export type ContadorLogin = { tentativas: number; janelaIniciadaEm: Date };
export type OperacoesRateLimit = {
  limparAntes: (data: Date) => Promise<void>;
  incrementar: (chave: string, limite: number, agora: Date) => Promise<ContadorLogin>;
  remover: (chave: string) => Promise<void>;
};
export type RateLimitStore = {
  transacionar: <T>(operacao: (tx: OperacoesRateLimit) => Promise<T>) => Promise<T>;
};

export type ResultadoLimiteLogin = {
  bloqueada: "conta" | "ip" | null;
  aguardarSegundos: number;
};

function chaveProtegida(secret: string, escopo: string, valor: string) {
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("ADMIN_SESSION_SECRET deve ter pelo menos 32 bytes.");
  }
  return createHmac("sha256", secret).update(escopo).update("\0").update(valor).digest("hex");
}

export function obterIpCliente(headers: Headers): string {
  const encaminhados = headers.get("x-forwarded-for")?.split(",").map((ip) => ip.trim()) ?? [];
  const real = headers.get("x-real-ip")?.trim();
  const candidato = encaminhados[0] || real || "";
  return isIP(candidato) ? candidato : "unknown";
}

export async function verificarLimiteLogin(
  store: RateLimitStore,
  dados: { adminId: string | null; ip: string; secret: string },
  agoraMs = Date.now(),
): Promise<ResultadoLimiteLogin> {
  const agora = new Date(agoraMs);
  const contaKey = dados.adminId
    ? chaveProtegida(dados.secret, "admin-account", dados.adminId)
    : null;
  const ipKey = chaveProtegida(dados.secret, "client-ip", dados.ip);

  return store.transacionar(async (tx) => {
    await tx.limparAntes(new Date(agoraMs - RETENCAO_MS));
    const [conta, ip] = await Promise.all([
      contaKey ? tx.incrementar(contaKey, LIMITE_TENTATIVAS_CONTA, agora) : Promise.resolve(null),
      tx.incrementar(ipKey, LIMITE_TENTATIVAS_IP, agora),
    ]);
    const contaBloqueada = !!conta && conta.tentativas > LIMITE_TENTATIVAS_CONTA;
    const ipBloqueado = ip.tentativas > LIMITE_TENTATIVAS_IP;
    const bloqueada = ipBloqueado ? "ip" : contaBloqueada ? "conta" : null;
    const contadoresBloqueados = [
      ...(contaBloqueada && conta ? [conta] : []),
      ...(ipBloqueado ? [ip] : []),
    ];
    const aguardarSegundos = contadoresBloqueados.length
      ? Math.max(...contadoresBloqueados.map((contador) => Math.max(
        1,
        Math.ceil((contador.janelaIniciadaEm.getTime() + JANELA_LOGIN_MS - agoraMs) / 1000),
      )))
      : 0;

    return { bloqueada, aguardarSegundos };
  });
}

export async function limparLimitesLogin(
  store: RateLimitStore,
  dados: { adminId: string; ip: string; secret: string },
) {
  const keys = [
    chaveProtegida(dados.secret, "admin-account", dados.adminId),
    chaveProtegida(dados.secret, "client-ip", dados.ip),
  ];
  await store.transacionar(async (tx) => {
    await Promise.all(keys.map((key) => tx.remover(key)));
  });
}

type PrismaRateLimitClient = Pick<PrismaClient, "$transaction">;

export function criarRateLimitStore(database: PrismaRateLimitClient): RateLimitStore {
  return {
    transacionar: (operacao) => database.$transaction((tx) => operacao({
      limparAntes: async (data) => {
        await tx.$executeRaw`DELETE FROM "AdminLoginRateLimit" WHERE "janelaIniciadaEm" < ${data}`;
      },
      incrementar: async (chave, limite, agora) => {
        const rows = await tx.$queryRawUnsafe<ContadorLogin[]>(
          SQL_INCREMENTAR_RATE_LIMIT,
          randomUUID(),
          chave,
          agora,
          limite,
        );
        return rows[0];
      },
      remover: async (chave) => {
        await tx.$executeRaw`DELETE FROM "AdminLoginRateLimit" WHERE "chave" = ${chave}`;
      },
    })),
  };
}
