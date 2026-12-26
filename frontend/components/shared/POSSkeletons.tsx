"use client"

import React from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { CardSkeleton } from "./CardSkeleton"

export function POSSearchSkeleton() {
    return (
        <div className="px-2 pt-1.5 pb-1.5 border-b space-y-2">
            <div className="bg-muted/50 rounded-sm p-2">
                <Skeleton className="h-5 w-full" />
            </div>
        </div>
    )
}

export function POSGridSkeleton({ count = 12 }: { count?: number }) {
    return (
        <CardSkeleton
            variant="product"
            count={count}
            gridClassName="grid-cols-2 lg:grid-cols-4 px-1.5 pt-1.5 pb-0"
        />
    )
}

export function POSCartItemsSkeleton({ count = 4 }: { count?: number }) {
    return (
        <div className="flex flex-col gap-2 p-3">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className="flex flex-col gap-2 p-2 rounded-md border bg-background">
                    <div className="flex justify-between items-start">
                        <Skeleton className="h-3 w-32" />
                        <Skeleton className="h-4 w-16" />
                    </div>
                    <div className="flex items-center gap-1">
                        <Skeleton className="h-2.5 w-20" />
                        <Skeleton className="h-2.5 w-24" />
                    </div>
                    <div className="flex items-center gap-1">
                        <Skeleton className="h-8 w-8 rounded-full" />
                        <Skeleton className="h-8 w-12" />
                        <Skeleton className="h-8 w-8 rounded-full" />
                    </div>
                    <Skeleton className="h-3 w-16" />
                </div>
            ))}
        </div>
    )
}
