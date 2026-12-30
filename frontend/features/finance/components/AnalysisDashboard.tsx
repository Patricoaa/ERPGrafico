"use client"

import React, { useState } from "react"
import type { DateRange } from "react-day-picker"
import { startOfYear, subYears } from "date-fns"
import { useServerDate } from "@/hooks/useServerDate"
import { BIAnalyticsDashboard } from "@/features/finance/components/BIAnalyticsDashboard"
import { RatiosDashboard } from "@/features/finance/components/RatiosDashboard"
import { MappingConfigModal } from "@/features/finance/components/MappingConfigModal"
import { useMappingDrawer } from "@/features/finance/hooks/useMappingDrawer"
import { FadeIn, ReportToolbar } from '@/components/shared'
import { businessTodayDate } from "@/lib/business-date"

interface AnalysisDashboardProps {
    activeTab: string
}

export function AnalysisDashboard({ activeTab }: AnalysisDashboardProps) {
    const [showComparison, setShowComparison] = useState(false)
    const { open: mappingOpen, onOpenChange: setMappingOpen, resolvedMappingType, openDrawer: openMappingDrawer } = useMappingDrawer('bs')
    type HeaderFormat = 'year' | 'month-year' | 'day-month-year'
    const [headerFormat, setHeaderFormat] = useState<HeaderFormat>('year')

    // Date State
    const { serverDate } = useServerDate()
    const [date, setDate] = useState<DateRange | undefined>({
        from: startOfYear(businessTodayDate()),
        to: businessTodayDate(),
    })

    const [compDate, setCompDate] = useState<DateRange | undefined>({
        from: startOfYear(subYears(businessTodayDate(), 1)),
        to: subYears(businessTodayDate(), 1),
    })

    // Sync with server date - Adjust state during render pattern
    const [handledServerDate, setHandledServerDate] = useState<Date | null>(null)
    if (serverDate && serverDate !== handledServerDate) {
        setHandledServerDate(serverDate)
        setDate({
            from: startOfYear(serverDate),
            to: serverDate,
        })
        setCompDate({
            from: startOfYear(subYears(serverDate, 1)),
            to: subYears(serverDate, 1),
        })
    }

    return (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-6">
            <ReportToolbar
                headerFormat={headerFormat}
                onHeaderFormatChange={setHeaderFormat}
                date={date}
                onDateChange={setDate}
                showComparison={showComparison}
                onShowComparisonChange={setShowComparison}
                compDate={compDate}
                onCompDateChange={setCompDate}
                showMapeo={activeTab === "ratios"}
                onMapeoClick={() => openMappingDrawer()}
                showHeaderFormat={false}
            />

            <div className="w-full">
                <FadeIn key={activeTab}>
                    {activeTab === "ratios" && (
                        <RatiosDashboard date={date} showComparison={showComparison} compDate={compDate} />
                    )}
                    {activeTab === "bi" && (
                        <BIAnalyticsDashboard date={date} showComparison={showComparison} compDate={compDate} />
                    )}
                </FadeIn>
            </div>
            
            <MappingConfigModal
                open={mappingOpen}
                onOpenChange={setMappingOpen}
                mappingType={resolvedMappingType} // Defaulting to Balance Sheet mappings for Ratios
                // Ratios data will be fetched inside RatiosView on next mount or we can't easily force refresh here 
                // since RatiosView does its own fetch on mount/date change. 
                // But saving mappings will take effect on next refresh.
            />
        </div>
    )
}
