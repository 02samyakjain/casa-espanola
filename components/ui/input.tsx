import * as React from "react";
import { cn } from "@/lib/utils";
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) =>
  <input ref={ref} className={cn("h-10 w-full rounded-md border border-navy/20 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand", className)} {...p} />);
Input.displayName = "Input";
export const Label = (p: React.LabelHTMLAttributes<HTMLLabelElement>) => <label className="mb-1 block text-sm font-medium text-navy" {...p} />;
