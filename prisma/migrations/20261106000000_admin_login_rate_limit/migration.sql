CREATE TABLE "AdminLoginRateLimit" (
    "id" TEXT NOT NULL,
    "chave" VARCHAR(64) NOT NULL,
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "janelaIniciadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdminLoginRateLimit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AdminLoginRateLimit_chave_key" ON "AdminLoginRateLimit"("chave");
CREATE INDEX "AdminLoginRateLimit_janelaIniciadaEm_idx" ON "AdminLoginRateLimit"("janelaIniciadaEm");
