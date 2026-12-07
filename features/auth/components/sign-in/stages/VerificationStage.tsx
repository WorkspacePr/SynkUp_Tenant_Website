import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Fingerprint, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { cn } from "@/utils";

interface VerificationStageProps {
  email: string;
  value: string;
  error: string;
  statusMessage: string;
  isSubmitting: boolean;
  isFinalizing: boolean;
  isResending: boolean;
  onBack: () => void;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onValueChange: (value: string) => void;
  onResend: () => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}

const allowedControlKeys = new Set([
  "Backspace",
  "Delete",
  "ArrowLeft",
  "ArrowRight",
  "Tab",
  "Home",
  "End",
]);

export function VerificationStage({
  email,
  value,
  error,
  statusMessage,
  isSubmitting,
  isFinalizing,
  isResending,
  onBack,
  onChange,
  onValueChange,
  onResend,
  onSubmit,
}: VerificationStageProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  if (isFinalizing) {
    return (
      <div
        className="flex min-h-[420px] flex-col items-center justify-center px-6 text-center"
        role="status"
        aria-live="polite"
      >
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <LoaderCircle className="h-8 w-8 animate-spin" />
        </div>
        <h2 className="mt-6 text-2xl font-bold tracking-[-0.04em] text-secondary">
          Code verified
        </h2>
        <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
          Preparing your workspace and taking you to the dashboard...
        </p>
      </div>
    );
  }

  return (
    <form className="space-y-8 text-center" onSubmit={onSubmit} aria-busy={isSubmitting}>
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Fingerprint className="h-5 w-5" strokeWidth={2} />
      </div>
      <div>
        <h2 className="text-[2.1rem] font-bold tracking-[-0.06em] text-secondary">
          Enter Verification Code
        </h2>
        <p className="mx-auto mt-3 max-w-md text-base leading-7 text-muted-foreground">
          We have sent a 6-digit verification code to{" "}
          <span className="font-semibold text-primary">
            {email || "your email"}
          </span>
          . Please enter it below to secure your account.
        </p>
      </div>

      <div className="space-y-3">
        <div className="relative mx-auto w-fit">
          <input
            ref={inputRef}
            value={value}
            maxLength={6}
            pattern="[0-9]*"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "signin-otp-error" : undefined}
            disabled={isSubmitting}
            className="absolute inset-0 z-10 cursor-text opacity-0"
            aria-label="Verification code"
            onChange={(event) => {
              const nextValue = event.target.value.replace(/\D/g, "").slice(0, 6);
              event.target.value = nextValue;
              onChange(event);
            }}
            onKeyDown={(event) => {
              if (
                allowedControlKeys.has(event.key) ||
                event.ctrlKey ||
                event.metaKey
              ) {
                return;
              }

              if (!/^\d$/.test(event.key)) {
                event.preventDefault();
              }
            }}
            onPaste={(event) => {
              const pastedText = event.clipboardData.getData("text");
              event.preventDefault();
              onValueChange(pastedText);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.focus()}
            disabled={isSubmitting}
            className="flex justify-center gap-1.5 sm:gap-3"
          >
            {Array.from({ length: 6 }).map((_, index) => {
              const digit = value[index] ?? "";
              const isActive = focused && index === Math.min(value.length, 5);

              return (
                <div
                  key={index}
                  className={cn(
                    "flex h-12 w-10 items-center justify-center rounded-xl border bg-card text-xl font-bold transition sm:h-13 sm:w-13",
                    digit
                      ? "border-primary/25 text-primary"
                      : "border-border text-secondary",
                    isActive && "border-primary ring-2 ring-ring/30",
                  )}
                >
                  {digit || ""}
                </div>
              );
            })}
          </button>
        </div>
        <div id="signin-otp-error"><FormError message={error} className="text-center text-xs" /></div>
        {!error && statusMessage ? (
          <p className="text-center text-xs text-primary" role="status" aria-live="polite">{statusMessage}</p>
        ) : null}
      </div>

      <Button
        className="w-full gap-3"
        type="submit"
        disabled={isSubmitting || value.length !== 6}
        loading={isSubmitting}
      >
        {isSubmitting ? "Verifying code..." : "Continue"}
        <ArrowRight className="h-4 w-4" strokeWidth={1.9} />
      </Button>

      <div className="space-y-2 text-sm text-muted-foreground">
        <p>{"Didn't receive the code?"}</p>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={onResend}
            disabled={isResending || isSubmitting}
            className="font-semibold text-primary disabled:cursor-not-allowed disabled:text-muted-foreground"
          >
            {isResending ? "Resending..." : "Resend code"}
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        disabled={isSubmitting}
        className="inline-flex items-center justify-center gap-2 text-sm text-secondary/80 transition hover:text-secondary disabled:cursor-not-allowed disabled:opacity-50"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
        Go Back
      </button>
    </form>
  );
}
