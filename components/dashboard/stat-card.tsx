import { Card, CardContent } from "@/components/ui/card";
export const StatCard = ({ label, value, hint }: { label: string; value: string | number; hint?: string }) => (
  <Card><CardContent className="pt-5"><div className="text-sm text-navy/60">{label}</div>
    <div className="font-display text-3xl font-bold text-navy">{value}</div>{hint && <div className="text-xs text-navy/50">{hint}</div>}</CardContent></Card>
);
