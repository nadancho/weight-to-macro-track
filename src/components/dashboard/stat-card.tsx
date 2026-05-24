import { Card, CardContent } from "@/components/ui/card";

type StatCardProps = {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
};

export function StatCard({ label, value, unit, sub }: StatCardProps) {
  return (
    <Card className="flex-1 min-w-[130px]">
      <CardContent className="pt-4 pb-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-1">
          {label}
        </p>
        <p className="text-2xl font-bold leading-none">
          {value}
          {unit && (
            <span className="text-sm font-normal text-muted-foreground ml-1">
              {unit}
            </span>
          )}
        </p>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}
