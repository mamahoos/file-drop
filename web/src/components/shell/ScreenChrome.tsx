import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

type ScreenChromeProps = {
  kicker: string;
  title: string;
  lede?: string;
  className?: string;
  onBack?: () => void;
  backLabel?: string;
  children: ReactNode;
};

export function ScreenChrome({
  kicker,
  title,
  lede,
  className,
  onBack,
  backLabel = "Back",
  children,
}: ScreenChromeProps) {
  return (
    <section className={className ? `library stage-in ${className}` : "library stage-in"}>
      {onBack ? (
        <Button type="button" variant="ghost" className="min-h-11" onClick={onBack}>
          {backLabel}
        </Button>
      ) : null}
      <header className="login-copy">
        <p className="login-kicker">{kicker}</p>
        <h1>{title}</h1>
        {lede ? <p className="lede">{lede}</p> : null}
      </header>
      {children}
    </section>
  );
}
