"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductImage } from "@/components/common/ProductImage";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomerCategories } from "@/features/customers/hooks/use-customer-catalog";
import { categoryHref } from "@/features/customers/utils/catalog-listing-query";
import { getImageUrl } from "@/lib/utils";

export function ShopByCategory() {
  const { data: response, isLoading, isError } = useCustomerCategories({
    page: 1,
    pageSize: 500,
    sortBy: "sortOrder",
    sortOrder: "asc",
  });

  const visibleCategories = React.useMemo(
    () => (response?.data ?? []).filter((category) => !category.parentId).slice(0, 5),
    [response]
  );

  return (
    <section className="w-full bg-white">
      <div className="w-full max-w-[1400px] 2xl:max-w-[1600px] 3xl:max-w-[1800px] mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wide text-theme-primary">
              Collections &amp; More
            </span>
            <h2 className="mt-1 text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-theme-text-primary">
              Shop By Category
            </h2>
            <p className="mt-2 text-sm text-theme-text-subtle">
              Find something perfect for every style, every day.
            </p>
          </div>

          <Link
            href="/products"
            className="flex items-center gap-1.5 text-sm font-semibold text-theme-primary hover:text-theme-primary-hover transition-colors"
          >
            Browse Complete Catalog
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {isLoading &&
            Array.from({ length: 5 }).map((_, index) => (
              <div key={`category-skeleton-${index}`}>
                <Skeleton className="aspect-[4/5] w-full rounded-lg" />
                <div className="mt-2.5">
                  <Skeleton className="h-4 w-20" />
                </div>
              </div>
            ))}

          {!isLoading &&
            visibleCategories.map((category) => (
              <Link
                key={category.id}
                href={categoryHref(category)}
                className="group"
              >
                <div className="relative aspect-[4/5] w-full overflow-hidden rounded-lg bg-gradient-to-br from-slate-700 via-slate-600 to-slate-800">
                  <ProductImage
                    src={category.image ? getImageUrl(category.image) : null}
                    alt={`${category.name} collection`}
                    fill
                    aspectRatio="auto"
                    fallbackText={category.name}
                    sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
                    containerClassName="h-full w-full bg-transparent"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-white/70">
                      Collection
                    </span>
                    <span className="block text-lg font-extrabold uppercase tracking-tight text-white">
                      {category.name}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5">
                  <span className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-theme-primary">
                    Explore
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
        </div>

        {!isLoading && !isError && visibleCategories.length === 0 && (
          <div className="py-10 text-center text-sm text-theme-text-subtle">
            No categories available right now.
          </div>
        )}
      </div>
    </section>
  );
}

export default ShopByCategory;
