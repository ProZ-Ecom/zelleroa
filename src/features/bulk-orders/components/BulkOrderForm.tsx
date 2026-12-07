"use client";

import * as React from "react";
import { EMAIL_MAX_LENGTH } from "@/lib/validations/email";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CheckCircle2, Search } from "lucide-react";
import { ProductImage } from "@/components/common/ProductImage";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  useBulkOrderAvailability,
  useBulkOrderProducts,
  useSubmitBulkOrderEnquiry,
} from "../hooks";
import type { BulkOrderProductOption } from "../types";
import {
  createBulkOrderSchema,
  type CreateBulkOrderInput,
} from "../validations/bulk-order.schema";

function useDebounced(value: string, ms = 250) {
  const [debouncedValue, setDebouncedValue] = React.useState(value);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);

  return debouncedValue;
}

function formatSelectedProductInterest(option: BulkOrderProductOption): string {
  const skuSuffix = option.sku ? ` (${option.sku})` : "";
  const maxBaseLen = Math.max(0, 255 - skuSuffix.length);
  const base =
    option.label.length > maxBaseLen
      ? `${option.label.slice(0, Math.max(0, maxBaseLen - 3)).trimEnd()}...`
      : option.label;
  return `${base}${skuSuffix}`.slice(0, 255);
}

function getOptionHeading(option: BulkOrderProductOption): string {
  if (
    option.modelName &&
    option.modelName.toLowerCase() !== option.productName.toLowerCase()
  ) {
    return `${option.productName} · ${option.modelName}`;
  }
  return option.productName;
}

function getOptionVariantDetails(option: BulkOrderProductOption): string {
  const details = [option.colorName, option.sizeName].filter(Boolean).join(" · ");
  return details || "Standard";
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-500 font-medium">{message}</p>;
}

const inputClass =
  "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary";

export function BulkOrderForm() {
  const { mutate, isPending, isSuccess, reset } = useSubmitBulkOrderEnquiry();

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset: resetForm,
    formState: { errors },
  } = useForm<CreateBulkOrderInput>({
    resolver: zodResolver(createBulkOrderSchema),
    mode: "onChange",
    reValidateMode: "onChange",
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      companyName: "",
      productInterest: "",
      variantUnitPriceId: "",
      quantity: 1,
      message: "",
    },
  });

  const [selectedProduct, setSelectedProduct] =
    React.useState<BulkOrderProductOption | null>(null);
  const [productSearch, setProductSearch] = React.useState("");
  const [showResults, setShowResults] = React.useState(false);
  const searchRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const debouncedSearch = useDebounced(productSearch, 250);
  const watchedQuantity = useWatch({ control, name: "quantity" });
  const normalizedQty =
    Number.isFinite(watchedQuantity) && watchedQuantity >= 1
      ? Math.floor(watchedQuantity)
      : 0;
  const debouncedQtyStr = useDebounced(String(normalizedQty), 300);

  const { data: productOptions = [], isFetching: isSearchingProducts } =
    useBulkOrderProducts(
      debouncedSearch,
      !selectedProduct && (showResults || debouncedSearch.length > 0)
    );

  const {
    data: availability,
    isFetching: isCheckingAvailability,
  } = useBulkOrderAvailability(
    selectedProduct?.id ?? null,
    Number(debouncedQtyStr) || 0
  );

  React.useEffect(() => {
    if (!showResults) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowResults(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showResults]);

  const { onChange: handlePhoneRegisterChange, ...phoneRegister } =
    register("phone");

  const handleSelectProduct = (option: BulkOrderProductOption) => {
    setSelectedProduct(option);
    setShowResults(false);
    setProductSearch("");
    setValue("productInterest", formatSelectedProductInterest(option), {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    setValue("variantUnitPriceId", option.id, {
      shouldDirty: true,
    });
  };

  const handleClearProduct = () => {
    setSelectedProduct(null);
    setProductSearch("");
    setValue("productInterest", "", {
      shouldValidate: true,
      shouldDirty: true,
      shouldTouch: true,
    });
    setValue("variantUnitPriceId", "", {
      shouldDirty: true,
    });
    setShowResults(true);
    requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  const onSubmit = (data: CreateBulkOrderInput) => {
    mutate(data, {
      onSuccess: () => {
        resetForm();
        setSelectedProduct(null);
        setProductSearch("");
        setShowResults(false);
      },
    });
  };

  if (isSuccess) {
    return (
      <div className="flex flex-col items-center text-center gap-4 py-12">
        <div className="h-14 w-14 rounded-full bg-green-100 flex items-center justify-center">
          <CheckCircle2 className="h-8 w-8 text-green-600" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            Enquiry Submitted Successfully
          </h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-md">
            Thanks for reaching out! Our team will contact you shortly with bulk
            pricing details.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => reset()}>
          Submit Another Enquiry
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Full Name <span className="text-red-600">*</span>
          </label>
          <input {...register("name")} className={inputClass} placeholder="Your name" />
          <FieldError message={errors.name?.message} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Phone Number <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500 font-medium">
              +91
            </span>
            <input
              {...phoneRegister}
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              onKeyDown={(e) => {
                if (
                  [
                    "Backspace",
                    "Delete",
                    "Tab",
                    "Escape",
                    "Enter",
                    "ArrowLeft",
                    "ArrowRight",
                    "ArrowUp",
                    "ArrowDown",
                    "Home",
                    "End",
                  ].includes(e.key) ||
                  ((e.ctrlKey || e.metaKey) &&
                    ["a", "c", "v", "x", "z"].includes(e.key.toLowerCase()))
                ) {
                  return;
                }
                if (!/^[0-9]$/.test(e.key)) {
                  e.preventDefault();
                }
              }}
              onPaste={(e) => {
                const raw = e.clipboardData.getData("text");
                let digits = raw.replace(/\D/g, "");
                e.preventDefault();
                if (!digits) {
                  return;
                }

                const input = e.currentTarget;
                const current = input.value.replace(/\D/g, "");
                const start = input.selectionStart ?? current.length;
                const end = input.selectionEnd ?? current.length;

                let nextDigits: string;
                if (digits.length >= 10 || (start === 0 && end === current.length)) {
                  if (digits.length === 12 && digits.startsWith("91")) {
                    digits = digits.slice(2);
                  } else if (digits.length === 11 && digits.startsWith("0")) {
                    digits = digits.slice(1);
                  }
                  nextDigits = digits.slice(0, 10);
                } else {
                  nextDigits = (
                    current.slice(0, start) +
                    digits +
                    current.slice(end)
                  ).slice(0, 10);
                }

                setValue("phone", nextDigits, {
                  shouldValidate: true,
                  shouldDirty: true,
                  shouldTouch: true,
                });
              }}
              onChange={(e) => {
                e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
                void handlePhoneRegisterChange(e);
              }}
              className={cn(
                inputClass,
                "pl-12",
                errors.phone &&
                  "border-red-500 focus:border-red-500 focus:ring-red-500/20"
              )}
              placeholder="9897567488"
            />
          </div>
          <FieldError message={errors.phone?.message} />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Email Address <span className="text-red-600">*</span>
        </label>
        <input
          {...register("email")}
          type="email"
          maxLength={EMAIL_MAX_LENGTH}
          className={inputClass}
          placeholder="you@example.com"
        />
        <FieldError message={errors.email?.message} />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Company / Business Name
        </label>
        <input
          {...register("companyName")}
          className={inputClass}
          placeholder="Optional"
        />
        <FieldError message={errors.companyName?.message} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
        <div className="sm:col-span-8">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Product / Model / Variant <span className="text-red-600">*</span>
          </label>
          <input type="hidden" {...register("productInterest")} />
          <input type="hidden" {...register("variantUnitPriceId")} />

          {selectedProduct ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-300 bg-gray-50/60 px-3 py-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-gray-200 bg-white">
                  <ProductImage
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.productName}
                    width={36}
                    height={36}
                    fallbackSize="compact"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900">
                    {getOptionHeading(selectedProduct)}
                  </p>
                  <p className="flex items-center gap-1.5 truncate text-xs text-gray-500">
                    {selectedProduct.colorHex && (
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-gray-300"
                        style={{ backgroundColor: selectedProduct.colorHex }}
                      />
                    )}
                    <span className="truncate">
                      {getOptionVariantDetails(selectedProduct)} ·{" "}
                      <span className="font-mono">{selectedProduct.sku}</span>
                    </span>
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearProduct}
                className="shrink-0 text-xs"
              >
                Change
              </Button>
            </div>
          ) : (
            <div ref={searchRef} className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={productSearch}
                onChange={(e) => {
                  setProductSearch(e.target.value);
                  setShowResults(true);
                }}
                onFocus={() => setShowResults(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                  }
                }}
                className={cn(
                  inputClass,
                  "pl-9",
                  errors.productInterest &&
                    "border-red-500 focus:border-red-500 focus:ring-red-500/20"
                )}
                placeholder="Search by product, model, colour, size, or SKU..."
              />
              {showResults && (
                <div className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-gray-200 bg-white shadow-lg">
                  {productOptions.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-gray-500">
                      {isSearchingProducts
                        ? "Searching..."
                        : "No matching products found"}
                    </p>
                  ) : (
                    productOptions.map((option) => (
                      <button
                        type="button"
                        key={option.id}
                        onClick={() => handleSelectProduct(option)}
                        className="flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left text-sm transition-colors last:border-b-0 hover:bg-gray-50 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-gray-200 bg-gray-50">
                            <ProductImage
                              src={option.imageUrl}
                              alt={option.productName}
                              width={36}
                              height={36}
                              fallbackSize="compact"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-gray-900">
                              {getOptionHeading(option)}
                            </p>
                            <p className="flex items-center gap-1.5 truncate text-xs text-gray-500">
                              {option.colorHex && (
                                <span
                                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-gray-300"
                                  style={{ backgroundColor: option.colorHex }}
                                />
                              )}
                              <span className="truncate">
                                {getOptionVariantDetails(option)}
                              </span>
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] text-gray-600">
                          {option.sku}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
          <FieldError message={errors.productInterest?.message} />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Quantity Required <span className="text-red-600">*</span>
          </label>
          <input
            {...register("quantity", { valueAsNumber: true })}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            className={cn(
              inputClass,
              errors.quantity &&
                "border-red-500 focus:border-red-500 focus:ring-red-500/20"
            )}
            placeholder="e.g. 50"
          />
          <FieldError message={errors.quantity?.message} />
        </div>
      </div>

      {selectedProduct && normalizedQty >= 1 && (
        <div>
          {availability ? (
            <div
              className={cn(
                "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm",
                availability.exceedsAvailable
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              )}
            >
              {availability.exceedsAvailable ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium leading-snug">{availability.message}</p>
              </div>
            </div>
          ) : isCheckingAvailability ? (
            <p className="text-xs text-gray-500">Checking current stock availability...</p>
          ) : null}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          Additional Requirements
        </label>
        <textarea
          {...register("message")}
          rows={4}
          className={inputClass}
          placeholder="Tell us about your requirements, delivery timeline, etc. (optional)"
        />
        <FieldError message={errors.message?.message} />
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? "Submitting..." : "Submit Bulk Order Enquiry"}
      </Button>
    </form>
  );
}
