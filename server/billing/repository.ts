import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import * as billing from "../../drizzle/billingSchema";
import { getDb } from "../db";

export const billingTables = {
  products: billing.products,
  productGrants: billing.productGrants,
  bankAccounts: billing.bankAccounts,
  orders: billing.orders,
  orderItems: billing.orderItems,
  paymentProofs: billing.paymentProofs,
  orderEvents: billing.orderEvents,
  enrollments: billing.enrollments,
  enrollmentGrants: billing.enrollmentGrants,
};

export type BillingTableName = keyof typeof billingTables;
export type BillingRow<K extends BillingTableName> = (typeof billingTables)[K]["$inferSelect"];
export type BillingInsert<K extends BillingTableName> = (typeof billingTables)[K]["$inferInsert"];

export interface BillingRepository {
  list<K extends BillingTableName>(
    name: K,
    filter?: Partial<BillingRow<K>>,
  ): Promise<BillingRow<K>[]>;
  get<K extends BillingTableName>(
    name: K,
    id: number,
  ): Promise<BillingRow<K> | undefined>;
  insert<K extends BillingTableName>(
    name: K,
    data: BillingInsert<K>,
  ): Promise<number>;
  update<K extends BillingTableName>(
    name: K,
    id: number,
    data: Partial<BillingInsert<K>>,
  ): Promise<void>;
  remove<K extends BillingTableName>(name: K, id: number): Promise<void>;
  lock<K extends BillingTableName>(
    name: K,
    id: number,
  ): Promise<BillingRow<K> | undefined>;
  transaction<T>(fn: (repo: BillingRepository) => Promise<T>): Promise<T>;
}

/** Drizzle implementation. Dynamic table choice is confined to this adapter. */
export function createDrizzleBillingRepository(db: any): BillingRepository {
  const repository: BillingRepository = {
    async list(name, filter = {}) {
      const table = billingTables[name] as any;
      const conditions = Object.entries(filter)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => eq(table[key], value));
      return db
        .select()
        .from(table)
        .where(conditions.length ? and(...conditions) : undefined);
    },
    async get(name, id) {
      const table = billingTables[name] as any;
      return (
        await db.select().from(table).where(eq(table.id, id)).limit(1)
      )[0];
    },
    async insert(name, data) {
      const table = billingTables[name] as any;
      const result = await db.insert(table).values(data as any);
      return Number(result[0].insertId);
    },
    async update(name, id, data) {
      const table = billingTables[name] as any;
      await db.update(table).set(data as any).where(eq(table.id, id));
    },
    async remove(name, id) {
      const table = billingTables[name] as any;
      await db.delete(table).where(eq(table.id, id));
    },
    async lock(name, id) {
      const table = billingTables[name] as any;
      return (
        await db
          .select()
          .from(table)
          .where(eq(table.id, id))
          .limit(1)
          .for("update")
      )[0];
    },
    async transaction(fn) {
      return db.transaction((tx: any) =>
        fn(createDrizzleBillingRepository(tx)),
      );
    },
  };
  return repository;
}

export async function getBillingRepository(): Promise<BillingRepository> {
  const db = await getDb();
  if (!db) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Database billing tidak tersedia.",
    });
  }
  return createDrizzleBillingRepository(db);
}
