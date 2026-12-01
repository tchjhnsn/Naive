import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// shadcn/ui's class helper: joins class names and lets a later Tailwind utility win over an earlier one.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
