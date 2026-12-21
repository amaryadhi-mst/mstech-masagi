/**
 * Roles that may manage learning content (questions, materials, videos).
 * Keep this list in sync with the Guru/Admin portal UI.
 */
export const CONTENT_MANAGER_ROLES = ["admin", "teacher", "school_manager"] as const;

export function canManageContent(role: string | null | undefined): boolean {
  return Boolean(role && (CONTENT_MANAGER_ROLES as readonly string[]).includes(role));
}
