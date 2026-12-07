import { BrandLogo } from "@/components/ui/BrandLogo";

interface OnboardingShellProps {
  children: React.ReactNode;
}

export function OnboardingShell({ children }: OnboardingShellProps) {
  return (
    <main className="min-h-screen bg-background">
      <div className="flex min-h-screen w-full flex-col">
        <header className="flex items-center justify-between border-b border-border/70 bg-card px-6 py-4">
          <BrandLogo
            priority
            imageClassName="h-9 w-9"
            labelClassName="text-primary"
          />
          <span className="text-sm font-medium text-muted-foreground">Workspace setup</span>
        </header>
        <div className="flex-1 bg-background px-4 py-8 sm:px-6 lg:px-10 lg:py-10 xl:px-12">
          {children}
        </div>
        <footer className="flex items-center justify-between border-t border-border/70 bg-card px-6 py-4 text-sm text-secondary/75">
          <BrandLogo
            imageClassName="h-7 w-7"
            labelClassName="text-base text-primary"
          />
          <div>&copy; {new Date().getFullYear()} SynkUp</div>
        </footer>
      </div>
    </main>
  );
}
