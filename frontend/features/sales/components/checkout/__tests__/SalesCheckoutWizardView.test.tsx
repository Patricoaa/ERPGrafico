import { createRef } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { CheckoutDeliveryData, CheckoutDTEData, CheckoutPaymentData, SaleOrderLine } from "../../../types"
import {
    SalesCheckoutWizardView,
    type CheckoutWizardState,
    type SalesCheckoutWizardViewHandle,
    type SalesCheckoutWizardViewProps,
} from "../SalesCheckoutWizardView"

/**
 * Fija lo que hace hoy el asistente de cobro completo (#995): pasos, datos que envía, borradores,
 * venta rápida y aprobación de crédito. Los pasos se reducen a dobles que exponen sus props; las
 * pruebas de cada paso están aparte.
 */

type Setter<T> = (value: T | ((prev: T) => T)) => void
interface CustomerProps { selectedCustomerId: string | null; setSelectedCustomerId: (id: string | null) => void; setSelectedCustomerName: (name: string) => void }
interface DteProps { dteData: CheckoutDTEData; setDteData: Setter<CheckoutDTEData>; onValidityChange: (ok: boolean) => void }
interface DeliveryProps { deliveryData: CheckoutDeliveryData; setDeliveryData: Setter<CheckoutDeliveryData> }
interface PaymentProps { paymentData: CheckoutPaymentData; setPaymentData: Setter<CheckoutPaymentData>; total: number }
interface MfgProps { orderLines: SaleOrderLine[]; setOrderLines: Setter<SaleOrderLine[]> }

const m = vi.hoisted(() => ({
    posCheckout: vi.fn(),
    requestCredit: vi.fn(),
    getTask: vi.fn(),
    refetchCustomer: vi.fn(),
    serverDate: "",
    toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
    contacts: {} as Record<number, Record<string, unknown>>,
    canApprove: true,
    subModal: false,
    step: {} as Record<string, unknown>,
}))

vi.mock("sonner", () => ({ toast: m.toast }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: m.serverDate }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("@/hooks/useContact", () => ({
    useContact: (id: number | null) => ({ data: id ? m.contacts[id] : undefined, refetch: m.refetchCustomer }),
}))
vi.mock("@/components/providers/GlobalModalProvider", () => ({ useGlobalModals: () => ({ isSubModalActive: m.subModal }) }))
vi.mock("@/features/billing", () => ({ useInvoices: () => ({ posCheckout: m.posCheckout, requestCredit: m.requestCredit }) }))
vi.mock("@/features/workflow", () => ({ getTask: m.getTask, useCanApprove: () => ({ canApprove: m.canApprove }) }))
vi.mock("@/features/pos", () => ({
    POSApprovalCard: (p: { state: string; reason: string | null; onDirectApprove: () => void; onRequest: () => void; onCancel: () => void }) => (
        <div data-testid="credito">
            <span>{p.state}</span>
            <span>{p.reason}</span>
            <button onClick={p.onDirectApprove}>Aprobar aquí</button>
            <button onClick={p.onRequest}>Pedir aprobación</button>
            <button onClick={p.onCancel}>Cancelar solicitud</button>
        </div>
    ),
}))
vi.mock("@/features/treasury", () => ({
    paymentPartsPayload: (parts: unknown) => parts,
    ManualTerminalNotice: (p: { reason: string; onConfirm: () => void; onSwitchPaymentMethod: () => void }) => (
        <div data-testid="terminal">
            <span>{p.reason}</span>
            <button onClick={p.onConfirm}>Ya cobré</button>
            <button onClick={p.onSwitchPaymentMethod}>Cambiar medio de pago</button>
        </div>
    ),
}))
vi.mock("../ProcessSummarySidebar", () => ({ ProcessSummarySidebar: () => null }))
vi.mock("../OrderSummaryCard", () => ({ OrderSummaryCard: () => null }))
vi.mock("../Step1_Customer", () => ({ Step1_Customer: (p: CustomerProps) => { m.step.customer = p; return <p>paso cliente</p> } }))
vi.mock("../Step2_DTE", () => ({ Step2_DTE: (p: DteProps) => { m.step.dte = p; return <p>paso documento</p> } }))
vi.mock("../Step2_ManufacturingDetails", () => ({ Step2_ManufacturingDetails: (p: MfgProps) => { m.step.mfg = p; return <p>paso fabricación</p> } }))
vi.mock("../Step3_Delivery", () => ({ Step3_Delivery: (p: DeliveryProps) => { m.step.delivery = p; return <p>paso entrega</p> } }))
vi.mock("../Step2_Payment", () => ({ Step2_Payment: (p: PaymentProps) => { m.step.payment = p; return <p>paso pago</p> } }))

const customerStep = () => m.step.customer as CustomerProps
const dteStep = () => m.step.dte as DteProps
const deliveryStep = () => m.step.delivery as DeliveryProps
const paymentStep = () => m.step.payment as PaymentProps
const mfgStep = () => m.step.mfg as MfgProps

const line = (extra: Partial<SaleOrderLine> = {}) => ({
    product: 7, product_name: "Resma carta", product_type: "STORABLE", qty: 2, uom: 1,
    unit_price_net: 5000, unit_price_gross: 5950, ...extra,
}) as SaleOrderLine
const cash: CheckoutPaymentData = { method: "CASH", amount: 11900, treasuryAccountId: 3, isPending: false }
const onCredit: CheckoutPaymentData = { method: "CREDIT", amount: 0, treasuryAccountId: null, isPending: false }

/** Deja pasar el siguiente cuadro: el asistente aplica parte de su estado en `requestAnimationFrame`. */
const settle = () => act(async () => { await new Promise<void>((done) => requestAnimationFrame(() => done())) })

async function open(props: Partial<SalesCheckoutWizardViewProps> = {}) {
    const ref = createRef<SalesCheckoutWizardViewHandle>()
    const states: CheckoutWizardState[] = []
    const base: SalesCheckoutWizardViewProps = {
        order: null, orderLines: [line()], total: 11900, initialCustomerId: "9", posSessionId: 4, isInline: true,
        onComplete: vi.fn(), onCancel: vi.fn(), onStateChange: (state) => { states.push(state) }, ...props,
    }
    const ui = (extra: Partial<SalesCheckoutWizardViewProps> = {}) => <SalesCheckoutWizardView ref={ref} {...base} {...extra} />
    const view = render(ui())
    await settle()
    return {
        props: base,
        state: () => states[states.length - 1],
        next: () => act(async () => { await ref.current!.goNext() }),
        back: () => act(async () => { ref.current!.goBack() }),
        finish: () => act(async () => { await ref.current!.finishCheckout() }),
        update: async (extra: Partial<SalesCheckoutWizardViewProps>) => { view.rerender(ui(extra)); await settle() },
        unmount: view.unmount,
    }
}

/** Abre directamente en el pago de una venta sin fabricación (paso 4). */
const openAtPayment = (payment: CheckoutPaymentData, props: Partial<SalesCheckoutWizardViewProps> = {}) =>
    open({ initialStep: 4, initialPaymentData: payment, ...props })

const click = (name: string) => act(async () => { fireEvent.click(await screen.findByText(name)) })
const sent = (call = 0) => {
    const { payload } = m.posCheckout.mock.calls[call][0] as { payload: FormData }
    return Object.fromEntries(payload.entries()) as Record<string, string>
}
const keyOf = (call: number) => (m.posCheckout.mock.calls[call][0] as { idempotencyKey: string }).idempotencyKey
const httpError = (status: number, detail = "Sin stock") => ({ response: { status, data: { detail } } })

beforeEach(() => {
    vi.clearAllMocks()
    m.posCheckout.mockReset().mockResolvedValue({ id: 1 })
    m.requestCredit.mockReset().mockResolvedValue({ task_id: 55 })
    m.getTask.mockReset().mockResolvedValue({ status: "PENDING" })
    m.contacts = {
        1: { id: 1, name: "Cliente genérico", is_default_customer: true, credit_available: "0" },
        9: { id: 9, name: "Imprenta Sur", tax_id: "76.000.000-0", credit_available: "0" },
    }
    m.subModal = false
    m.serverDate = "2026-12-29"
    m.step = {}
    // jsdom mueve los cuadros con `setInterval`, que las pruebas de aprobación reemplazan.
    vi.stubGlobal("requestAnimationFrame", (done: FrameRequestCallback) => setTimeout(() => done(0), 0))
    vi.spyOn(console, "error").mockImplementation(() => undefined)
})
afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

describe("pasos", () => {
    it("recorre cliente, documento, entrega y pago, y conserva lo ingresado al volver", async () => {
        const w = await open()
        expect(screen.getByText("paso cliente")).toBeInTheDocument()
        await w.next()
        act(() => dteStep().setDteData((prev) => ({ ...prev, number: "123" })))
        await w.next()
        expect(screen.getByText("paso entrega")).toBeInTheDocument()
        await w.next()
        expect(screen.getByText("paso pago")).toBeInTheDocument()
        expect(w.state()).toMatchObject({ step: 4, phaseId: "payment", isWaitingPayment: true })
        await w.back()
        await w.back()
        expect(dteStep().dteData.number).toBe("123")
    })

    it("sin cliente no avanza", async () => {
        const w = await open({ initialCustomerId: "" })
        await w.next()
        expect(screen.getByText("Debe seleccionar un cliente para continuar.")).toBeInTheDocument()
        expect(w.state().step).toBe(1)
    })

    it("un folio ya usado detiene el paso del documento, salvo que quede pendiente", async () => {
        const w = await open({ initialStep: 2 })
        act(() => dteStep().onValidityChange(false))
        await w.next()
        expect(screen.getByText(/folio ya ha sido utilizado/)).toBeInTheDocument()
        act(() => dteStep().setDteData((prev) => ({ ...prev, isPending: true })))
        await w.next()
        expect(w.state().phaseId).toBe("delivery")
    })

    it("la entrega programada exige fecha", async () => {
        const w = await open({ initialStep: 3 })
        act(() => deliveryStep().setDeliveryData({ type: "SCHEDULED", date: null }))
        await w.next()
        expect(screen.getByText("Debe seleccionar una fecha de entrega para continuar.")).toBeInTheDocument()
        act(() => deliveryStep().setDeliveryData({ type: "SCHEDULED", date: "2027-01-10" }))
        await w.next()
        expect(w.state().phaseId).toBe("payment")
    })

    it("un producto de taller agrega el paso de fabricación y exige configurarlo", async () => {
        const w = await open({ orderLines: [line({ product_type: "MANUFACTURABLE" })], initialStep: 3 })
        expect(screen.getByText("paso fabricación")).toBeInTheDocument()
        await w.next()
        expect(screen.getByText(/1 productos sin configurar/)).toBeInTheDocument()
        act(() => mfgStep().setOrderLines((prev) => prev.map((l) => ({ ...l, manufacturing_data: { notes: "Tapa dura" } }) as SaleOrderLine)))
        await w.next()
        expect(w.state().phaseId).toBe("delivery")
    })

    it("un producto de taller no se vende al cliente genérico", async () => {
        const w = await open({ orderLines: [line({ product_type: "MANUFACTURABLE" })], initialCustomerId: "1" })
        await w.next()
        expect(screen.getByText(/cliente por defecto para productos que van al taller/)).toBeInTheDocument()
    })

    it("volver desde el primer paso cancela", async () => {
        const w = await open()
        await w.back()
        expect(w.props.onCancel).toHaveBeenCalledTimes(1)
    })
})

describe("datos que se sincronizan solos", () => {
    it("toma la fecha del servidor y el nombre del cliente elegido", async () => {
        const w = await open({ initialCustomerId: "" })
        act(() => customerStep().setSelectedCustomerId("9"))
        await settle()
        expect(w.state()).toMatchObject({ selectedCustomerId: "9", selectedCustomerName: "Imprenta Sur", dteData: { date: "2026-12-29" } })
    })

    it("usa la fecha del servidor aunque llegue tarde, y no pisa la elegida", async () => {
        m.serverDate = ""
        const w = await open({ initialStep: 2 })
        act(() => dteStep().setDteData((prev) => ({ ...prev, number: "5" })))
        m.serverDate = "2026-12-29"
        // El POS devuelve al asistente su propio estado como estado inicial.
        await w.update({ initialDteData: w.state().dteData })
        expect(w.state().dteData).toMatchObject({ number: "5", date: "2026-12-29" })
        act(() => dteStep().setDteData((prev) => ({ ...prev, date: "2026-12-20" })))
        m.serverDate = "2026-12-30"
        await w.update({})
        expect(w.state().dteData.date).toBe("2026-12-20")
    })

    it("al cambiar de cliente no usa el cupo del anterior mientras carga el nuevo", async () => {
        m.contacts[9].credit_available = "50000"
        const w = await open({ initialPaymentData: onCredit })
        act(() => {
            customerStep().setSelectedCustomerId("12")
            customerStep().setSelectedCustomerName("Taller Norte")
        })
        expect(w.state().selectedCustomerName).toBe("Taller Norte")
        for (let i = 0; i < 3; i++) await w.next()
        await w.finish()
        expect(m.posCheckout).not.toHaveBeenCalled()
        expect(await screen.findByText("required")).toBeInTheDocument()
    })

    it("si cambia el total, sigue al total el pago que lo cubría y borra el efectivo entregado", async () => {
        const w = await openAtPayment({ ...cash, tendered: 20000 })
        await w.update({ total: 15000 })
        expect(paymentStep().paymentData).toMatchObject({ method: "CASH", amount: 15000 })
        expect(paymentStep().paymentData.tendered).toBeUndefined()
    })

    it("si cambia el total, respeta un abono parcial y el crédito total", async () => {
        const partial = await openAtPayment({ ...cash, amount: 4000 })
        await partial.update({ total: 15000 })
        expect(paymentStep().paymentData.amount).toBe(4000)
        partial.unmount()
        const credit = await openAtPayment(onCredit)
        await credit.update({ total: 15000 })
        expect(paymentStep().paymentData.amount).toBe(0)
    })

    it("si cambia el total, no altera un pago dividido", async () => {
        const payments = [
            { method: "CASH", amount: 5000, treasuryAccountId: "3", paymentMethodId: null },
            { method: "TRANSFER", amount: 6900, treasuryAccountId: "4", paymentMethodId: null },
        ]
        const w = await openAtPayment({ ...cash, payments })
        await w.update({ total: 15000 })
        expect(paymentStep().paymentData).toMatchObject({ amount: 11900, payments })
    })

    it("al cerrar una ficha abierta encima vuelve a consultar el cupo del cliente", async () => {
        m.subModal = true
        const w = await open()
        expect(m.refetchCustomer).not.toHaveBeenCalled()
        m.subModal = false
        await w.update({})
        expect(m.refetchCustomer).toHaveBeenCalledTimes(1)
    })
})

describe("borradores y venta rápida", () => {
    it("un borrador retoma su paso y sus datos, y la fecha la pone el servidor", async () => {
        const dte: CheckoutDTEData = { type: "FACTURA", number: "88", date: "2026-12-01", attachment: null, isPending: false }
        const delivery: CheckoutDeliveryData = { type: "SCHEDULED", date: "2027-01-10", notes: "Llamar antes" }
        const w = await openAtPayment(cash, { initialDteData: dte, initialDeliveryData: delivery, initialDraftId: 31 })
        expect(w.state()).toMatchObject({ step: 4, dteData: dte, deliveryData: delivery, paymentData: cash })
        await w.finish()
        expect(sent()).toMatchObject({
            draft_id: "31", dte_type: "FACTURA", document_number: "88", delivery_type: "SCHEDULED", delivery_date: "2027-01-10",
        })
        // Un borrador de otro día no fecha la venta en el pasado (ADR-0272).
        expect(sent()).not.toHaveProperty("document_date")
    })

    it("abre de inmediato en el paso guardado, sin pasar por otro", async () => {
        const states: number[] = []
        await openAtPayment(cash, { onStateChange: (state) => { states.push(state.step) } })
        await open({ quickSale: true, onStateChange: (state) => { states.push(state.step) } })
        expect(new Set(states)).toEqual(new Set([4]))
    })

    it("si el paso guardado ya no existe, abre en el último", async () => {
        await openAtPayment(cash, { initialStep: 5 })
        expect(screen.getByText("paso pago")).toBeInTheDocument()
    })

    it("la venta rápida parte en el pago y volver la cancela", async () => {
        const w = await open({ quickSale: true })
        expect(w.state()).toMatchObject({ phaseId: "payment", isQuickSale: true, selectedCustomerId: "9" })
        await w.back()
        expect(w.props.onCancel).toHaveBeenCalledTimes(1)
        expect(w.state().phaseId).toBe("payment")
    })
})

describe("cobro", () => {
    it("envía la venta y avisa al terminar", async () => {
        const w = await openAtPayment(cash)
        await w.finish()
        expect(sent()).toMatchObject({ dte_type: "BOLETA", payment_method: "CASH", amount: "11900", treasury_account_id: "3", pos_session_id: "4", delivery_type: "IMMEDIATE" })
        expect(JSON.parse(sent().order_data)).toMatchObject({ customer: 9, channel: "POS", lines: [{ product: 7, quantity: 2, unit_price: 5000, tax_rate: 19 }] })
        expect(sent()).not.toHaveProperty("direct_credit_approval")
        expect(w.props.onComplete).toHaveBeenCalledWith({ id: 1 })
        expect(w.state().isLoading).toBe(false)
    })

    it("sin medio de pago o sin cuenta no cobra", async () => {
        const w = await openAtPayment({ ...cash, method: null })
        await w.finish()
        expect(screen.getByText("Debe seleccionar un método de pago.")).toBeInTheDocument()
        act(() => paymentStep().setPaymentData({ ...cash, treasuryAccountId: null }))
        await w.finish()
        expect(screen.getByText("Debe seleccionar una cuenta de destino.")).toBeInTheDocument()
        expect(m.posCheckout).not.toHaveBeenCalled()
    })

    it("no cobra si la última comprobación lo impide", async () => {
        const w = await openAtPayment(cash, { onBeforeCharge: () => Promise.resolve(false) })
        await w.finish()
        expect(m.posCheckout).not.toHaveBeenCalled()
        expect(w.state().isLoading).toBe(false)
    })

    it("con terminal, espera a que se confirme el cobro manual", async () => {
        const w = await openAtPayment(cash, { terminalDeviceId: 2 })
        await w.finish()
        expect(screen.getByText("BOLETA_MANUAL")).toBeInTheDocument()
        expect(m.posCheckout).not.toHaveBeenCalled()
        await click("Ya cobré")
        expect(m.posCheckout).toHaveBeenCalledTimes(1)
    })

    it("desde el aviso del terminal se puede cambiar el medio de pago", async () => {
        const w = await openAtPayment({ ...cash, isTerminalIntegration: true })
        await w.finish()
        await click("Cambiar medio de pago")
        expect(paymentStep().paymentData).toMatchObject({ method: null, treasuryAccountId: null, amount: 11900, isTerminalIntegration: false })
        expect(m.posCheckout).not.toHaveBeenCalled()
    })

    it("con terminal, una factura por emitir muestra antes el recordatorio", async () => {
        const w = await openAtPayment(cash, {
            terminalDeviceId: 2, initialDteData: { type: "FACTURA", number: "", date: "2026-12-29", attachment: null, isPending: true },
        })
        await w.finish()
        expect(m.posCheckout).not.toHaveBeenCalled()
        await click("Entendido, Ir a Pagar")
        expect(sent()).toMatchObject({ dte_type: "FACTURA", is_pending_registration: "true" })
    })

    it("sin respuesta del servidor reintenta con la misma clave; tras un rechazo usa otra", async () => {
        const onChargeUnconfirmed = vi.fn()
        m.posCheckout.mockRejectedValueOnce({ message: "Network Error" }).mockRejectedValueOnce(httpError(400))
        const w = await openAtPayment(cash, { onChargeUnconfirmed })
        await w.finish()
        expect(onChargeUnconfirmed).toHaveBeenLastCalledWith(true)
        await w.finish()
        expect(onChargeUnconfirmed).toHaveBeenLastCalledWith(false)
        await w.finish()
        expect(keyOf(1)).toBe(keyOf(0))
        expect(keyOf(2)).not.toBe(keyOf(1))
        expect(w.props.onComplete).toHaveBeenCalledTimes(1)
    })

    it("si el primer intento sigue en curso (425), espera y reintenta solo", async () => {
        const w = await openAtPayment(cash)
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
        m.posCheckout.mockRejectedValueOnce(httpError(425))
        await w.finish()
        expect(m.posCheckout).toHaveBeenCalledTimes(1)
        await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
        expect(m.posCheckout).toHaveBeenCalledTimes(2)
        expect(keyOf(1)).toBe(keyOf(0))
        expect(w.props.onComplete).toHaveBeenCalledTimes(1)
    })
})

describe("aprobación de crédito", () => {
    const useFakeInterval = () => vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] })
    const poll = () => act(async () => { await vi.advanceTimersByTimeAsync(5000) })

    it("no la pide si alcanza el cupo del cliente", async () => {
        m.contacts[9].credit_available = "20000"
        const w = await openAtPayment(onCredit)
        await w.finish()
        expect(sent()).toMatchObject({ payment_method: "CREDIT", amount: "0" })
    })

    it("quien puede aprobar lo hace en la caja", async () => {
        const w = await openAtPayment({ ...cash, amount: 4000 })
        await w.finish()
        expect(await screen.findByText("required")).toBeInTheDocument()
        expect(screen.getByText(/Crédito insuficiente/)).toBeInTheDocument()
        expect(m.posCheckout).not.toHaveBeenCalled()
        await click("Aprobar aquí")
        await w.finish()
        expect(sent()).toMatchObject({ direct_credit_approval: "true", amount: "4000" })
    })

    it("pide aprobación, la consulta cada 5 segundos y cobra con esa solicitud", async () => {
        const w = await openAtPayment(onCredit)
        useFakeInterval()
        await w.finish()
        await click("Pedir aprobación")
        expect(m.requestCredit).toHaveBeenCalledTimes(1)
        expect(w.state()).toMatchObject({ isWaitingApproval: true, approvalTaskId: 55 })
        expect(m.getTask).toHaveBeenCalledTimes(1)
        m.getTask.mockResolvedValue({ status: "COMPLETED" })
        await poll()
        expect(w.state()).toMatchObject({ isWaitingApproval: false, isApproved: true })
        await poll()
        expect(m.getTask).toHaveBeenCalledTimes(2)
        await w.finish()
        expect(sent()).toMatchObject({ credit_approval_task_id: "55" })
        expect(sent()).not.toHaveProperty("direct_credit_approval")
    })

    it("si la rechazan avisa, deja de consultar y permite pedirla otra vez", async () => {
        const w = await openAtPayment(onCredit)
        useFakeInterval()
        await w.finish()
        m.getTask.mockResolvedValue({ status: "REJECTED" })
        await click("Pedir aprobación")
        expect(m.toast.error).toHaveBeenCalledWith("La solicitud de crédito fue rechazada.")
        expect(w.state()).toMatchObject({ isWaitingApproval: false, isApproved: false, approvalTaskId: null })
        await w.finish()
        expect(m.posCheckout).not.toHaveBeenCalled()
        expect(screen.getByText("required")).toBeInTheDocument()
    })

    it("mientras espera la respuesta no cobra", async () => {
        const w = await openAtPayment(onCredit)
        useFakeInterval()
        await w.finish()
        await click("Pedir aprobación")
        await w.finish()
        expect(m.posCheckout).not.toHaveBeenCalled()
        expect(w.state()).toMatchObject({ isWaitingApproval: true, approvalTaskId: 55 })
    })

    it("una aprobación que llega después de cancelar no vale", async () => {
        const w = await openAtPayment(onCredit)
        useFakeInterval()
        await w.finish()
        let answer = (_task: { status: string }) => {}
        m.getTask.mockReturnValue(new Promise((resolve) => { answer = resolve }))
        await click("Pedir aprobación")
        await click("Cancelar solicitud")
        await act(async () => { answer({ status: "COMPLETED" }) })
        expect(w.state()).toMatchObject({ isApproved: false, approvalTaskId: null })
    })

    it("si no se pudo pedir, permite intentarlo de nuevo", async () => {
        const w = await openAtPayment(onCredit)
        await w.finish()
        m.requestCredit.mockRejectedValueOnce(httpError(500))
        await click("Pedir aprobación")
        expect(w.state().isWaitingApproval).toBe(false)
        expect(screen.getByText("required")).toBeInTheDocument()
    })

    it("cancelar la solicitud deja de consultar", async () => {
        const w = await openAtPayment(onCredit)
        useFakeInterval()
        await w.finish()
        await click("Pedir aprobación")
        await click("Cancelar solicitud")
        await poll()
        expect(m.getTask).toHaveBeenCalledTimes(1)
        expect(w.state()).toMatchObject({ isWaitingApproval: false, approvalTaskId: null })
    })

    it("un borrador en espera retoma la consulta, y cerrar el asistente la detiene", async () => {
        useFakeInterval()
        const w = await openAtPayment(onCredit, { initialIsWaitingApproval: true, initialApprovalTaskId: 77 })
        expect(m.getTask).toHaveBeenCalledWith(77)
        await poll()
        expect(m.getTask).toHaveBeenCalledTimes(2)
        w.unmount()
        await poll()
        expect(m.getTask).toHaveBeenCalledTimes(2)
    })

    it("una alerta de seguridad obliga a empezar de nuevo la aprobación", async () => {
        const w = await openAtPayment(onCredit, { initialIsApproved: true, initialApprovalTaskId: 77 })
        m.posCheckout.mockRejectedValueOnce(httpError(400, "Seguridad: la aprobación ya fue utilizada."))
        await w.finish()
        expect(screen.getByText("Alerta de seguridad")).toBeInTheDocument()
        await click("Entendido")
        expect(w.state()).toMatchObject({ isApproved: false, approvalTaskId: null })
    })

    it("volver atrás descarta la aprobación y obliga a pedirla otra vez", async () => {
        const w = await openAtPayment(onCredit, { initialIsApproved: true, initialApprovalTaskId: 77 })
        await w.back()
        await w.next()
        expect(w.state()).toMatchObject({ isApproved: false, approvalTaskId: null })
        await w.finish()
        expect(m.posCheckout).not.toHaveBeenCalled()
        expect(await screen.findByText("required")).toBeInTheDocument()
    })

    it.each([
        ["un rechazo ajeno al crédito", httpError(400)],
        ["un corte de conexión", { message: "Network Error" }],
    ])("tras %s, el reintento lleva la misma solicitud", async (_motivo, error) => {
        const w = await openAtPayment(onCredit, { initialIsApproved: true, initialApprovalTaskId: 77 })
        m.posCheckout.mockRejectedValueOnce(error)
        await w.finish()
        await w.finish()
        expect(sent(1)).toEqual(sent(0))
        expect(sent(1)).toMatchObject({ credit_approval_task_id: "77" })
        expect(w.props.onComplete).toHaveBeenCalledTimes(1)
    })

    it("si el servidor ya no acepta la solicitud, permite pedir otra", async () => {
        const w = await openAtPayment(onCredit, { initialIsApproved: true, initialApprovalTaskId: 77 })
        m.posCheckout.mockRejectedValueOnce(httpError(400, "El carrito ha cambiado desde que se solicitó la aprobación de crédito. Solicite una nueva aprobación."))
        await w.finish()
        expect(w.state()).toMatchObject({ isApproved: false, approvalTaskId: null })
        await w.finish()
        expect(m.posCheckout).toHaveBeenCalledTimes(1)
        expect(await screen.findByText("required")).toBeInTheDocument()
    })
})
