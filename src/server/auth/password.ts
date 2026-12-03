import { hashPassword, verifyPassword } from "better-auth/crypto";
import { compare } from "bcryptjs";

export const password = {
  hash: hashPassword,
  async verify({ hash, password: value }: { hash: string; password: string }) {
    // Imported accounts retain their existing bcrypt hash; new passwords use Better Auth scrypt.
    return /^\$2[aby]\$/.test(hash) ? compare(value, hash) : verifyPassword({ hash, password: value });
  },
};
