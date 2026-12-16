import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LOCAL_OPEN_GRACE_MS, launchLocalLink } from "../nextcloud-open"

describe("launchLocalLink", () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => {
        vi.useRealTimers()
        document.body.innerHTML = ""
    })

    it("hace clic en un enlace con el nc:// y limpia el DOM", () => {
        const clicked: string[] = []
        const spy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
            clicked.push(this.getAttribute("href") ?? "")
        })
        launchLocalLink("nc://open/ana@nube.test/a.pdf?token=t", vi.fn())
        expect(clicked).toEqual(["nc://open/ana@nube.test/a.pdf?token=t"])
        expect(document.querySelector("a")).toBeNull()
        spy.mockRestore()
    })

    it("avisa si el foco no se movió: no parece haberse abierto nada", () => {
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
        const onNotOpened = vi.fn()
        launchLocalLink("nc://x", onNotOpened)
        vi.advanceTimersByTime(LOCAL_OPEN_GRACE_MS + 1)
        expect(onNotOpened).toHaveBeenCalledTimes(1)
    })

    it("no avisa si la ventana pierde el foco (permiso del navegador o cliente abierto)", () => {
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
        const onNotOpened = vi.fn()
        launchLocalLink("nc://x", onNotOpened)
        window.dispatchEvent(new Event("blur"))
        vi.advanceTimersByTime(LOCAL_OPEN_GRACE_MS + 1)
        expect(onNotOpened).not.toHaveBeenCalled()
    })

    it("no avisa antes de que termine la espera", () => {
        vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
        const onNotOpened = vi.fn()
        launchLocalLink("nc://x", onNotOpened, 1000)
        vi.advanceTimersByTime(999)
        expect(onNotOpened).not.toHaveBeenCalled()
    })
})
