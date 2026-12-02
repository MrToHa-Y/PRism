-- DropIndex
DROP INDEX "Analysis_repositoryId_prNumber_headSha_key";

-- CreateIndex
CREATE UNIQUE INDEX "Analysis_repositoryId_prNumber_headSha_isReference_key" ON "Analysis"("repositoryId", "prNumber", "headSha", "isReference");

