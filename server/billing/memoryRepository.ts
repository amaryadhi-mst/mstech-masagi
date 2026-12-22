import {
  billingTables,
  type BillingInsert,
  type BillingRepository,
  type BillingRow,
  type BillingTableName,
} from "./repository";

export type BillingSeed = {
  [K in BillingTableName]?: BillingRow<K>[];
};

/**
 * In-memory repository untuk test dan eksperimen lokal.
 * Bukan untuk produksi: tidak ada koneksi database nyata.
 */
export function createMemoryBillingRepository(
  seed: BillingSeed = {},
): BillingRepository {
  const data: Record<BillingTableName, any[]> = {} as Record<
    BillingTableName,
    any[]
  >;
  for (const name of Object.keys(billingTables) as BillingTableName[]) {
    data[name] = structuredClone(seed[name] ?? []);
  }

  const repo: BillingRepository = {
    async list(name, filter = {}) {
      const entries = Object.entries(filter).filter(
        ([, value]) => value !== undefined,
      );
      return structuredClone(
        data[name].filter(row =>
          entries.every(([key, value]) => row[key] === value),
        ),
      ) as BillingRow<typeof name>[];
    },
    async get(name, id) {
      return structuredClone(
        data[name].find(row => row.id === id),
      ) as BillingRow<typeof name> | undefined;
    },
    async insert(name, row) {
      const id =
        data[name].reduce((max, item) => Math.max(max, item.id), 0) + 1;
      data[name].push({ ...structuredClone(row), id });
      return id;
    },
    async update(name, id, patch) {
      const index = data[name].findIndex(row => row.id === id);
      if (index === -1) return;
      data[name][index] = {
        ...data[name][index],
        ...structuredClone(patch),
      };
    },
    async remove(name, id) {
      data[name] = data[name].filter(row => row.id !== id);
    },
    async lock(name, id) {
      return repo.get(name, id);
    },
    async transaction<T>(fn: (r: BillingRepository) => Promise<T>): Promise<T> {
      const snapshot = structuredClone(data);
      try {
        return await fn(repo);
      } catch (error) {
        for (const name of Object.keys(data) as BillingTableName[]) {
          data[name] = snapshot[name];
        }
        throw error;
      }
    },
  };
  return repo;
}
