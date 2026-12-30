-- CreateTable
CREATE TABLE "zentra_api_token" (
    "id" TEXT NOT NULL,
    "token" VARCHAR(500) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "expirationMinutes" INTEGER NOT NULL DEFAULT 60,
    "revoked" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" VARCHAR(36) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "zentra_api_token_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "zentra_api_token_token_key" ON "zentra_api_token"("token");
