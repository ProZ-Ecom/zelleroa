"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { z } from "zod";
import { AlertCircle, CheckCircle2, LockKeyhole, Mail } from "lucide-react";
import AuthFormLayout from "@/components/auth/AuthFormLayout";
import { FormPasswordInput } from "@/components/forms/FormPasswordInput";
import { FormSubmitButton } from "@/components/forms/form-submit-button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/Toast";

const completeGoogleSchema = z
  .object({
    password: z
      .string({ message: "Password is required" })
      .min(8, "Password must be at least 8 characters")
      .max(100, "Password cannot exceed 100 characters")
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
        "Password must contain at least one uppercase letter, one lowercase letter, and one number"
      ),
    confirmPassword: z
      .string({ message: "Please confirm your password" })
      .min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

type CompleteGoogleFormData = z.infer<typeof completeGoogleSchema>;

interface CompleteGoogleFormProps {
  email: string;
  name: string;
  callbackUrl: string;
}

export function CompleteGoogleForm({
  email,
  name,
  callbackUrl,
}: CompleteGoogleFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const methods = useForm<CompleteGoogleFormData>({
    resolver: zodResolver(completeGoogleSchema),
    mode: "onChange",
    reValidateMode: "onChange",
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  const password = methods.watch("password") || "";

  const strength = useMemo(() => {
    if (!password) return null;

    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    if (score <= 2) {
      return {
        width: "25%",
        label: "Weak",
        color: "bg-error-600",
        suggestion:
          "Use at least 8 characters with uppercase, lowercase, a number, and a special character.",
      };
    }

    if (score === 3) {
      return {
        width: "50%",
        label: "Fair",
        color: "bg-primary-400",
        suggestion: "Add an uppercase letter, number, or special character.",
      };
    }

    if (score === 4) {
      return {
        width: "75%",
        label: "Good",
        color: "bg-success-500",
        suggestion: "Add a special character to make it stronger.",
      };
    }

    return {
      width: "100%",
      label: "Strong",
      color: "bg-success-600",
      suggestion: "Great! Your password is strong.",
    };
  }, [password]);

  const onSubmit = async (data: CompleteGoogleFormData) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    methods.clearErrors("root");

    try {
      const response = await fetch("/api/auth/register/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        const message =
          payload?.message ||
          payload?.error?.message ||
          "Could not complete account setup. Please try again.";
        if (response.status === 401) {
          toast.error(message);
          router.replace("/register");
          return;
        }
        methods.setError("root", { message });
        setIsSubmitting(false);
        return;
      }

      const signInResult = await signIn("credentials", {
        email,
        password: data.password,
        redirect: false,
      });

      if (signInResult?.error) {
        toast.success("Password created! Please sign in to continue.");
        router.replace("/login");
        return;
      }

      toast.success("Welcome! Your account is ready.");
      router.replace(callbackUrl || "/");
      router.refresh();
    } catch {
      methods.setError("root", {
        message: "Something went wrong. Please try again.",
      });
      setIsSubmitting(false);
    }
  };

  return (
    <AuthFormLayout
      title="Create Your Password"
      subtitle="Set a password to finish creating your account"
      showLogo
      showFooter
      bottomContent={
        <div className="text-center text-sm text-neutral-600 md:text-base">
          Want to use a different account?{" "}
          <Link
            href="/register"
            className="font-medium text-secondary-600 hover:underline"
          >
            Back to Register
          </Link>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50/80 p-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary-100 text-secondary-700">
            <Mail className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-neutral-900">
              {name}
            </p>
            <p className="truncate text-xs text-neutral-600">{email}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-50 px-2.5 py-1 text-xs font-medium text-success-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Verified
          </span>
        </div>

        <FormProvider {...methods}>
          <form
            onSubmit={methods.handleSubmit(onSubmit)}
            className="space-y-5 md:space-y-6"
          >
            {methods.formState.errors.root?.message && (
              <div className="flex items-center gap-2 rounded-lg border border-error-200 bg-error-50 p-3 text-sm text-error-600">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {methods.formState.errors.root.message}
              </div>
            )}

            <div>
              <FormPasswordInput
                name="password"
                label="Password"
                placeholder="Create a strong password"
                autoComplete="new-password"
                leftIcon={<LockKeyhole className="h-4 w-4" />}
              />

              {strength && (
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
                    <div
                      className={`h-full transition-all duration-300 ${strength.color}`}
                      style={{ width: strength.width }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-neutral-700">
                      Password strength: {strength.label}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500">
                    {strength.suggestion}
                  </p>
                </div>
              )}
            </div>

            <FormPasswordInput
              name="confirmPassword"
              label="Confirm Password"
              placeholder="Re-enter your password"
              autoComplete="new-password"
              leftIcon={<LockKeyhole className="h-4 w-4" />}
            />

            <FormSubmitButton
              size="xl"
              disabled={isSubmitting}
              className="mt-2 h-12 md:h-14 w-full rounded-lg bg-secondary-600 text-sm text-white hover:bg-secondary-700 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <Spinner size="sm" className="text-white" />
                  Creating Account...
                </span>
              ) : (
                "Create Password & Continue"
              )}
            </FormSubmitButton>
          </form>
        </FormProvider>
      </div>
    </AuthFormLayout>
  );
}

