import type { Me } from "@/api/types";

export function isStaff(me: Me | null | undefined): boolean {
  return me?.role === "superuser" || me?.role === "developer";
}

export function isDeveloper(me: Me | null | undefined): boolean {
  return me?.role === "developer";
}
