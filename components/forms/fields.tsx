import { Input, Label } from "@/components/ui/input";
type Opt = { value: string; label: string };
const cls = "w-full rounded-md border border-navy/20 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand";
export const Field = ({ label, name, ...p }: { label: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) =>
  <div><Label htmlFor={name}>{label}</Label><Input id={name} name={name} {...p} /></div>;
export const TextArea = ({ label, name, ...p }: { label: string; name: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) =>
  <div><Label htmlFor={name}>{label}</Label><textarea id={name} name={name} rows={4} className={`${cls} py-2`} {...p} /></div>;
export const Select = ({ label, name, options, empty, ...p }: { label: string; name: string; options: Opt[]; empty?: string } & React.SelectHTMLAttributes<HTMLSelectElement>) =>
  <div><Label htmlFor={name}>{label}</Label><select id={name} name={name} className={`${cls} h-10`} {...p}>{empty !== undefined && <option value="">{empty}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>;
export const Check = ({ label, name, ...p }: { label: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) =>
  <label className="flex items-center gap-2 text-sm text-navy"><input type="checkbox" name={name} className="h-4 w-4" {...p} />{label}</label>;
