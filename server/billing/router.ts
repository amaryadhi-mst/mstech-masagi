import { z } from "zod";
import {
  adminProcedure,
  protectedProcedure,
  publicProcedure,
  router,
} from "../_core/trpc";
import { BILLING_LIMITS, BILLING_ORDER_STATUSES, BILLING_PRODUCT_TYPES } from "./constants";
import { getBillingService, type BillingService } from "./index";
import { BILLING_RESOURCE_TYPES } from "../../drizzle/billingSchema";

const grantSchema = z
  .object({
    resourceType: z.enum(BILLING_RESOURCE_TYPES),
    resourceId: z.number().int().nonnegative(),
  })
  .strict();

const dateStringSchema = z
  .string()
  .refine(value => Number.isFinite(Date.parse(value)), "Tanggal tidak valid.");

const durationSchema = z
  .number()
  .int()
  .min(1)
  .max(BILLING_LIMITS.maxDurationDays)
  .nullable();

const createProductSchema = z
  .object({
    code: z.string().trim().min(1).max(64).optional(),
    slug: z.string().trim().min(1).max(180).optional(),
    name: z.string().trim().min(1).max(150),
    description: z.string().max(5000).nullable().optional(),
    productType: z.enum(BILLING_PRODUCT_TYPES),
    price: z.number().int().min(1),
    accessDurationDays: durationSchema.optional(),
    isActive: z.boolean().optional(),
    isPublic: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
    grants: z.array(grantSchema).min(1),
  })
  .strict();

const updateProductSchema = z
  .object({
    id: z.number().int().positive(),
    code: z.string().trim().min(1).max(64).optional(),
    slug: z.string().trim().min(1).max(180).optional(),
    name: z.string().trim().min(1).max(150).optional(),
    description: z.string().max(5000).nullable().optional(),
    productType: z.enum(BILLING_PRODUCT_TYPES).optional(),
    price: z.number().int().min(1).optional(),
    accessDurationDays: durationSchema.optional(),
    isActive: z.boolean().optional(),
    isPublic: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
    grants: z.array(grantSchema).min(1).optional(),
  })
  .strict();

const bankAccountSchema = z
  .object({
    bankName: z.string().trim().min(1).max(100),
    accountNumber: z.string().trim().min(1).max(50),
    accountHolder: z.string().trim().min(1).max(150),
    branch: z.string().max(150).nullable().optional(),
    notes: z.string().max(255).nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  })
  .strict();

const updateBankAccountSchema = z
  .object({
    id: z.number().int().positive(),
    bankName: z.string().trim().min(1).max(100).optional(),
    accountNumber: z.string().trim().min(1).max(50).optional(),
    accountHolder: z.string().trim().min(1).max(150).optional(),
    branch: z.string().max(150).nullable().optional(),
    notes: z.string().max(255).nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  })
  .strict();

const enrollmentSchema = z
  .object({
    userId: z.number().int().positive(),
    productId: z.number().int().positive().nullable().optional(),
    resource: grantSchema.nullable().optional(),
    startsAt: dateStringSchema.optional(),
    durationDays: durationSchema.optional(),
    extendFromCurrent: z.boolean().optional(),
    note: z.string().max(500).nullable().optional(),
  })
  .strict();

export function createBillingRouter(
  provider: () => Promise<BillingService> = getBillingService,
) {
  const member = protectedProcedure.use(async ({ ctx, next }) => {
    const billing = await provider();
    return next({ ctx: { ...ctx, billing } });
  });
  const admin = adminProcedure.use(async ({ ctx, next }) => {
    const billing = await provider();
    return next({ ctx: { ...ctx, billing } });
  });

  return router({
    catalog: router({
      list: publicProcedure
        .input(
          z
            .object({
              q: z.string().max(200).optional(),
              productType: z.enum(BILLING_PRODUCT_TYPES).optional(),
            })
            .strict()
            .optional(),
        )
        .query(async ({ input }) =>
          (await provider()).listCatalog(input ?? {}),
        ),
      getBySlug: publicProcedure
        .input(z.object({ slug: z.string().min(1).max(180) }).strict())
        .query(async ({ input }) =>
          (await provider()).getCatalogProduct(input.slug),
        ),
    }),

    bankAccounts: router({
      listActive: publicProcedure.query(async () =>
        (await provider()).listActiveBankAccounts(),
      ),
    }),

    access: router({
      me: member.query(({ ctx }) => ctx.billing.getMyAccess(ctx.user)),
      check: member
        .input(
          z
            .object({
              resourceType: z.enum(BILLING_RESOURCE_TYPES),
              resourceId: z.number().int().nonnegative(),
            })
            .strict(),
        )
        .query(({ ctx, input }) =>
          ctx.billing.checkAccess(ctx.user, input),
        ),
    }),

    orders: router({
      create: member
        .input(
          z
            .object({
              productId: z.number().int().positive(),
              note: z.string().max(500).optional(),
            })
            .strict(),
        )
        .mutation(({ ctx, input }) => ctx.billing.createOrder(ctx.user, input)),
      myList: member
        .input(
          z
            .object({ status: z.enum(BILLING_ORDER_STATUSES).optional() })
            .strict()
            .optional(),
        )
        .query(({ ctx, input }) =>
          ctx.billing.listMyOrders(ctx.user, input ?? {}),
        ),
      get: member
        .input(z.object({ orderNo: z.string().min(1).max(32) }).strict())
        .query(({ ctx, input }) =>
          ctx.billing.getOrder(ctx.user, input.orderNo),
        ),
      cancel: member
        .input(
          z
            .object({
              orderNo: z.string().min(1).max(32),
              note: z.string().max(500).optional(),
            })
            .strict(),
        )
        .mutation(({ ctx, input }) =>
          ctx.billing.cancelOrder(ctx.user, input),
        ),
    }),

    admin: router({
      products: router({
        list: admin.query(({ ctx }) =>
          ctx.billing.listAdminProducts(ctx.user),
        ),
        create: admin
          .input(createProductSchema)
          .mutation(({ ctx, input }) =>
            ctx.billing.createProduct(ctx.user, input),
          ),
        update: admin
          .input(updateProductSchema)
          .mutation(({ ctx, input }) =>
            ctx.billing.updateProduct(ctx.user, input),
          ),
      }),

      orders: router({
        list: admin
          .input(
            z
              .object({
                status: z
                  .enum([...BILLING_ORDER_STATUSES, "all"] as const)
                  .optional(),
                q: z.string().max(200).optional(),
              })
              .strict()
              .optional(),
          )
          .query(({ ctx, input }) =>
            ctx.billing.listAdminOrders(ctx.user, input ?? {}),
          ),
        get: admin
          .input(z.object({ orderNo: z.string().min(1).max(32) }).strict())
          .query(({ ctx, input }) =>
            ctx.billing.getAdminOrder(ctx.user, input.orderNo),
          ),
        approve: admin
          .input(
            z
              .object({
                orderNo: z.string().min(1).max(32),
                note: z.string().max(500).optional(),
              })
              .strict(),
          )
          .mutation(({ ctx, input }) =>
            ctx.billing.approveOrder(ctx.user, input),
          ),
        reject: admin
          .input(
            z
              .object({
                orderNo: z.string().min(1).max(32),
                reason: z.string().trim().min(1).max(500),
              })
              .strict(),
          )
          .mutation(({ ctx, input }) =>
            ctx.billing.rejectOrder(ctx.user, input),
          ),
      }),

      enrollments: router({
        listByUser: admin
          .input(z.object({ userId: z.number().int().positive() }).strict())
          .query(({ ctx, input }) =>
            ctx.billing.listUserEnrollments(ctx.user, input.userId),
          ),
        grant: admin
          .input(enrollmentSchema)
          .mutation(({ ctx, input }) =>
            ctx.billing.grantEnrollment(ctx.user, input),
          ),
        revoke: admin
          .input(
            z
              .object({
                enrollmentId: z.number().int().positive(),
                reason: z.string().trim().min(1).max(500),
              })
              .strict(),
          )
          .mutation(({ ctx, input }) =>
            ctx.billing.revokeEnrollment(
              ctx.user,
              input.enrollmentId,
              input.reason,
            ),
          ),
      }),

      bankAccounts: router({
        list: admin.query(({ ctx }) =>
          ctx.billing.listAdminBankAccounts(ctx.user),
        ),
        create: admin
          .input(bankAccountSchema)
          .mutation(({ ctx, input }) =>
            ctx.billing.createBankAccount(ctx.user, input),
          ),
        update: admin
          .input(updateBankAccountSchema)
          .mutation(({ ctx, input }) => {
            const { id, ...patch } = input;
            return ctx.billing.updateBankAccount(ctx.user, id, patch);
          }),
      }),
    }),
  });
}

export const billingRouter = createBillingRouter();
