"use client"

// POS Context
// Centralized state management for the POS system

import { createContext, useContext, useState, useCallback, type ReactNode, useEffect, useMemo, useRef, useEffectEvent } from 'react'
import type { Product, CartItem, Category, UoM, POSSession, BOMCache, ComponentCache, BOM, WizardState, Customer } from '../types'
import * as CartUtils from '../utils/cart-utils'
import { posApi } from '../api/posApi'
import { useVatRate } from '@/hooks/useVatRate'



interface POSContextValue {
    // Session
    currentSession: POSSession | null | undefined
    setCurrentSession: (session: POSSession | null) => void

    // Products
    products: Product[]
    setProducts: (products: Product[]) => void
    categories: Category[]
    setCategories: (categories: Category[]) => void
    uoms: UoM[]
    setUoms: (uoms: UoM[]) => void

    // Cart
    items: CartItem[]
    /** Carrito vigente, aunque el render aún no lo refleje: para leerlo después de esperar al servidor. */
    getItems: () => CartItem[]
    selectedCustomerId: number | null
    setSelectedCustomerId: (id: number | null) => void
    selectedCustomer: Customer | null
    setSelectedCustomer: (customer: Customer | null) => void
    totalDiscountAmount: number
    setTotalDiscountAmount: (amount: number) => void

    // Draft & Wizard State
    currentDraftId: number | null
    setCurrentDraftId: (id: number | null) => void
    wizardState: WizardState | null
    setWizardState: (state: WizardState | null) => void

    // Caches
    bomCache: BOMCache
    componentCache: ComponentCache
    updateBomCache: (productId: number, bom: BOM) => void
    updateComponentCache: (componentId: number, data: { stock: number, uom: number }) => void

    // Cart Actions
    addItem: (item: CartItem) => void
    updateItem: (cartItemId: string, updates: Partial<CartItem>) => void
    removeItem: (cartItemId: string) => void
    clearCart: () => void
    setItems: (items: CartItem[]) => void

    // Computed
    totals: {
        total_gross: number
        total_net: number
        total_tax: number
    }

    // UI State
    loading: boolean
    setLoading: (loading: boolean) => void
    defaultCustomerId: number | null
    
    // View Mode
    posMode: 'SHOPPING' | 'CHECKOUT'
    setPosMode: (mode: 'SHOPPING' | 'CHECKOUT') => void
}

const POSContext = createContext<POSContextValue | undefined>(undefined)

export function POSProvider({ children }: { children: ReactNode }) {
    // Session State - starts as undefined to indicate "not yet checked"
    const [currentSession, setCurrentSession] = useState<POSSession | null | undefined>(undefined)

    // Product Data
    const [products, setProducts] = useState<Product[]>([])
    const [categories, setCategories] = useState<Category[]>([])
    const [uoms, setUoms] = useState<UoM[]>([])

    // Cart State
    const [items, setItemsState] = useState<CartItem[]>([])
    const itemsRef = useRef<CartItem[]>([])
    const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null)
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
    const [defaultCustomerId, setDefaultCustomerId] = useState<number | null>(null)
    const [totalDiscountAmount, setTotalDiscountAmount] = useState<number>(0)

    // Draft & Wizard State
    const [currentDraftId, setCurrentDraftId] = useState<number | null>(null)
    const [wizardState, setWizardState] = useState<WizardState | null>(null)
    const [posMode, setPosMode] = useState<'SHOPPING' | 'CHECKOUT'>('SHOPPING')

    // Se llama tras el await: lee el cliente vigente, no el del montaje.
    const applyDefaultCustomer = useEffectEvent((customer: Customer) => {
        setDefaultCustomerId(customer.id)
        // Only set as selected if none is already selected (prevents overwriting draft loads)
        if (!selectedCustomerId) {
            setSelectedCustomerId(customer.id)
            setSelectedCustomer(customer)
        }
    })

    // Fetch default customer on mount
    useEffect(() => {
        const fetchDefaultCustomer = async () => {
            try {
                const defaultCustomer = await posApi.getDefaultCustomer()
                if (defaultCustomer) {
                    applyDefaultCustomer(defaultCustomer as unknown as Customer)
                }
            } catch (error) {
                console.error("Error fetching default customer:", error)
            }
        }
        fetchDefaultCustomer()
    }, [])

    // Reset customer to default when session changes or initializes
    useEffect(() => {
        if (currentSession?.id && defaultCustomerId && !selectedCustomerId) {
            requestAnimationFrame(() => setSelectedCustomerId(defaultCustomerId))
        }
    }, [currentSession, defaultCustomerId, selectedCustomerId])

    // Fetch full customer details when ID changes
    const syncSelectedCustomer = useEffectEvent(() => {
        if (selectedCustomerId && (!selectedCustomer || selectedCustomer.id !== selectedCustomerId)) {
            posApi.getContact(selectedCustomerId)
                .then(data => requestAnimationFrame(() => setSelectedCustomer(data as unknown as Customer)))
                .catch(err => console.error("Error fetching customer in POSContext:", err))
        } else if (!selectedCustomerId) {
            requestAnimationFrame(() => setSelectedCustomer(null))
        }
    })

    useEffect(() => {
        syncSelectedCustomer()
    }, [selectedCustomerId])

    // Reset draft state when session changes
    const [handledSessionId, setHandledSessionId] = useState<number | null>(null);
    useEffect(() => {
        if (currentSession?.id && currentSession.id !== handledSessionId) {
            requestAnimationFrame(() => {
                setHandledSessionId(currentSession.id);
                setCurrentDraftId(null);
                setWizardState(null);
            })
        }
    }, [currentSession?.id, handledSessionId]);

    // Caches
    const [bomCache, setBomCache] = useState<BOMCache>({})
    const [componentCache, setComponentCache] = useState<ComponentCache>({})

    // UI State
    const [loading, setLoading] = useState(true)

    // Cache updaters
    const updateBomCache = useCallback((productId: number, bom: BOM) => {
        setBomCache(prev => ({ ...prev, [productId]: bom }))
    }, [])

    const updateComponentCache = useCallback((componentId: number, data: { stock: number, uom: number }) => {
        setComponentCache(prev => ({ ...prev, [componentId]: data }))
    }, [])

    // Cart Actions
    const getItems = useCallback(() => itemsRef.current, [])

    const setItems = useCallback((next: CartItem[]) => {
        itemsRef.current = next
        setItemsState(next)
    }, [])

    const addItem = useCallback((item: CartItem) => {
        setItems([...itemsRef.current, item])
    }, [setItems])

    const updateItem = useCallback((cartItemId: string, updates: Partial<CartItem>) => {
        setItems(itemsRef.current.map(i =>
            i.cartItemId === cartItemId ? { ...i, ...updates } : i
        ))
    }, [setItems])

    const removeItem = useCallback((cartItemId: string) => {
        setItems(itemsRef.current.filter(i => i.cartItemId !== cartItemId))
    }, [setItems])

    const clearCart = useCallback(() => {
        setItems([])
        setTotalDiscountAmount(0) // es de esta venta: no pasa a la siguiente
        if (defaultCustomerId) {
            setSelectedCustomerId(defaultCustomerId)
        }
    }, [defaultCustomerId, setItems])

    // Computed values
    const { multiplier } = useVatRate()
    const totals = useMemo(() => CartUtils.calculateCartTotals(items, totalDiscountAmount, multiplier), [items, totalDiscountAmount, multiplier])

    const value = useMemo<POSContextValue>(() => ({
        // Session
        currentSession,
        setCurrentSession,

        // Products
        products,
        setProducts,
        categories,
        setCategories,
        uoms,
        setUoms,

        // Cart
        items,
        getItems,
        selectedCustomerId,
        setSelectedCustomerId,
        selectedCustomer,
        setSelectedCustomer,
        totalDiscountAmount,
        setTotalDiscountAmount,

        // Draft & Wizard State
        currentDraftId,
        setCurrentDraftId,
        wizardState,
        setWizardState,

        // Caches
        bomCache,
        componentCache,
        updateBomCache,
        updateComponentCache,

        // Actions
        addItem,
        updateItem,
        removeItem,
        clearCart,
        setItems,

        // Computed
        totals,

        // UI
        loading,
        setLoading,
        defaultCustomerId,
        
        // View Mode
        posMode,
        setPosMode
    }), [
        currentSession, products, categories, uoms, items, selectedCustomerId, 
        selectedCustomer, totalDiscountAmount, currentDraftId, wizardState, bomCache, 
        componentCache, updateBomCache, updateComponentCache, getItems, addItem, 
        updateItem, removeItem, clearCart, setItems, totals, loading, defaultCustomerId,
        posMode, setPosMode
    ])

    return <POSContext.Provider value={value}>{children}</POSContext.Provider>
}

export function usePOS() {
    const context = useContext(POSContext)
    if (context === undefined) {
        throw new Error('usePOS must be used within a POSProvider')
    }
    return context
}
