-- Expression index, written by hand: it is not in schema.prisma.
-- The same email in a different letter case is the same user.
-- CreateIndex
CREATE UNIQUE INDEX "User_email_lower_key" ON "User"(lower("email"));
