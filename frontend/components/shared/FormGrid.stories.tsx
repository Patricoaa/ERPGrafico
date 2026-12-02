import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { FormGrid } from "./FormGrid"
import { FormStack } from "./FormStack"

const meta = { title: "Shared/FormGrid y FormStack (ADR-0172)", component: FormGrid, args: { children: null } } satisfies Meta<typeof FormGrid>
export default meta
type Story = StoryObj<typeof meta>

const Cell = ({ label }: { label: string }) => (
    <div className="flex h-10 items-center rounded-sm border border-dashed border-border bg-muted/30 px-3 text-xs text-muted-foreground">{label}</div>
)

/** Un drawer `simple` (~362 px útiles): 2 columnas. El contenedor, no el viewport, decide. */
export const Drawer4Columnas: Story = {
    render: () => (
        <div className="w-[22rem]">
            <FormStack level="sections">
                <FormGrid>
                    <FormGrid.Item span={3}><Cell label="span 3 · Nombre" /></FormGrid.Item>
                    <FormGrid.Item span={1}><Cell label="span 1 · Código" /></FormGrid.Item>
                    <FormGrid.Item span={2}><Cell label="span 2" /></FormGrid.Item>
                    <FormGrid.Item span={2}><Cell label="span 2" /></FormGrid.Item>
                    <FormGrid.Item><Cell label="sin span · ancho completo" /></FormGrid.Item>
                </FormGrid>
                <FormStack>
                    <Cell label="campo" />
                    <Cell label="campo" />
                </FormStack>
            </FormStack>
        </div>
    ),
}

/** Un drawer `medium` (~500 px útiles): 4 columnas. */
export const DrawerAncho: Story = {
    render: () => (
        <div className="w-[32rem]">
            <FormGrid>
                <FormGrid.Item span={3}><Cell label="span 3" /></FormGrid.Item>
                <FormGrid.Item span={1}><Cell label="span 1" /></FormGrid.Item>
                <FormGrid.Item span={2}><Cell label="span 2" /></FormGrid.Item>
                <FormGrid.Item span={2}><Cell label="span 2" /></FormGrid.Item>
            </FormGrid>
        </div>
    ),
}

/** Páginas: 12 columnas desde @3xl, 4 por debajo. */
export const Pagina12Columnas: Story = {
    render: () => (
        <div className="w-[60rem]">
            <FormGrid columns={12}>
                <FormGrid.Item span={4}><Cell label="span 4" /></FormGrid.Item>
                <FormGrid.Item span={4}><Cell label="span 4" /></FormGrid.Item>
                <FormGrid.Item span={4}><Cell label="span 4" /></FormGrid.Item>
                <FormGrid.Item span={8}><Cell label="span 8" /></FormGrid.Item>
                <FormGrid.Item span={4}><Cell label="span 4" /></FormGrid.Item>
            </FormGrid>
        </div>
    ),
}
