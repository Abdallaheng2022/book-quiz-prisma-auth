// =====================================================================
// File: src/infrastructure/bcrypt-password-hasher.ts  (Infrastructure)
// EN: Implements IPasswordHasher with bcrypt.
//     bcrypt is SLOW on purpose and adds a random SALT to every password,
//     so the same password gives a different hash for every user.
// AR: يطبّق IPasswordHasher باستخدام bcrypt.
//     ‏bcrypt بطيء عمداً ويضيف "ملحاً" (salt) عشوائياً لكل كلمة مرور،
//     فتعطي نفس كلمة المرور بصمة مختلفة لكل مستخدم.
// =====================================================================

import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";

import type { IPasswordHasher } from "../application/auth.ports.js";

export class BcryptPasswordHasher implements IPasswordHasher {
  readonly dummyHash: string;

  // EN: rounds = cost factor. +1 doubles the time. 12 ≈ 0.35 s per hash.
  // AR: ‏rounds = معامل الكلفة. كل +1 يضاعف الوقت. 12 ≈ 0.35 ثانية لكل بصمة.
  constructor(private readonly rounds: number) {
    this.dummyHash = bcrypt.hashSync(randomUUID(), rounds);
  }

  hash(plainPassword: string): Promise<string> {
    return bcrypt.hash(plainPassword, this.rounds);
  }

  // EN: bcrypt reads the salt and cost from the stored hash itself,
  //     which is why we never create a new salt at login.
  // AR: ‏bcrypt يقرأ الملح والكلفة من البصمة المخزّنة نفسها،
  //     ولهذا لا نولّد ملحاً جديداً عند الدخول.
  verify(plainPassword: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, passwordHash);
  }
}
