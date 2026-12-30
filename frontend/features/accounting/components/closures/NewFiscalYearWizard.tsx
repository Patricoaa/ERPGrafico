"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2 } from 'lucide-react';
import { useServerDate } from '@/hooks/useServerDate';
import { Banner, ChoiceCard, ChoiceGroup, FormStack, GenericWizard, Section, type WizardStep } from '@/components/shared';
import { businessTodayDate } from '@/lib/business-date';

interface NewFiscalYearWizardProps {
    isOpen: boolean;
    /** Receives the year when it was just created. */
    onClose: (createdYear?: number) => void;
    onConfirm: (year: number) => Promise<boolean>;
    isLoading: boolean;
    existingYears: number[];
    hasOpenPeriods?: boolean;
}

export function NewFiscalYearWizard({
    isOpen,
    onClose,
    onConfirm,
    isLoading,
    existingYears,
    hasOpenPeriods = false
}: NewFiscalYearWizardProps) {
    const { year: serverYear } = useServerDate();
    const currentYear = serverYear || businessTodayDate().getFullYear();
    const nextYearSuggestion = existingYears.length > 0
        ? Math.max(...existingYears) + 1
        : currentYear;

    const [selectedYear, setSelectedYear] = useState(nextYearSuggestion);

    const years = [
        currentYear - 1,
        currentYear,
        currentYear + 1,
        currentYear + 2
    ].filter(y => !existingYears.includes(y) || y === selectedYear);

    // Ensure the suggestion is in the list
    if (!years.includes(nextYearSuggestion)) {
        years.push(nextYearSuggestion);
        years.sort((a, b) => a - b);
    }

    // Reset the selection each time the wizard opens
    useEffect(() => {
        if (isOpen) {
            requestAnimationFrame(() => setSelectedYear(nextYearSuggestion));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const handleConfirm = async () => {
        const success = await onConfirm(selectedYear);
        if (success) {
            onClose(selectedYear);
        }
    };

    const isYearTaken = existingYears.includes(selectedYear);

    const steps: WizardStep[] = useMemo(() => [
        {
            id: 0,
            title: "Selección del Ejercicio",
            isValid: !isYearTaken && !hasOpenPeriods,
            component: (
                <FormStack>
                    {hasOpenPeriods && (
                        <Banner tone="destructive" title="Acción bloqueada">
                            No se puede inicializar un nuevo ejercicio fiscal mientras existan periodos mensuales abiertos.
                            Cierra todos los meses anteriores antes de continuar.
                        </Banner>
                    )}
                    <ChoiceGroup label="Ejercicio fiscal" columns="grid-cols-2 sm:grid-cols-4">
                        {years.map(y => (
                            <ChoiceCard
                                key={y}
                                size="compact"
                                icon={Calendar}
                                title={String(y)}
                                selected={selectedYear === y && !existingYears.includes(y)}
                                disabled={existingYears.includes(y)}
                                onSelect={() => setSelectedYear(y)}
                            />
                        ))}
                    </ChoiceGroup>
                </FormStack>
            ),
        },
        {
            id: 1,
            title: "Confirmación",
            isValid: !isYearTaken && !hasOpenPeriods,
            component: (
                <FormStack level="sections">
                    <Section title="Ejercicio a inicializar">
                        <Section.Row variant="stat" title="Ejercicio fiscal" value={String(selectedYear)} />
                        <Section.Row variant="stat" title="Periodo inicial" value={`Enero ${selectedYear} (abierto)`} strong />
                    </Section>
                    <Section title="Qué sucede después">
                        <Section.Note>Los meses siguientes se habilitan automáticamente al registrar el primer asiento contable en cada periodo.</Section.Note>
                        <Section.Note>Los períodos tributarios (F29) se activan al iniciar la primera declaración mensual.</Section.Note>
                        <Section.Note>El registro del ejercicio fiscal se genera al ejecutar el cierre anual.</Section.Note>
                    </Section>
                </FormStack>
            ),
        },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    ], [selectedYear, existingYears, hasOpenPeriods, isYearTaken]);


    return (
        <GenericWizard
            open={isOpen}
            onOpenChange={(open) => { if (!open) onClose(); }}
            onClose={onClose}
            icon={Calendar}
            title="Inicializar Ejercicio Fiscal"
            steps={steps}
            onComplete={handleConfirm}
            isCompleting={isLoading}
            completeButtonLabel="Crear Periodo Enero"
            completeButtonIcon={<CheckCircle2 className="h-4 w-4 mr-2" />}
            size="md"
        />
    );
}
