import {
  billingLessonLevelId,
  billingResourceExists,
  billingUserExists,
  billingUserSummary,
} from "./content";
import { getBillingRepository } from "./repository";
import { createBillingService } from "./service";

/** Service billing produksi; memakai database MySQL aplikasi. */
export async function getBillingService() {
  const repo = await getBillingRepository();
  return createBillingService(repo, {
    resourceExists: billingResourceExists,
    getLessonLevelId: billingLessonLevelId,
    userExists: billingUserExists,
    getUserSummary: billingUserSummary,
  });
}

/**
 * Dipakai endpoint konten lama agar tetap berjalan ketika database belum siap
 * (mis. unit test tanpa DATABASE_URL). Bila database tersedia, service asli dipakai.
 */
export async function getBillingServiceOrNull() {
  try {
    return await getBillingService();
  } catch {
    return null;
  }
}

export type { BillingActor, BillingService } from "./service";
export { BILLING_LIMITS } from "./constants";
