import { beforeEach, describe, expect, it, vi } from 'vitest'

const post = vi.hoisted(() => vi.fn().mockResolvedValue({ data: {} }))
vi.mock('@/lib/api', () => ({ default: { post } }))

import { billingApi } from '../billingApi'

describe('billingApi multipart', () => {
    beforeEach(() => post.mockClear())

    it.each([
        ['noteWorkflowCheckout', '/billing/note-workflows/checkout/'],
        ['createPayment', '/treasury/payments/'],
    ] as const)('%s envía el FormData como multipart para no perder los archivos', async (method, url) => {
        const formData = new FormData()
        formData.append('line_0_design_0', new File(['png'], 'logo.png'))

        await billingApi[method](formData)

        expect(post).toHaveBeenCalledWith(url, formData, { headers: { 'Content-Type': 'multipart/form-data' } })
    })
})
